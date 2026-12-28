import { describe, expect, it } from 'vitest';
import routesJson from '@/data/generated/routes.json';
import stopsJson from '@/data/generated/stops.json';
import stationMetaJson from '@/data/stationMeta.json';
import {
  GLYPH_HEIGHT,
  GLYPH_WIDTH,
  LED_FONT_5X7,
} from '@/components/screens/shared/ledFont';
import { defaultRunNumberForView } from '@/hooks/useSimulatedTrain';
import {
  inferSeriesFromVehicleId,
  type LineId,
  type RouteData,
  type StationMeta,
  type StopData,
} from '@/lib/types';

const routes = routesJson as Record<LineId, RouteData>;
const stops = stopsJson as StopData[];
const stationMeta = stationMetaJson as Record<string, StationMeta>;
const stopsById = new Map(stops.map((s) => [s.id, s]));

describe('inferSeriesFromVehicleId', () => {
  it('classifies Series 1 (100-199) and Series 2 (200-399) vehicle IDs', () => {
    expect(inferSeriesFromVehicleId('100')).toBe('series1');
    expect(inferSeriesFromVehicleId('199')).toBe('series1');
    expect(inferSeriesFromVehicleId('40_142A')).toBe('series1');
    expect(inferSeriesFromVehicleId('200')).toBe('series2');
    expect(inferSeriesFromVehicleId('399')).toBe('series2');
    expect(inferSeriesFromVehicleId('40_237B')).toBe('series2');
  });

  it('returns null for out-of-range, empty, or non-numeric IDs', () => {
    expect(inferSeriesFromVehicleId('S700-237B')).toBeNull(); // matches first digits "700"
    expect(inferSeriesFromVehicleId('99')).toBeNull();
    expect(inferSeriesFromVehicleId('400')).toBeNull();
    expect(inferSeriesFromVehicleId('40_050')).toBeNull();
    expect(inferSeriesFromVehicleId('ABC')).toBeNull();
    expect(inferSeriesFromVehicleId('   ')).toBeNull();
    expect(inferSeriesFromVehicleId('')).toBeNull();
    expect(inferSeriesFromVehicleId(null)).toBeNull();
    expect(inferSeriesFromVehicleId(undefined)).toBeNull();
  });
});

describe('defaultRunNumberForView', () => {
  it('returns fleet-appropriate run number formats', () => {
    expect(defaultRunNumberForView({ series: 'series1', variant: 'original' }, '034')).toBe('32');
    expect(defaultRunNumberForView({ series: 'series1', variant: 'esuite' }, '034')).toBe('054');
    expect(defaultRunNumberForView({ series: 'series2', variant: 'pims' }, '053')).toBe('053');
    expect(defaultRunNumberForView({ series: 'series2', variant: 'classic' })).toBe('034');
  });
});

describe('LED_FONT_5X7 invariants', () => {
  it('keeps every glyph strictly 5x7 using only lit (#) and unlit (.) pixels', () => {
    const entries = Object.entries(LED_FONT_5X7);
    expect(entries.length).toBeGreaterThan(60);

    for (const [char, rows] of entries) {
      expect(rows, `glyph "${char}" row count`).toHaveLength(GLYPH_HEIGHT);
      for (const row of rows) {
        expect(row, `glyph "${char}" row width`).toHaveLength(GLYPH_WIDTH);
        expect(row, `glyph "${char}" chars`).toMatch(/^[.#]+$/);
      }
    }
  });

  it('includes space, digits, uppercase A-Z, and lowercase a-z', () => {
    const required =
      ' 0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
    for (const ch of required) {
      expect(LED_FONT_5X7[ch], `missing glyph "${ch}"`).toBeDefined();
    }
  });
});

describe('generated GTFS route & stop data integrity', () => {
  it('references only known stops with no duplicates per direction', () => {
    for (const lineId of ['1', '2'] as const) {
      const route = routes[lineId];
      expect(route).toBeDefined();

      for (const dir of ['NB', 'SB'] as const) {
        const stopIds = route.stopIds[dir];
        expect(stopIds.length).toBeGreaterThan(10);
        expect(new Set(stopIds).size).toBe(stopIds.length);
        expect(stopIds.at(-1)).toBe(route.termini[dir].stopId);

        for (const stopId of stopIds) {
          const stop = stopsById.get(stopId);
          expect(stop, `missing stop ${stopId} in stops.json`).toBeDefined();
          expect(stop?.lineIds).toContain(lineId);
          expect(
            stationMeta[stopId],
            `missing stationMeta for ${stopId}`
          ).toBeDefined();
        }
      }

      // NB and SB should contain the exact same set of stops
      expect(new Set(route.stopIds.NB)).toEqual(new Set(route.stopIds.SB));
    }
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import routesJson from '@/data/generated/routes.json';
import {
  API_CACHE_CONTROL,
  DEFAULT_OBA_BASE_URL,
  ST_AGENCY_ID,
  ST_ALERTS_URL,
  apiResponseHeaders,
  fetchLiveTrainById,
  fetchLiveTrains,
  fetchServiceAlertsSafe,
  getObaConfig,
  parseLineParam,
  parseServiceAlertsPayload,
} from '@/lib/oba';
import type { LineId, RouteData } from '@/lib/types';

const routes = routesJson as Record<LineId, RouteData>;

const ORIGINAL_ENV = {
  OBA_API_KEY: process.env.OBA_API_KEY,
  OBA_BASE_URL: process.env.OBA_BASE_URL,
};

afterEach(() => {
  if (ORIGINAL_ENV.OBA_API_KEY === undefined) {
    delete process.env.OBA_API_KEY;
  } else {
    process.env.OBA_API_KEY = ORIGINAL_ENV.OBA_API_KEY;
  }

  if (ORIGINAL_ENV.OBA_BASE_URL === undefined) {
    delete process.env.OBA_BASE_URL;
  } else {
    process.env.OBA_BASE_URL = ORIGINAL_ENV.OBA_BASE_URL;
  }

  vi.unstubAllGlobals();
});

describe('oba config & helpers', () => {
  it('returns null when OBA_API_KEY is missing or blank', () => {
    delete process.env.OBA_API_KEY;
    expect(getObaConfig()).toBeNull();

    process.env.OBA_API_KEY = '   ';
    expect(getObaConfig()).toBeNull();
  });

  it('trims OBA_API_KEY and normalizes OBA_BASE_URL', () => {
    process.env.OBA_API_KEY = '  test-key  ';
    delete process.env.OBA_BASE_URL;
    expect(getObaConfig()).toEqual({
      apiKey: 'test-key',
      baseUrl: DEFAULT_OBA_BASE_URL,
    });

    process.env.OBA_BASE_URL = 'https://example.org/oba///';
    expect(getObaConfig()).toEqual({
      apiKey: 'test-key',
      baseUrl: 'https://example.org/oba',
    });
  });

  it('validates line query params and returns expected cache headers', () => {
    expect(parseLineParam('1')).toBe('1');
    expect(parseLineParam('2')).toBe('2');
    expect(parseLineParam('3')).toBeUndefined();
    expect(parseLineParam('')).toBeUndefined();
    expect(parseLineParam(null)).toBeUndefined();
    expect(apiResponseHeaders()).toEqual({ 'Cache-Control': API_CACHE_CONTROL });
  });
});

describe('parseServiceAlertsPayload', () => {
  it('handles camelCase and snake_case GTFS-RT alert payloads', () => {
    const line1RouteId = `${ST_AGENCY_ID}_${routes['1'].routeId}`;
    const alerts = parseServiceAlertsPayload({
      entity: [
        {
          id: 'alert-1',
          alert: {
            severityLevel: 'SEVERE',
            headerText: {
              translation: [
                { language: 'es', text: 'Alerta' },
                { language: 'en', text: 'Signal outage near Westlake' },
              ],
            },
            descriptionText: {
              translation: [{ language: 'en', text: 'Expect delays.' }],
            },
            informedEntity: [{ routeId: line1RouteId }],
            activePeriod: [{ start: 1_700_000_000, end: 1_700_003_600 }],
            url: { translation: [{ language: 'en', text: 'https://example.org/a1' }] },
          },
        },
        {
          id: 'alert-2',
          alert: {
            severity_level: 'WARNING',
            header_text: {
              translation: [{ language: 'en', text: 'Minor 2 Line delay' }],
            },
            description_text: {
              translation: [{ language: 'en', text: 'Single tracking on 2 Line.' }],
            },
          },
        },
        {
          id: 'ignored-empty',
          alert: {},
        },
      ],
    });

    expect(alerts).toHaveLength(2);
    expect(alerts[0]).toMatchObject({
      id: 'alert-1',
      severity: 'severe',
      header: 'Signal outage near Westlake',
      description: 'Expect delays.',
      affectedLines: ['1'],
      activeFrom: new Date(1_700_000_000 * 1000).toISOString(),
      activeUntil: new Date(1_700_003_600 * 1000).toISOString(),
      url: 'https://example.org/a1',
    });
    expect(alerts[1]).toMatchObject({
      id: 'alert-2',
      severity: 'warning',
      affectedLines: ['2'],
    });
  });

  it('returns an empty list for malformed payloads', () => {
    expect(parseServiceAlertsPayload(null)).toEqual([]);
    expect(parseServiceAlertsPayload('bad')).toEqual([]);
    expect(parseServiceAlertsPayload({})).toEqual([]);
  });
});

describe('fetchServiceAlertsSafe', () => {
  it('returns stale: true and error on upstream HTTP failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('oops', { status: 500 }))
    );

    const result = await fetchServiceAlertsSafe();
    expect(result.alerts).toEqual([]);
    expect(result.stale).toBe(true);
    expect(result.error).toContain('HTTP 500');
  });
});

describe('fetchLiveTrains & fetchLiveTrainById', () => {
  const config = { apiKey: 'demo-key', baseUrl: 'https://oba.test' };
  const line1RouteId = `${ST_AGENCY_ID}_${routes['1'].routeId}`;
  const line2RouteId = `${ST_AGENCY_ID}_${routes['2'].routeId}`;
  const line1Stop = routes['1'].stopIds.NB[2];
  const line1NextStop = routes['1'].stopIds.NB[3];

  function makeMockFetch() {
    return vi.fn(async (input: string | URL | Request) => {
      const url = String(input);

      if (url === ST_ALERTS_URL) {
        return Response.json({
          entity: [
            {
              id: 'a-line1',
              alert: {
                severityLevel: 'INFO',
                headerText: { translation: [{ language: 'en', text: '1 Line advisory' }] },
                informedEntity: [{ routeId: line1RouteId }],
              },
            },
          ],
        });
      }

      if (url.includes('/api/where/vehicles-for-agency/')) {
        return Response.json({
          data: {
            list: [
              {
                vehicleId: '40_237B',
                tripStatus: {
                  activeTripId: '40_TRIP_1',
                  closestStop: line1Stop,
                  nextStop: line1NextStop,
                  status: 'IN_TRANSIT_TO',
                  scheduleDeviation: 60,
                  nextStopTimeOffset: 120,
                  closestStopTimeOffset: -30,
                  position: { lat: 47.61, lon: -122.33, speed: 13.41 },
                },
              },
              {
                vehicleId: '40_142A',
                tripStatus: {
                  activeTripId: '40_TRIP_2',
                  closestStop: routes['2'].stopIds.NB[1],
                  nextStop: routes['2'].stopIds.NB[2],
                  status: 'STOPPED_AT',
                },
              },
            ],
            references: {
              trips: [
                {
                  id: '40_TRIP_1',
                  routeId: line1RouteId,
                  tripHeadsign: routes['1'].termini.NB.headsign,
                },
                {
                  id: '40_TRIP_2',
                  routeId: line2RouteId,
                  tripHeadsign: routes['2'].termini.NB.headsign,
                },
              ],
              routes: [
                { id: line1RouteId, shortName: '1 Line' },
                { id: line2RouteId, shortName: '2 Line' },
              ],
            },
          },
        });
      }

      if (url.includes('/api/where/trips-for-route/')) {
        return Response.json({ data: { list: [], references: { trips: [], routes: [] } } });
      }

      return new Response('not found', { status: 404 });
    });
  }

  it('normalizes live vehicles, filters by line, and attaches matching alerts', async () => {
    vi.stubGlobal('fetch', makeMockFetch());

    const line1Trains = await fetchLiveTrains(config, '1');
    expect(line1Trains).toHaveLength(1);
    expect(line1Trains[0]).toMatchObject({
      id: '40_237B',
      vehicleId: '40_237B',
      tripId: '40_TRIP_1',
      lineId: '1',
      direction: 'NB',
      phase: 'IN_TRANSIT_TO',
      doorsOpen: false,
      isSimulated: false,
      speedMph: 30,
    });
    expect(line1Trains[0].alerts.map((a) => a.id)).toEqual(['a-line1']);
  });

  it('finds trains by id, tripId, or stripped agency prefix and returns null when missing', async () => {
    vi.stubGlobal('fetch', makeMockFetch());

    expect((await fetchLiveTrainById(config, '40_237B'))?.lineId).toBe('1');
    expect((await fetchLiveTrainById(config, '237B'))?.id).toBe('40_237B');
    expect((await fetchLiveTrainById(config, '40_TRIP_2'))?.id).toBe('40_142A');
    expect(await fetchLiveTrainById(config, 'nonexistent')).toBeNull();
  });

  it('throws when all upstream OneBusAway requests fail', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request) => {
        if (String(input) === ST_ALERTS_URL) {
          return Response.json({ entity: [] });
        }
        return new Response('bad gateway', { status: 502 });
      })
    );

    await expect(fetchLiveTrains(config, '1')).rejects.toThrow(/HTTP 502/);
  });
});

import { describe, expect, it } from 'vitest';
import {
  SpeedTracker,
  estimateSpeedMph,
  haversineMeters,
} from '@/lib/speed';

describe('speed estimation helpers', () => {
  it('computes accurate haversine distance and mph between two GPS points', () => {
    // ~0.0018 deg latitude at 47.6N is ~200m
    const prev = { lat: 47.61, lon: -122.33, timestampMs: 1_000_000 };
    const curr = { lat: 47.6118, lon: -122.33, timestampMs: 1_015_000 };

    const meters = haversineMeters(prev.lat, prev.lon, curr.lat, curr.lon);
    expect(meters).toBeGreaterThan(195);
    expect(meters).toBeLessThan(205);

    // ~200m / 15s = ~13.33 m/s = ~29.8 mph -> 30 mph
    expect(estimateSpeedMph(prev, curr)).toBe(30);
  });

  it('rejects too-short/stale windows and implausible GPS jumps, and zeroes jitter', () => {
    const base = { lat: 47.61, lon: -122.33, timestampMs: 1_000_000 };
    expect(estimateSpeedMph(base, { ...base, timestampMs: 1_001_000 })).toBeNull();
    expect(estimateSpeedMph(base, { ...base, timestampMs: 1_300_000 })).toBeNull();
    // Tiny GPS drift (< 8m) -> 0 mph
    expect(
      estimateSpeedMph(base, { lat: 47.61003, lon: -122.33, timestampMs: 1_012_000 }),
    ).toBe(0);
    // Huge jump (~1100m in 10s = ~246 mph) -> rejected
    expect(
      estimateSpeedMph(base, { lat: 47.62, lon: -122.33, timestampMs: 1_010_000 }),
    ).toBeNull();
  });

  it('tracks live speeds across samples, preserves across same timestamp, and respects reported/STOPPED_AT', () => {
    const tracker = new SpeedTracker();

    // First sample has no delta yet
    expect(
      tracker.update('t1', {
        lat: 47.61,
        lon: -122.33,
        timestampMs: 1_000_000,
        phase: 'IN_TRANSIT_TO',
      }),
    ).toEqual({});

    // Second sample 15s later -> ~30 mph estimated
    expect(
      tracker.update('t1', {
        lat: 47.6118,
        lon: -122.33,
        timestampMs: 1_015_000,
        phase: 'IN_TRANSIT_TO',
      }),
    ).toEqual({ speedMph: 30, speedSource: 'estimated' });

    // Same timestamp poll keeps last estimated speed
    expect(
      tracker.update('t1', {
        lat: 47.6118,
        lon: -122.33,
        timestampMs: 1_015_000,
        phase: 'IN_TRANSIT_TO',
      }),
    ).toEqual({ speedMph: 30, speedSource: 'estimated' });

    // STOPPED_AT always reports 0 estimated
    expect(
      tracker.update('t1', {
        lat: 47.6118,
        lon: -122.33,
        timestampMs: 1_025_000,
        phase: 'STOPPED_AT',
      }),
    ).toEqual({ speedMph: 0, speedSource: 'estimated' });

    // Reported feed speed always wins
    expect(
      tracker.update('t1', {
        lat: 47.6118,
        lon: -122.33,
        timestampMs: 1_030_000,
        phase: 'IN_TRANSIT_TO',
        reportedSpeedMph: 42,
      }),
    ).toEqual({ speedMph: 42, speedSource: 'reported' });
  });

  it('handles exact time boundaries, non-finite coords, outlier retention, and stale pruning', () => {
    const base = { lat: 47.61, lon: -122.33, timestampMs: 1_000_000 };

    // Exact boundary windows: 3s and 180s are accepted; 2.999s and 180.001s are rejected
    expect(estimateSpeedMph(base, { lat: 47.61, lon: -122.33, timestampMs: 1_002_999 })).toBeNull();
    expect(estimateSpeedMph(base, { lat: 47.61, lon: -122.33, timestampMs: 1_003_000 })).toBe(0);
    expect(estimateSpeedMph(base, { lat: 47.61, lon: -122.33, timestampMs: 1_180_000 })).toBe(0);
    expect(estimateSpeedMph(base, { lat: 47.61, lon: -122.33, timestampMs: 1_180_001 })).toBeNull();

    // Non-finite inputs return null
    expect(estimateSpeedMph(base, { lat: Number.NaN, lon: -122.33, timestampMs: 1_015_000 })).toBeNull();
    expect(estimateSpeedMph(base, { lat: 47.61, lon: Number.POSITIVE_INFINITY, timestampMs: 1_015_000 })).toBeNull();

    const tracker = new SpeedTracker();

    // Missing coordinates without reported speed or STOPPED_AT returns empty estimate
    expect(
      tracker.update('no-gps', {
        timestampMs: 1_000_000,
        phase: 'IN_TRANSIT_TO',
      }),
    ).toEqual({});

    // Establish valid moving speed (~30 mph)
    tracker.update('t-outlier', { lat: 47.61, lon: -122.33, timestampMs: 1_000_000, phase: 'IN_TRANSIT_TO', nowMs: 1_000_000 });
    expect(
      tracker.update('t-outlier', { lat: 47.6118, lon: -122.33, timestampMs: 1_015_000, phase: 'IN_TRANSIT_TO', nowMs: 1_015_000 }),
    ).toEqual({ speedMph: 30, speedSource: 'estimated' });

    // GPS spike within 120s retains previous valid speed
    expect(
      tracker.update('t-outlier', { lat: 47.65, lon: -122.33, timestampMs: 1_025_000, phase: 'IN_TRANSIT_TO', nowMs: 1_025_000 }),
    ).toEqual({ speedMph: 30, speedSource: 'estimated' });

    // Gap > 120s clears previous estimate instead of carrying stale speed
    expect(
      tracker.update('t-outlier', { lat: 47.65, lon: -122.33, timestampMs: 1_210_000, phase: 'IN_TRANSIT_TO', nowMs: 1_210_000 }),
    ).toEqual({});

    // Pruning evicts stale entries once map exceeds 100 trains
    for (let i = 0; i < 105; i += 1) {
      tracker.update(`stale-${i}`, {
        lat: 47.61,
        lon: -122.33,
        timestampMs: 1_000,
        phase: 'IN_TRANSIT_TO',
        nowMs: 1_000,
      });
    }
    // Establish a second sample 11 minutes later — stale entries are pruned so no delta exists
    expect(
      tracker.update('stale-0', {
        lat: 47.6105,
        lon: -122.33,
        timestampMs: 700_000,
        phase: 'IN_TRANSIT_TO',
        nowMs: 700_000,
      }),
    ).toEqual({});
  });
});

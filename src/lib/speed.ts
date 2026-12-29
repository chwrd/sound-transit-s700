import type { VehiclePhase } from '@/lib/types';

export interface SpeedSample {
  lat: number;
  lon: number;
  timestampMs: number;
}

export interface SpeedEstimate {
  speedMph?: number;
  speedSource?: 'reported' | 'estimated';
}

interface StoredSample extends SpeedSample {
  lastSpeedMph?: number;
  lastUpdatedAtMs: number;
}

const EARTH_RADIUS_METERS = 6_371_000;
const MPS_TO_MPH = 2.23694;
const MIN_DELTA_SECONDS = 3;
const MAX_DELTA_SECONDS = 180;
const JITTER_DISTANCE_METERS = 8;
/** Link light rail max operating speed is ~55 mph; reject higher spikes as GPS jumps. */
const MAX_PLAUSIBLE_MPH = 70;
const STALE_SAMPLE_TTL_MS = 10 * 60_000;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_METERS * c;
}

/**
 * Estimates speed in mph between two GPS samples.
 * Returns `null` if the time gap is too short/stale or the displacement is an outlier.
 */
export function estimateSpeedMph(
  prev: SpeedSample,
  curr: SpeedSample,
): number | null {
  const deltaSec = (curr.timestampMs - prev.timestampMs) / 1000;
  if (!Number.isFinite(deltaSec) || deltaSec < MIN_DELTA_SECONDS || deltaSec > MAX_DELTA_SECONDS) {
    return null;
  }

  const distMeters = haversineMeters(prev.lat, prev.lon, curr.lat, curr.lon);
  if (!Number.isFinite(distMeters)) return null;
  if (distMeters < JITTER_DISTANCE_METERS) return 0;

  const mph = (distMeters / deltaSec) * MPS_TO_MPH;
  if (!Number.isFinite(mph) || mph > MAX_PLAUSIBLE_MPH) return null;
  return Math.round(mph);
}

/**
 * Stateful per-train GPS speed estimator.
 * Preserves the last valid speed across repeated feed ticks that share a timestamp,
 * resets stale entries after 10 minutes, and always prefers reported feed speed.
 */
export class SpeedTracker {
  private readonly samples = new Map<string, StoredSample>();

  update(
    trainId: string,
    options: {
      lat?: number;
      lon?: number;
      timestampMs: number;
      phase: VehiclePhase;
      reportedSpeedMph?: number;
      nowMs?: number;
    },
  ): SpeedEstimate {
    const nowMs = options.nowMs ?? Date.now();
    this.prune(nowMs);

    const hasCoords =
      typeof options.lat === 'number' &&
      Number.isFinite(options.lat) &&
      typeof options.lon === 'number' &&
      Number.isFinite(options.lon);

    if (options.reportedSpeedMph !== undefined) {
      if (hasCoords) {
        this.samples.set(trainId, {
          lat: options.lat!,
          lon: options.lon!,
          timestampMs: options.timestampMs,
          lastSpeedMph: options.reportedSpeedMph,
          lastUpdatedAtMs: nowMs,
        });
      }
      return {
        speedMph: options.reportedSpeedMph,
        speedSource: 'reported',
      };
    }

    if (options.phase === 'STOPPED_AT') {
      if (hasCoords) {
        this.samples.set(trainId, {
          lat: options.lat!,
          lon: options.lon!,
          timestampMs: options.timestampMs,
          lastSpeedMph: 0,
          lastUpdatedAtMs: nowMs,
        });
      }
      return { speedMph: 0, speedSource: 'estimated' };
    }

    if (!hasCoords) {
      return {};
    }

    const curr: SpeedSample = {
      lat: options.lat!,
      lon: options.lon!,
      timestampMs: options.timestampMs,
    };

    const prev = this.samples.get(trainId);
    if (!prev) {
      this.samples.set(trainId, {
        ...curr,
        lastUpdatedAtMs: nowMs,
      });
      return {};
    }

    // Feed tick didn't advance yet: keep previous estimate if we have one.
    if (curr.timestampMs <= prev.timestampMs) {
      prev.lastUpdatedAtMs = nowMs;
      return prev.lastSpeedMph !== undefined
        ? { speedMph: prev.lastSpeedMph, speedSource: 'estimated' }
        : {};
    }

    const estimated = estimateSpeedMph(prev, curr);
    const nextSpeed =
      estimated !== null
        ? estimated
        : curr.timestampMs - prev.timestampMs <= 120_000
          ? prev.lastSpeedMph
          : undefined;

    this.samples.set(trainId, {
      ...curr,
      lastSpeedMph: nextSpeed,
      lastUpdatedAtMs: nowMs,
    });

    return nextSpeed !== undefined
      ? { speedMph: nextSpeed, speedSource: 'estimated' }
      : {};
  }

  private prune(nowMs: number): void {
    if (this.samples.size < 100) return;
    for (const [id, sample] of this.samples) {
      if (nowMs - sample.lastUpdatedAtMs > STALE_SAMPLE_TTL_MS) {
        this.samples.delete(id);
      }
    }
  }
}

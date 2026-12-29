'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { SpeedTracker } from '@/lib/speed';
import {
  inferSeriesFromVehicleId,
  type FleetSeries,
  type LineId,
  type TrainDetailApiResponse,
  type TrainSnapshot,
  type TrainsApiResponse,
} from '@/lib/types';

const POLL_INTERVAL_MS = 12_000;

export interface UseLiveTrainOptions {
  enabled: boolean;
  lineId: LineId;
  selectedTrainId: string | null;
}

export interface UseLiveTrainResult {
  trains: TrainSnapshot[];
  activeSnapshot: TrainSnapshot | null;
  suggestedSeries: FleetSeries | null;
  loading: boolean;
  error: string | null;
  statusCode: number | null;
  stale: boolean;
  updatedAt: string | null;
  refetch: () => void;
}

export function useLiveTrain({
  enabled,
  lineId,
  selectedTrainId,
}: UseLiveTrainOptions): UseLiveTrainResult {
  const [trains, setTrains] = useState<TrainSnapshot[]>([]);
  const [detailTrain, setDetailTrain] = useState<TrainSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusCode, setStatusCode] = useState<number | null>(null);
  const [stale, setStale] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const selectedIdRef = useRef<string | null>(selectedTrainId);
  const speedTrackerRef = useRef<SpeedTracker | null>(null);

  const applyClientSpeedEstimate = useCallback((train: TrainSnapshot): TrainSnapshot => {
    if (speedTrackerRef.current == null) {
      speedTrackerRef.current = new SpeedTracker();
    }
    const tracker = speedTrackerRef.current;
    const timestampMs = Date.parse(train.timestamp);
    if (!Number.isFinite(timestampMs)) return train;

    const estimate = tracker.update(train.id, {
      lat: train.lat,
      lon: train.lon,
      timestampMs,
      phase: train.phase,
      reportedSpeedMph:
        train.speedSource === 'reported' ? train.speedMph : undefined,
    });

    if (train.speedSource === 'reported' || train.speedMph !== undefined) {
      return train;
    }
    if (estimate.speedMph === undefined) {
      return train;
    }
    return {
      ...train,
      speedMph: estimate.speedMph,
      speedSource: estimate.speedSource,
    };
  }, []);

  useEffect(() => {
    selectedIdRef.current = selectedTrainId;
  }, [selectedTrainId]);

  const fetchLive = useCallback(
    async (signal?: AbortSignal) => {
      if (!enabled) return;
      setLoading(true);

      try {
        const res = await fetch(`/api/trains?line=${encodeURIComponent(lineId)}`, {
          cache: 'no-store',
          signal,
        });

        let payload: TrainsApiResponse | null = null;
        try {
          payload = (await res.json()) as TrainsApiResponse;
        } catch {
          payload = null;
        }

        if (!res.ok) {
          setStatusCode(res.status);
          setError(
            payload?.error ??
              (res.status === 503
                ? 'Live GTFS-RT telemetry is temporarily unavailable.'
                : `Live feed returned HTTP ${res.status}.`),
          );
          setStale(Boolean(payload?.stale));
          setLoading(false);
          return;
        }

        const list = (payload?.trains ?? []).map(applyClientSpeedEstimate);
        setTrains(list);
        setStatusCode(res.status);
        setError(payload?.error ?? null);
        setStale(Boolean(payload?.stale));
        setUpdatedAt(payload?.updatedAt ?? null);

        const desiredId =
          selectedIdRef.current && list.some((t) => t.id === selectedIdRef.current)
            ? selectedIdRef.current
            : list[0]?.id ?? null;

        if (desiredId) {
          const detailRes = await fetch(`/api/train/${encodeURIComponent(desiredId)}`, {
            cache: 'no-store',
            signal,
          });
          if (detailRes.ok) {
            const detailPayload = (await detailRes.json()) as TrainDetailApiResponse;
            setDetailTrain(
              detailPayload.train
                ? applyClientSpeedEstimate(detailPayload.train)
                : null,
            );
            if (detailPayload.updatedAt) setUpdatedAt(detailPayload.updatedAt);
            if (detailPayload.stale) setStale(true);
          } else {
            setDetailTrain(null);
          }
        } else {
          setDetailTrain(null);
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Unable to reach live telemetry API.');
        setStatusCode(null);
      } finally {
        setLoading(false);
      }
    },
    [enabled, lineId, applyClientSpeedEstimate],
  );

  useEffect(() => {
    if (!enabled) {
      return;
    }

    const controller = new AbortController();
    const initialTimer = window.setTimeout(() => {
      void fetchLive(controller.signal);
    }, 0);

    const timer = window.setInterval(() => {
      void fetchLive(controller.signal);
    }, POLL_INTERVAL_MS);

    return () => {
      controller.abort();
      window.clearTimeout(initialTimer);
      window.clearInterval(timer);
    };
  }, [enabled, fetchLive]);

  const effectiveError = enabled ? error : null;
  const effectiveStatusCode = enabled ? statusCode : null;
  const effectiveLoading = enabled ? loading : false;

  const activeSnapshot =
    (selectedTrainId && detailTrain?.id === selectedTrainId
      ? detailTrain
      : detailTrain ?? trains.find((t) => t.id === selectedTrainId) ?? trains[0]) ?? null;

  const suggestedSeries = inferSeriesFromVehicleId(
    activeSnapshot?.vehicleId ?? activeSnapshot?.carNumber ?? null,
  );

  return {
    trains,
    activeSnapshot,
    suggestedSeries,
    loading: effectiveLoading,
    error: effectiveError,
    statusCode: effectiveStatusCode,
    stale,
    updatedAt,
    refetch: () => void fetchLive(),
  };
}

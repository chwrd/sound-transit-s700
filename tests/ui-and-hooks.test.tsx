// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ScreenBezel } from '@/components/ScreenBezel';
import { useLiveTrain } from '@/hooks/useLiveTrain';
import { ROUTES, SIM_TRAINS, useSimulatedTrain } from '@/hooks/useSimulatedTrain';

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('useSimulatedTrain', () => {
  it('supports stepping phases, scrubbing stops, toggling direction, and resetting', () => {
    const { result } = renderHook(() => useSimulatedTrain(false));

    expect(result.current.lineId).toBe('1');
    expect(result.current.snapshot.phase).toBe('IN_TRANSIT_TO');

    act(() => {
      result.current.stepPhase();
    });
    expect(result.current.snapshot.phase).toBe('INCOMING_AT');

    act(() => {
      result.current.scrubToStopIndex(4);
    });
    expect(result.current.currentStopIndex).toBe(4);

    const prevDir = result.current.snapshot.direction;
    act(() => {
      result.current.toggleDirection();
    });
    expect(result.current.snapshot.direction).not.toBe(prevDir);

    act(() => {
      result.current.setLineId('2');
    });
    expect(result.current.lineId).toBe('2');
    expect(result.current.snapshot.lineId).toBe('2');

    act(() => {
      result.current.setSpeedMultiplier(4);
      result.current.reset();
    });
    expect(result.current.lineId).toBe('2');
    expect(result.current.speedMultiplier).toBe(1);
    expect(result.current.snapshot.phase).toBe('IN_TRANSIT_TO');
  });

  it('updates default run number format when switching fleet views', () => {
    const { result } = renderHook(() => useSimulatedTrain(false));

    act(() => {
      result.current.setTrainView({ series: 'series1', variant: 'original' });
    });
    expect(result.current.snapshot.runNumber).toBe('32');

    act(() => {
      result.current.setTrainView({ series: 'series1', variant: 'esuite' });
    });
    expect(result.current.snapshot.runNumber).toBe('054');
  });

  it('syncs snapshot runNumber, vehicleId, and stop telemetry when switching trains or lines', () => {
    const { result } = renderHook(() => useSimulatedTrain(false));

    expect(result.current.snapshot.id).toBe('sim-1-034');
    expect(result.current.snapshot.runNumber).toBe('034');

    // Switch to another 1 Line train (SeaTac/Airport)
    act(() => {
      result.current.setSelectedTrainId('sim-1-012');
    });
    expect(result.current.snapshot.id).toBe('sim-1-012');
    expect(result.current.snapshot.runNumber).toBe('012');
    expect(result.current.snapshot.vehicleId).toBe('S700-244A');
    expect(result.current.snapshot.currentStopId).toBe('C37');

    // Switch to 2 Line -> runNumber updates to 2 Line's first seed
    act(() => {
      result.current.setLineId('2');
    });
    expect(result.current.snapshot.id).toBe('sim-2-036');
    expect(result.current.snapshot.runNumber).toBe('036');
    expect(result.current.snapshot.vehicleId).toBe('S700-259B');

    // In Series 1 Original (2-digit display), switching trains formats runNumber to 2 digits
    act(() => {
      result.current.setTrainView({ series: 'series1', variant: 'original' });
    });
    act(() => {
      result.current.setSelectedTrainId('sim-2-065');
    });
    expect(result.current.snapshot.id).toBe('sim-2-065');
    expect(result.current.snapshot.runNumber).toBe('65');

    // upcomingStops includes every remaining stop to the terminus while etas stays capped at 6
    const expectedRemaining =
      result.current.totalStops - result.current.currentStopIndex;
    expect(result.current.snapshot.upcomingStops).toHaveLength(expectedRemaining);
    expect(result.current.snapshot.upcomingStops!.length).toBeGreaterThan(6);
    expect(result.current.snapshot.etas).toHaveLength(6);
    expect(result.current.snapshot.upcomingStops!.at(-1)?.stopId).toBe(
      result.current.snapshot.terminusStopId,
    );

    // Non-uniform GTFS segmentSeconds are used for inter-stop ETAs (not flat 3 min/hop)
    const stopsList = result.current.snapshot.upcomingStops!;
    const deltas = stopsList
      .slice(1)
      .map((s, idx) => s.etaMinutes - stopsList[idx].etaMinutes);
    expect(new Set(deltas).size).toBeGreaterThan(1);
  });

  it('advances simulation on timer ticks only when unpaused', () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useSimulatedTrain(true));

    expect(result.current.snapshot.phase).toBe('IN_TRANSIT_TO');
    act(() => {
      result.current.togglePaused();
    });
    act(() => {
      vi.advanceTimersByTime(15_000);
    });
    expect(result.current.snapshot.phase).toBe('IN_TRANSIT_TO');

    act(() => {
      result.current.togglePaused();
      result.current.setSpeedMultiplier(2);
    });
    act(() => {
      // IN_TRANSIT_TO has 10s duration (starts at 3s); at 2x speed, 4s real time = 8s sim time -> INCOMING_AT
      vi.advanceTimersByTime(4_000);
    });
    expect(result.current.snapshot.phase).toBe('INCOMING_AT');
  });

  it('cycles doorState automatically during STOPPED_AT, reverses direction at terminus, and applies delay & alerts', () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useSimulatedTrain(true));

    // Step to STOPPED_AT (IN_TRANSIT_TO -> INCOMING_AT -> STOPPED_AT)
    act(() => {
      result.current.stepPhase();
      result.current.stepPhase();
    });
    expect(result.current.snapshot.phase).toBe('STOPPED_AT');
    expect(result.current.snapshot.doorState).toBe('opening');
    expect(result.current.snapshot.doorsOpen).toBe(true);
    expect(result.current.snapshot.etas[0].stopId).toBe(result.current.snapshot.currentStopId);
    expect(result.current.snapshot.etas[0].etaMinutes).toBe(0);

    // Advance 2s into 6s STOPPED_AT -> ratio 0.33 -> 'open'
    act(() => {
      vi.advanceTimersByTime(2_000);
    });
    expect(result.current.snapshot.doorState).toBe('open');

    // Advance another 3s -> ratio 0.83 -> 'closing'
    act(() => {
      vi.advanceTimersByTime(3_000);
    });
    expect(result.current.snapshot.doorState).toBe('closing');
    expect(result.current.snapshot.doorsOpen).toBe(false);

    // Delay shifts upcoming stops while STOPPED_AT current stop remains 0
    act(() => {
      result.current.setDelayOffsetMinutes(5);
    });
    expect(result.current.snapshot.etas[0].etaMinutes).toBe(0);
    expect(result.current.snapshot.etas[1].etaMinutes).toBeGreaterThanOrEqual(8);

    // Scrub to terminus and step phase -> reverses direction
    const initialDir = result.current.snapshot.direction;
    act(() => {
      result.current.scrubToStopIndex(result.current.totalStops - 1);
      result.current.setPhaseOverride('auto');
      result.current.stepPhase();
    });
    expect(result.current.snapshot.direction).not.toBe(initialDir);
    expect(result.current.snapshot.phase).toBe('IN_TRANSIT_TO');

    // Alert injection: default text then custom text
    act(() => {
      result.current.setAlertEnabled(true);
      result.current.setAlertSeverity('emergency');
    });
    expect(result.current.snapshot.alerts).toHaveLength(1);
    expect(result.current.snapshot.alerts[0].header).toMatch(/Emergency on 1 Line/i);

    act(() => {
      result.current.setAlertText('Custom alert copy');
    });
    expect(result.current.snapshot.alerts[0].description).toBe('Custom alert copy');

    // All 14 SIM_TRAINS seeds (7 per line) have unique IDs, valid route indices, and mixed fleet cars
    expect(SIM_TRAINS).toHaveLength(14);
    expect(new Set(SIM_TRAINS.map((s) => s.id)).size).toBe(SIM_TRAINS.length);
    expect(SIM_TRAINS.filter((s) => s.lineId === '1')).toHaveLength(7);
    expect(SIM_TRAINS.filter((s) => s.lineId === '2')).toHaveLength(7);
    expect(SIM_TRAINS.some((s) => s.vehicleId === '113')).toBe(true);
    expect(SIM_TRAINS.some((s) => s.vehicleId === '110')).toBe(true);
    for (const seed of SIM_TRAINS) {
      const stopList = ROUTES[seed.lineId].stopIds[seed.direction];
      expect(seed.startIndex, seed.id).toBeGreaterThanOrEqual(0);
      expect(seed.startIndex, seed.id).toBeLessThan(stopList.length);
    }
  });
});

describe('useLiveTrain', () => {
  it('does not fetch while disabled', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    renderHook(() =>
      useLiveTrain({ enabled: false, lineId: '1', selectedTrainId: null })
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('surfaces upstream error status on HTTP 502', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        Response.json(
          {
            trains: [],
            mode: 'live',
            updatedAt: '2026-12-28T13:00:00.000Z',
            stale: true,
            error: 'GTFS-RT vehicle_positions feed failed with HTTP 502',
          },
          { status: 502 }
        )
      )
    );

    const { result } = renderHook(() =>
      useLiveTrain({ enabled: true, lineId: '1', selectedTrainId: null })
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(result.current.statusCode).toBe(502);
    expect(result.current.error).toContain('HTTP 502');
    expect(result.current.stale).toBe(true);
  });

  it('loads trains and infers fleet series from vehicleId', async () => {
    vi.useFakeTimers();
    const train = {
      id: '462.857179',
      vehicleId: '142',
      carNumber: '142',
      lineId: '1',
      routeId: '100479',
      direction: 'NB',
      headsign: 'Lynnwood City Center',
      originStopId: 'S07',
      terminusStopId: 'N23',
      phase: 'IN_TRANSIT_TO',
      currentStopId: 'C03',
      nextStopId: 'N03',
      currentStopIndex: 16,
      totalStops: 27,
      progressToNextStop: 0.4,
      doorSide: 'left',
      doorsOpen: false,
      etas: [],
      alerts: [],
      transfers: [],
      isSimulated: false,
      timestamp: '2026-12-28T13:00:00.000Z',
    };

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request) => {
        const url = String(input);
        if (url.startsWith('/api/trains')) {
          return Response.json({
            trains: [train],
            mode: 'live',
            updatedAt: '2026-12-28T13:00:00.000Z',
          });
        }
        return Response.json({
          train,
          mode: 'live',
          updatedAt: '2026-12-28T13:00:00.000Z',
        });
      })
    );

    const { result } = renderHook(() =>
      useLiveTrain({ enabled: true, lineId: '1', selectedTrainId: null })
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(result.current.activeSnapshot?.id).toBe('462.857179');
    expect(result.current.suggestedSeries).toBe('series1');
    expect(result.current.error).toBeNull();
  });

  it('computes client-side GPS speed across polls, falls back when detail 404s, and handles network errors', async () => {
    vi.useFakeTimers();
    let poll = 0;
    const makeTrain = (lat: number, ts: string) => ({
      id: 'live-speed-1',
      vehicleId: '250',
      carNumber: '250',
      lineId: '1' as const,
      routeId: '100479',
      direction: 'NB' as const,
      headsign: 'Lynnwood City Center',
      originStopId: 'S07',
      terminusStopId: 'N23',
      phase: 'IN_TRANSIT_TO' as const,
      currentStopId: 'C03',
      nextStopId: 'N03',
      currentStopIndex: 16,
      totalStops: 27,
      progressToNextStop: 0.4,
      doorSide: 'left' as const,
      doorsOpen: false,
      lat,
      lon: -122.33,
      etas: [],
      alerts: [],
      transfers: [],
      isSimulated: false,
      timestamp: ts,
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request) => {
        const url = String(input);
        if (url.startsWith('/api/trains')) {
          poll += 1;
          const train =
            poll === 1
              ? makeTrain(47.61, '2026-12-28T20:00:00.000Z')
              : makeTrain(47.6118, '2026-12-28T20:00:15.000Z');
          return Response.json({
            trains: [train],
            mode: 'live',
            updatedAt: train.timestamp,
          });
        }
        // Detail returns 404 -> hook must keep falling back to list item
        return new Response('not found', { status: 404 });
      }),
    );

    const { result } = renderHook(() =>
      useLiveTrain({ enabled: true, lineId: '1', selectedTrainId: null }),
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(result.current.activeSnapshot?.id).toBe('live-speed-1');
    expect(result.current.activeSnapshot?.speedMph).toBeUndefined();

    // Next 6s poll receives moved coordinates 15s later -> ~30 mph GPS estimate
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6_000);
    });
    expect(result.current.activeSnapshot?.speedMph).toBe(30);
    expect(result.current.activeSnapshot?.speedSource).toBe('estimated');

    // Network failure sets error with null statusCode
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new Error('Network down')),
    );
    await act(async () => {
      result.current.refetch();
      await Promise.resolve();
    });
    expect(result.current.error).toBe('Network down');
    expect(result.current.statusCode).toBeNull();
  });

  it('handles empty live train list cleanly', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        Response.json({
          trains: [],
          mode: 'live',
          updatedAt: '2026-12-28T20:00:00.000Z',
        }),
      ),
    );

    const { result } = renderHook(() =>
      useLiveTrain({ enabled: true, lineId: '2', selectedTrainId: null }),
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });

    expect(result.current.trains).toEqual([]);
    expect(result.current.activeSnapshot).toBeNull();
    expect(result.current.suggestedSeries).toBeNull();
    expect(result.current.error).toBeNull();
  });

  it('switches activeSnapshot immediately when selectedTrainId changes and fetches fresh detail without waiting for poll', async () => {
    vi.useFakeTimers();
    const makeTrain = (id: string, vehicleId: string, lineId: '1' | '2') => ({
      id,
      vehicleId,
      carNumber: vehicleId,
      lineId,
      routeId: lineId === '1' ? '100479' : '2LINE',
      direction: 'NB' as const,
      headsign: 'Lynnwood City Center',
      originStopId: 'S07',
      terminusStopId: 'N23',
      phase: 'IN_TRANSIT_TO' as const,
      currentStopId: 'C03',
      nextStopId: 'N03',
      currentStopIndex: 16,
      totalStops: 27,
      progressToNextStop: 0.4,
      doorSide: 'left' as const,
      doorsOpen: false,
      etas: [],
      alerts: [],
      transfers: [],
      isSimulated: false,
      timestamp: '2026-12-28T20:00:00.000Z',
    });

    const trainA = makeTrain('train-a', '250', '1'); // Series 2
    const trainB = makeTrain('train-b', '113', '1'); // Series 1
    const trainC = makeTrain('train-c', '299', '2'); // 2 Line

    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url === '/api/trains?line=1') {
        return Response.json({
          trains: [trainA, trainB],
          mode: 'live',
          updatedAt: '2026-12-28T20:00:00.000Z',
        });
      }
      if (url === '/api/trains?line=2') {
        return Response.json({
          trains: [trainC],
          mode: 'live',
          updatedAt: '2026-12-28T20:00:05.000Z',
        });
      }
      if (url === '/api/train/train-a') {
        return Response.json({
          train: trainA,
          mode: 'live',
          updatedAt: '2026-12-28T20:00:01.000Z',
        });
      }
      if (url === '/api/train/train-b') {
        return Response.json({
          train: { ...trainB, progressToNextStop: 0.72 },
          mode: 'live',
          updatedAt: '2026-12-28T20:00:02.000Z',
        });
      }
      if (url === '/api/train/train-c') {
        return Response.json({
          train: trainC,
          mode: 'live',
          updatedAt: '2026-12-28T20:00:05.000Z',
        });
      }
      return new Response('not found', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const { result, rerender } = renderHook(
      ({ lineId, selectedTrainId }: { lineId: '1' | '2'; selectedTrainId: string | null }) =>
        useLiveTrain({ enabled: true, lineId, selectedTrainId }),
      { initialProps: { lineId: '1' as '1' | '2', selectedTrainId: null as string | null } },
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(result.current.activeSnapshot?.id).toBe('train-a');
    expect(result.current.suggestedSeries).toBe('series2');

    // Switch to Series 1 train-b -> activeSnapshot MUST flip immediately (not stay stuck on detailTrain train-a)
    rerender({ lineId: '1', selectedTrainId: 'train-b' });
    expect(result.current.activeSnapshot?.id).toBe('train-b');
    expect(result.current.suggestedSeries).toBe('series1');

    // Fresh /api/train/train-b detail call fires immediately without waiting 6s
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/train/train-b',
      expect.objectContaining({ cache: 'no-store' }),
    );
    expect(result.current.activeSnapshot?.id).toBe('train-b');
    expect(result.current.activeSnapshot?.progressToNextStop).toBe(0.72);

    // Switch to 2 Line -> old 1 Line detailTrain and list MUST NOT bleed into 2 Line
    rerender({ lineId: '2', selectedTrainId: null });
    expect(result.current.activeSnapshot).toBeNull();
    expect(result.current.trains).toEqual([]);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(result.current.activeSnapshot?.id).toBe('train-c');
    expect(result.current.activeSnapshot?.lineId).toBe('2');
    expect(result.current.trains.map((t) => t.id)).toEqual(['train-c']);
  });

  it('prevents stale detailTrain from overriding the default train when selectedTrainId is null', async () => {
    vi.useFakeTimers();
    const makeTrain = (id: string, vehicleId: string, lineId: '1' | '2', progress: number) => ({
      id,
      vehicleId,
      carNumber: vehicleId,
      lineId,
      routeId: lineId === '1' ? '100479' : '2LINE',
      direction: 'NB' as const,
      headsign: 'Lynnwood City Center',
      originStopId: 'S07',
      terminusStopId: 'N23',
      phase: 'IN_TRANSIT_TO' as const,
      currentStopId: 'C03',
      nextStopId: 'N03',
      currentStopIndex: 16,
      totalStops: 27,
      progressToNextStop: progress,
      doorSide: 'left' as const,
      doorsOpen: false,
      etas: [],
      alerts: [],
      transfers: [],
      isSimulated: false,
      timestamp: '2026-12-28T20:00:00.000Z',
    });

    const trainA = makeTrain('train-a', '250', '1', 0.25);
    const trainB = makeTrain('train-b', '113', '1', 0.65);

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request) => {
        const url = String(input);
        if (url === '/api/trains?line=1') {
          return Response.json({
            trains: [trainA, trainB],
            mode: 'live',
            updatedAt: '2026-12-28T20:00:00.000Z',
          });
        }
        if (url === '/api/trains?line=2') {
          return Response.json({
            trains: [],
            mode: 'live',
            updatedAt: '2026-12-28T20:00:01.000Z',
          });
        }
        if (url === '/api/train/train-a') {
          return Response.json({
            train: { ...trainA, progressToNextStop: 0.31 },
            mode: 'live',
            updatedAt: '2026-12-28T20:00:00.000Z',
          });
        }
        if (url === '/api/train/train-b') {
          return Response.json({
            train: { ...trainB, progressToNextStop: 0.77 },
            mode: 'live',
            updatedAt: '2026-12-28T20:00:00.000Z',
          });
        }
        return new Response('not found', { status: 404 });
      }),
    );

    const { result, rerender } = renderHook(
      ({ lineId, selectedTrainId }: { lineId: '1' | '2'; selectedTrainId: string | null }) =>
        useLiveTrain({ enabled: true, lineId, selectedTrainId }),
      { initialProps: { lineId: '1' as '1' | '2', selectedTrainId: 'train-b' as string | null } },
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(result.current.activeSnapshot?.id).toBe('train-b');

    // Clear selection (e.g. after switching line/reset): must sync to list[0] (train-a), not stale train-b
    rerender({ lineId: '1', selectedTrainId: null });
    expect(result.current.activeSnapshot?.id).toBe('train-a');
    expect(result.current.trains.map((t) => t.id)).toEqual(['train-a', 'train-b']);
  });

  it('ignores stale out-of-order detail responses and keeps list snapshot if detail fetch throws', async () => {
    vi.useFakeTimers();
    const makeTrain = (id: string, vehicleId: string, progressToNextStop: number) => ({
      id,
      vehicleId,
      carNumber: vehicleId,
      lineId: '1' as const,
      routeId: '100479',
      direction: 'NB' as const,
      headsign: 'Lynnwood City Center',
      originStopId: 'S07',
      terminusStopId: 'N23',
      phase: 'IN_TRANSIT_TO' as const,
      currentStopId: 'C03',
      nextStopId: 'N03',
      currentStopIndex: 16,
      totalStops: 27,
      progressToNextStop,
      doorSide: 'left' as const,
      doorsOpen: false,
      etas: [],
      alerts: [],
      transfers: [],
      isSimulated: false,
      timestamp: '2026-12-28T20:00:00.000Z',
    });

    const trainA = makeTrain('train-a', '250', 0.2);
    const trainB = makeTrain('train-b', '113', 0.5);
    const trainC = makeTrain('train-c', '299', 0.3);

    let resolveStaleA!: (res: Response) => void;
    const fetchMock = vi.fn((input: string | URL | Request) => {
      const url = String(input);
      if (url === '/api/trains?line=1') {
        return Promise.resolve(
          Response.json({
            trains: [trainA, trainB, trainC],
            mode: 'live',
            updatedAt: '2026-12-28T20:00:00.000Z',
          }),
        );
      }
      if (url === '/api/train/train-a') {
        return new Promise<Response>((resolve) => {
          resolveStaleA = resolve;
        });
      }
      if (url === '/api/train/train-b') {
        return Promise.resolve(
          Response.json({
            train: { ...trainB, progressToNextStop: 0.88 },
            mode: 'live',
            updatedAt: '2026-12-28T20:00:02.000Z',
          }),
        );
      }
      if (url === '/api/train/train-c') {
        return Promise.reject(new Error('detail timeout'));
      }
      return Promise.resolve(new Response('not found', { status: 404 }));
    });
    vi.stubGlobal('fetch', fetchMock);

    const { result, rerender } = renderHook(
      ({ selectedTrainId }: { selectedTrainId: string | null }) =>
        useLiveTrain({ enabled: true, lineId: '1', selectedTrainId }),
      { initialProps: { selectedTrainId: null as string | null } },
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(result.current.activeSnapshot?.id).toBe('train-a');

    // Start slow detail fetch for train-a, then switch to train-b before it resolves
    rerender({ selectedTrainId: 'train-a' });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    rerender({ selectedTrainId: 'train-b' });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(result.current.activeSnapshot?.id).toBe('train-b');
    expect(result.current.activeSnapshot?.progressToNextStop).toBe(0.88);

    // Resolve stale train-a response late -> must be ignored
    await act(async () => {
      resolveStaleA(
        Response.json({
          train: { ...trainA, progressToNextStop: 0.99 },
          mode: 'live',
          updatedAt: '2026-12-28T20:00:01.000Z',
        }),
      );
      await Promise.resolve();
    });
    expect(result.current.activeSnapshot?.id).toBe('train-b');
    expect(result.current.activeSnapshot?.progressToNextStop).toBe(0.88);

    // Switch to train-c whose detail fetch rejects -> falls back to list snapshot without error
    rerender({ selectedTrainId: 'train-c' });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(result.current.activeSnapshot?.id).toBe('train-c');
    expect(result.current.activeSnapshot?.progressToNextStop).toBe(0.3);
    expect(result.current.error).toBeNull();
  });

  it('skips redundant detail fetches on routine polls and pauses while tab is hidden', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn(async () =>
      Response.json({
        trains: [
          {
            id: 'train-a',
            vehicleId: '250',
            carNumber: '250',
            lineId: '1',
            routeId: '100479',
            direction: 'NB',
            headsign: 'Lynnwood City Center',
            originStopId: 'S07',
            terminusStopId: 'N23',
            phase: 'IN_TRANSIT_TO',
            currentStopId: 'C03',
            nextStopId: 'N03',
            currentStopIndex: 16,
            totalStops: 27,
            progressToNextStop: 0.4,
            doorSide: 'left',
            doorsOpen: false,
            etas: [],
            alerts: [],
            transfers: [],
            isSimulated: false,
            timestamp: '2026-12-28T20:00:00.000Z',
          },
        ],
        mode: 'live',
        updatedAt: '2026-12-28T20:00:00.000Z',
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const visibilityDescriptor = Object.getOwnPropertyDescriptor(document, 'visibilityState');
    let visibilityState: DocumentVisibilityState = 'visible';
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => visibilityState,
    });

    try {
      renderHook(() =>
        useLiveTrain({ enabled: true, lineId: '1', selectedTrainId: null }),
      );

      // Initial poll calls /api/trains only (no redundant /api/train/[id])
      await act(async () => {
        await vi.advanceTimersByTimeAsync(10);
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/trains?line=1',
        expect.objectContaining({ cache: 'no-store' }),
      );

      // Advance 6s -> second poll fires
      await act(async () => {
        await vi.advanceTimersByTimeAsync(6_000);
      });
      expect(fetchMock).toHaveBeenCalledTimes(2);

      // Hide tab -> no polls fire while hidden
      visibilityState = 'hidden';
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(30_000);
      });
      expect(fetchMock).toHaveBeenCalledTimes(2);

      // Restore tab visibility -> immediately refreshes and resumes 6s polling
      visibilityState = 'visible';
      await act(async () => {
        document.dispatchEvent(new Event('visibilitychange'));
        await vi.advanceTimersByTimeAsync(10);
      });
      expect(fetchMock).toHaveBeenCalledTimes(3);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(6_000);
      });
      expect(fetchMock).toHaveBeenCalledTimes(4);
    } finally {
      if (visibilityDescriptor) {
        Object.defineProperty(document, 'visibilityState', visibilityDescriptor);
      } else {
        delete (document as unknown as Record<string, unknown>).visibilityState;
      }
    }
  });
});

describe('ScreenBezel', () => {
  it('opens a lightbox dialog on click and closes on Escape or Close button', () => {
    render(
      <ScreenBezel label="Front LED" subtitle="144×24" aspectRatio="144 / 24">
        <div>Display content</div>
      </ScreenBezel>
    );

    expect(screen.getByText('Front LED')).toBeInTheDocument();
    expect(screen.getByText('144×24')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Expand Front LED' }));
    expect(screen.getByRole('dialog', { name: 'Front LED expanded view' })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Expand Front LED' }));
    fireEvent.click(screen.getByRole('button', { name: /Close/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('does not render an expandable button when expandable is false', () => {
    render(
      <ScreenBezel label="Door LED" aspectRatio="4 / 3" expandable={false}>
        <div>Door bar</div>
      </ScreenBezel>
    );

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

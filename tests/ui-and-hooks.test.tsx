// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ScreenBezel } from '@/components/ScreenBezel';
import { useLiveTrain } from '@/hooks/useLiveTrain';
import { SIM_TRAINS, useSimulatedTrain } from '@/hooks/useSimulatedTrain';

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

    // All SIM_TRAINS seeds should have valid IDs and line references
    expect(SIM_TRAINS.length).toBeGreaterThanOrEqual(6);
    for (const seed of SIM_TRAINS) {
      expect(['1', '2']).toContain(seed.lineId);
      expect(seed.startIndex).toBeGreaterThanOrEqual(0);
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

    // Next 12s poll receives moved coordinates 15s later -> ~30 mph GPS estimate
    await act(async () => {
      await vi.advanceTimersByTimeAsync(12_000);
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

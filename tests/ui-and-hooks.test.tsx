// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ScreenBezel } from '@/components/ScreenBezel';
import { useLiveTrain } from '@/hooks/useLiveTrain';
import { useSimulatedTrain } from '@/hooks/useSimulatedTrain';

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

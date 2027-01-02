// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { S2InteriorSideLed } from '@/components/screens/series-2/S2InteriorSideLed';
import { S2_LED_COLORS } from '@/components/screens/series-2/s2InteriorLedFont';
import type { TrainSnapshot } from '@/lib/types';

function createMockCtx() {
  return {
    fillStyle: '',
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    fillRect: vi.fn(),
    drawImage: vi.fn(),
    createRadialGradient: vi.fn(() => ({
      addColorStop: vi.fn(),
    })),
  } as unknown as CanvasRenderingContext2D;
}

const baseSnapshot: TrainSnapshot = {
  id: 's2-led-comp-test',
  vehicleId: 'S700-237B',
  carNumber: '237B',
  isLeadingCab: true,
  runNumber: '034',
  lineId: '1',
  routeId: '100479',
  direction: 'SB',
  headsign: 'Federal Way Downtown',
  originStopId: 'N23',
  terminusStopId: 'S07',
  phase: 'IN_TRANSIT_TO',
  currentStopId: 'C11',
  nextStopId: 'C13',
  currentStopIndex: 15,
  totalStops: 27,
  progressToNextStop: 0.4,
  stationCode: '55',
  doorSide: 'left',
  doorsOpen: false,
  doorState: 'closed',
  etas: [
    {
      stopId: 'C13',
      stopName: 'Stadium',
      shortDisplayName: 'Stadium',
      etaMinutes: 2,
      scheduled: false,
      isPredicted: true,
      doorSide: 'left',
    },
  ],
  alerts: [],
  transfers: [],
  isSimulated: true,
  timestamp: '2027-01-01T20:00:00.000Z',
};

describe('S2InteriorSideLed canvas renderer & lifecycle', () => {
  let ctx: CanvasRenderingContext2D;
  let rafQueue: Map<number, FrameRequestCallback>;
  let nextRafId: number;
  let nowMs: number;
  let cancelSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    ctx = createMockCtx();
    rafQueue = new Map();
    nextRafId = 1;
    nowMs = 1_000;
    cancelSpy = vi.fn((id: number) => {
      rafQueue.delete(id);
    });

    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx);
    vi.spyOn(performance, 'now').mockImplementation(() => nowMs);
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      const id = nextRafId++;
      rafQueue.set(id, cb);
      return id;
    });
    vi.stubGlobal('cancelAnimationFrame', cancelSpy);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  function stepRaf(deltaMs: number) {
    nowMs += deltaMs;
    const callbacks = Array.from(rafQueue.values());
    rafQueue.clear();
    act(() => {
      for (const cb of callbacks) cb(nowMs);
    });
  }

  it('renders a 1120x160 (7:1) canvas, draws bloom halos when enabled, and cancels rAF on unmount', () => {
    const { rerender, unmount } = render(
      <S2InteriorSideLed snapshot={baseSnapshot} bloom />,
    );

    const canvas = screen.getByRole('img', {
      name: 'Interior side-wall LED showing STADIUM',
    });
    expect(canvas).toHaveAttribute('width', '1120');
    expect(canvas).toHaveAttribute('height', '160');

    // Initial draw: 1 faceCanvas blit + >0 amber bloom halo sprite blits
    const drawImageWithBloom = (ctx.drawImage as ReturnType<typeof vi.fn>).mock.calls.length;
    expect(drawImageWithBloom).toBeGreaterThan(10);

    // Verify unlit lenses and matrix face use dark off-state tones (never pale/white when off)
    expect(S2_LED_COLORS.unlitLens).toBe('#171a20');
    expect(S2_LED_COLORS.matrixFace).toBe('#0c0e12');

    // Disable bloom -> redraws with only the single faceCanvas blit (no halo sprites)
    (ctx.drawImage as ReturnType<typeof vi.fn>).mockClear();
    rerender(<S2InteriorSideLed snapshot={baseSnapshot} bloom={false} />);
    const drawImageNoBloom = (ctx.drawImage as ReturnType<typeof vi.fn>).mock.calls.length;
    expect(drawImageNoBloom).toBe(1);

    unmount();
    expect(cancelSpy).toHaveBeenCalled();
  });

  it('advances scroll state over rAF into inter-pass blank and updates aria-label', () => {
    render(
      <S2InteriorSideLed
        snapshot={{ ...baseSnapshot, phase: 'INCOMING_AT' }}
        bloom={false}
      />,
    );

    expect(
      screen.getByLabelText('Interior side-wall LED showing Now entering: STADIUM'),
    ).toBeInTheDocument();

    // Advance past 4176ms scroll pass in <=250ms clamped steps
    for (let i = 0; i < 18; i += 1) {
      stepRaf(240); // 4320ms total -> inside 1824ms blank gap
    }
    expect(screen.getByLabelText('Interior side-wall LED blank')).toBeInTheDocument();

    // Advance past remaining blank gap (~1680ms) -> pass 2 starts
    for (let i = 0; i < 8; i += 1) {
      stepRaf(240);
    }
    expect(
      screen.getByLabelText('Interior side-wall LED showing Now entering: STADIUM'),
    ).toBeInTheDocument();
  });

  it('applies live stale feed freeze (>90s) and blank (>300s) rules inside rAF', () => {
    const staleDate = '2027-01-01T20:00:00.000Z';
    const baseEpoch = Date.parse(staleDate);
    vi.spyOn(Date, 'now').mockReturnValue(baseEpoch + 120_000); // 120s old

    const { rerender } = render(
      <S2InteriorSideLed
        snapshot={{
          ...baseSnapshot,
          isSimulated: false,
          phase: 'INCOMING_AT',
          timestamp: staleDate,
        }}
        bloom={false}
      />,
    );

    // First rAF tick sees 120s age -> freezes to static IN_TRANSIT STADIUM
    stepRaf(16);
    expect(
      screen.getByLabelText('Interior side-wall LED showing STADIUM'),
    ).toBeInTheDocument();

    // Advance wall clock past 300s -> blanks display
    vi.spyOn(Date, 'now').mockReturnValue(baseEpoch + 310_000);
    rerender(
      <S2InteriorSideLed
        snapshot={{
          ...baseSnapshot,
          isSimulated: false,
          phase: 'INCOMING_AT',
          timestamp: staleDate,
        }}
        bloom={false}
      />,
    );
    stepRaf(16);
    expect(screen.getByLabelText('Interior side-wall LED blank')).toBeInTheDocument();
  });

  it('keeps overflowing stations scrolling visibly instead of resetting to blank during stale >90s feeds', () => {
    const staleDate = '2027-01-01T20:00:00.000Z';
    const baseEpoch = Date.parse(staleDate);
    vi.spyOn(Date, 'now').mockReturnValue(baseEpoch + 120_000);

    render(
      <S2InteriorSideLed
        snapshot={{
          ...baseSnapshot,
          isSimulated: false,
          phase: 'INCOMING_AT',
          timestamp: staleDate,
          nextStopId: 'S01',
          etas: [
            {
              stopId: 'S01',
              stopName: 'Tukwila International Blvd',
              shortDisplayName: "Tukwila Int'l Blvd",
              etaMinutes: 2,
              scheduled: false,
              isPredicted: true,
              doorSide: 'left',
            },
          ],
        }}
        bloom={false}
      />,
    );

    const fillMock = ctx.fill as ReturnType<typeof vi.fn>;
    // Tick 1: stale handler switches to IN_TRANSIT, advances 16ms -> col 0 enters at x=111 (lit dots drawn)
    fillMock.mockClear();
    stepRaf(16);
    expect(
      screen.getByLabelText("Interior side-wall LED showing TUKWILA INT'L BLVD"),
    ).toBeInTheDocument();
    expect(fillMock).toHaveBeenCalled();

    // Advance further frames -> must keep drawing lit dots rather than resetting to off-screen tick 0
    fillMock.mockClear();
    for (let i = 0; i < 10; i += 1) {
      stepRaf(16);
    }
    expect(fillMock).toHaveBeenCalled();
  });
});

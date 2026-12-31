// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import routesJson from '@/data/generated/routes.json';
import { PlatformPimsBoard } from '@/components/screens/platform/PlatformPimsBoard';
import { S2OverheadLcdPims } from '@/components/screens/series-2';
import {
  AMBER_LED_PALETTE,
  LED_LIT_MASK,
  LINE_BULLET_HEX,
} from '@/components/screens/shared';
import { STATION_META, STOPS } from '@/hooks/useSimulatedTrain';
import type { LineId, RouteData, TrainSnapshot } from '@/lib/types';

const ROUTES = routesJson as Record<LineId, RouteData>;

const baseSnapshot: TrainSnapshot = {
  id: 'sim-color-test',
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
  currentStopId: 'C23',
  nextStopId: 'C25',
  currentStopIndex: 18,
  totalStops: 27,
  progressToNextStop: 0.4,
  stationCode: '56',
  doorSide: 'left',
  doorsOpen: false,
  etas: [],
  alerts: [],
  transfers: [],
  isSimulated: true,
  timestamp: '2026-12-28T20:00:00.000Z',
};

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Official Sound Transit color tokens', () => {
  it('matches LINE_BULLET_HEX and routes.json to official Line Green and Line Blue', () => {
    expect(LINE_BULLET_HEX['1']).toBe('#28813f');
    expect(LINE_BULLET_HEX['2']).toBe('#007cad');
    expect(ROUTES['1'].color).toBe('#28813f');
    expect(ROUTES['2'].color).toBe('#007cad');
  });

  it('aligns amber LED primary diode color and packed value with official Line Yellow', () => {
    expect(AMBER_LED_PALETTE.primary).toBe('#f5a623');
    expect(AMBER_LED_PALETTE.primaryPacked).toBe(LED_LIT_MASK | 0xf5a623);
  });

  it('renders PlatformPimsBoard Service Alert in official Hi-Lite Yellow (#ffb819)', () => {
    render(
      <PlatformPimsBoard
        snapshot={baseSnapshot}
        lineFilter="all"
        alertSeverityOverride="warning"
      />,
    );

    const heading = screen.getByText('Service Alert');
    expect(heading).toHaveClass('text-[#ffb819]');
    const iconCircle = heading.previousElementSibling?.querySelector('circle');
    expect(iconCircle).toHaveAttribute('fill', '#ffb819');
  });
});

describe('S2OverheadLcdPims colors and overlay behavior', () => {
  it('uses calibrated header, neutral base strip, and line-colored pill borders in transit', () => {
    const { container } = render(
      <S2OverheadLcdPims
        snapshot={baseSnapshot}
        stops={STOPS}
        stationMeta={STATION_META}
      />,
    );

    const root = container.firstElementChild as HTMLElement;
    expect(root.style.backgroundColor).toBe('rgb(245, 245, 245)'); // #f5f5f5

    const headerBar = root.firstElementChild as HTMLElement;
    expect(headerBar.style.backgroundColor).toBe('rgb(31, 40, 51)'); // #1f2833
    expect(headerBar.style.height).toBe('20%');

    const headerInner = headerBar.firstElementChild as HTMLElement;
    expect(headerInner.style.opacity).toBe('1');

    // No overlays during neutral IN_TRANSIT_TO window (0.4)
    expect(screen.queryByText('EXIT')).not.toBeInTheDocument();
    expect(screen.queryByText('Please Hold On')).not.toBeInTheDocument();

    // Active station pill border matches official 1 Line green (#28813f)
    const strip = screen.getByTestId('pims-node-strip');
    const activePill = strip.children[1].querySelector('.rounded-full') as HTMLElement;
    expect(activePill.getAttribute('style')).toMatch(/border:.*(#28813f|rgb\(40,\s*129,\s*63\))/i);
  });

  it('shows Please Hold On 3s after door close / EXIT clears and hides it after 5s', () => {
    vi.useFakeTimers();

    const { container, rerender } = render(
      <S2OverheadLcdPims
        snapshot={{
          ...baseSnapshot,
          phase: 'STOPPED_AT',
          doorSide: 'left',
          doorsOpen: true,
          doorState: 'open',
        }}
        stops={STOPS}
        stationMeta={STATION_META}
      />,
    );

    const checkHoldOnVisible = (expected: boolean) => {
      if (expected) {
        const label = screen.getByText('Please Hold On');
        const overlay = label.parentElement as HTMLElement;
        expect(overlay.style.backgroundColor).toBe('rgb(250, 234, 145)'); // #faea91
        expect(overlay).toHaveClass('text-[#333333]', 'right-0', 'absolute');
        expect(overlay.style.width).toBe('23%');
        expect(label).toHaveClass('italic');

        // Header text stays visible alongside Please Hold On
        const headerInner = (container.firstElementChild?.firstElementChild
          ?.firstElementChild ?? null) as HTMLElement;
        expect(headerInner.style.opacity).toBe('1');
      } else {
        expect(screen.queryByText('Please Hold On')).not.toBeInTheDocument();
      }
    };

    // Doors closing -> EXIT still on, Hold On off
    rerender(
      <S2OverheadLcdPims
        snapshot={{
          ...baseSnapshot,
          phase: 'STOPPED_AT',
          doorSide: 'left',
          doorsOpen: false,
          doorState: 'closing',
        }}
        stops={STOPS}
        stationMeta={STATION_META}
      />,
    );
    checkHoldOnVisible(false);

    // Doors closed, departing into IN_TRANSIT_TO -> wait 3s
    rerender(
      <S2OverheadLcdPims
        snapshot={{
          ...baseSnapshot,
          phase: 'IN_TRANSIT_TO',
          doorsOpen: false,
          doorState: 'closed',
        }}
        stops={STOPS}
        stationMeta={STATION_META}
      />,
    );
    checkHoldOnVisible(false);

    act(() => {
      vi.advanceTimersByTime(2_999);
    });
    checkHoldOnVisible(false);

    act(() => {
      vi.advanceTimersByTime(1);
    });
    checkHoldOnVisible(true);

    // Lasts 5s (still visible at +4.999s, gone at +5.000s)
    act(() => {
      vi.advanceTimersByTime(4_999);
    });
    checkHoldOnVisible(true);

    act(() => {
      vi.advanceTimersByTime(1);
    });
    checkHoldOnVisible(false);

    // Switching directly to a different train already in transit must NOT trigger Hold On
    rerender(
      <S2OverheadLcdPims
        snapshot={{
          ...baseSnapshot,
          id: 'other-train',
          phase: 'IN_TRANSIT_TO',
          doorsOpen: false,
          doorState: 'closed',
        }}
        stops={STOPS}
        stationMeta={STATION_META}
      />,
    );
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    checkHoldOnVisible(false);
  });

  it('shows left green EXIT overlay (#0d7b42) on INCOMING_AT/STOPPED_AT for both directions and hides header text', () => {
    const { container, rerender } = render(
      <S2OverheadLcdPims
        snapshot={{
          ...baseSnapshot,
          phase: 'INCOMING_AT',
          doorSide: 'left',
          progressToNextStop: 0.2, // Hold On must be suppressed by EXIT
        }}
        stops={STOPS}
        stationMeta={STATION_META}
      />,
    );

    const leftExit = screen.getByLabelText('Exit left');
    expect(leftExit.style.backgroundColor).toBe('rgb(13, 123, 66)'); // #0d7b42
    expect(leftExit).toHaveClass('left-0', 'absolute');
    expect(leftExit.style.width).toBe('23%');
    expect(screen.queryByText('Please Hold On')).not.toBeInTheDocument();

    const headerInner = (container.firstElementChild?.firstElementChild
      ?.firstElementChild ?? null) as HTMLElement;
    expect(headerInner.style.opacity).toBe('0');

    // Right exit stays pinned on the LEFT edge of the display (9DIyS097BnQ)
    rerender(
      <S2OverheadLcdPims
        snapshot={{
          ...baseSnapshot,
          lineId: '2',
          routeId: '2LINE',
          currentStopId: 'E15',
          nextStopId: 'E19',
          headsign: 'Downtown Redmond',
          phase: 'STOPPED_AT',
          doorSide: 'right',
          doorsOpen: true,
        }}
        stops={STOPS}
        stationMeta={STATION_META}
      />,
    );

    const rightExit = screen.getByLabelText('Exit right');
    expect(rightExit).toHaveClass('left-0', 'absolute');
    expect(rightExit.style.backgroundColor).toBe('rgb(13, 123, 66)');
    expect(headerInner.style.opacity).toBe('0');

    // 2 Line pill border uses Line Blue (#007cad)
    const strip = screen.getByTestId('pims-node-strip');
    const activePill = strip.children[1].querySelector('.rounded-full') as HTMLElement;
    expect(activePill.getAttribute('style')).toMatch(/border:.*(#007cad|rgb\(0,\s*124,\s*173\))/i);

    // No EXIT overlay when doorSide === 'none'
    rerender(
      <S2OverheadLcdPims
        snapshot={{
          ...baseSnapshot,
          phase: 'STOPPED_AT',
          doorSide: 'none',
        }}
        stops={STOPS}
        stationMeta={STATION_META}
      />,
    );
    expect(screen.queryByText('EXIT')).not.toBeInTheDocument();
    expect(headerInner.style.opacity).toBe('1');
  });
});

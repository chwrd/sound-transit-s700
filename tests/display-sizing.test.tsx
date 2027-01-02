// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import HomePage from '@/app/page';
import { ScreenBezel } from '@/components/ScreenBezel';
import { S2OverheadLcdPims } from '@/components/screens/series-2';
import { STATION_META, STOPS } from '@/hooks/useSimulatedTrain';
import type { TrainSnapshot } from '@/lib/types';

let resizeCallbacks: Array<() => void> = [];
let mockStageRect = { width: 808, height: 208 };
let mockPadding = { left: '4px', right: '4px', top: '4px', bottom: '4px' };

const baseSnapshot: TrainSnapshot = {
  id: 'sim-test',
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
  currentStopId: 'C25',
  nextStopId: 'C27',
  currentStopIndex: 19,
  totalStops: 27,
  progressToNextStop: 0.5,
  stationCode: '57',
  doorSide: 'right',
  doorsOpen: false,
  etas: [],
  alerts: [],
  transfers: [],
  isSimulated: true,
  timestamp: '2026-12-28T20:00:00.000Z',
};

function getViewport(bezelButton: HTMLElement): HTMLElement {
  const viewport = bezelButton.querySelector('[class*="container-type:size"]');
  if (!(viewport instanceof HTMLElement)) {
    throw new Error('Expected ScreenBezel viewport container');
  }
  return viewport;
}

beforeEach(() => {
  resizeCallbacks = [];
  mockStageRect = { width: 808, height: 208 };
  mockPadding = { left: '4px', right: '4px', top: '4px', bottom: '4px' };

  globalThis.ResizeObserver = class ResizeObserver {
    private readonly cb: ResizeObserverCallback;
    constructor(cb: ResizeObserverCallback) {
      this.cb = cb;
      resizeCallbacks.push(() => this.cb([], this));
    }
    observe() {}
    unobserve() {}
    disconnect() {}
  };

  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    () =>
      ({
        width: mockStageRect.width,
        height: mockStageRect.height,
        top: 0,
        left: 0,
        right: mockStageRect.width,
        bottom: mockStageRect.height,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }) as DOMRect,
  );

  const origGetComputedStyle = window.getComputedStyle.bind(window);
  vi.spyOn(window, 'getComputedStyle').mockImplementation((el) => {
    const base = origGetComputedStyle(el);
    if (el instanceof HTMLElement && el.className.includes('p-1')) {
      return new Proxy(base, {
        get(target, prop) {
          if (prop === 'paddingLeft') return mockPadding.left;
          if (prop === 'paddingRight') return mockPadding.right;
          if (prop === 'paddingTop') return mockPadding.top;
          if (prop === 'paddingBottom') return mockPadding.bottom;
          const val = Reflect.get(target, prop, target);
          return typeof val === 'function' ? val.bind(target) : val;
        },
      });
    }
    return base;
  });

  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('ScreenBezel display sizing invariant', () => {
  it('subtracts stage padding and preserves exact locked aspect ratio', () => {
    // Inner content box: (808 - 8) x (208 - 8) = 800 x 200 (exact 36:9 / 4:1)
    render(
      <ScreenBezel label="Test LCD" aspectRatio="36 / 9">
        <div className="h-full w-full overflow-hidden">Short</div>
      </ScreenBezel>,
    );

    const viewport = getViewport(screen.getByRole('button', { name: 'Expand Test LCD' }));
    expect(viewport.style.width).toBe('800px');
    expect(viewport.style.height).toBe('200px');

    // Width-constrained container: inner 500 x 300 -> 500 x 125
    mockStageRect = { width: 508, height: 308 };
    act(() => {
      for (const cb of resizeCallbacks) cb();
    });
    expect(viewport.style.width).toBe('500px');
    expect(viewport.style.height).toBe('125px');

    // Height-constrained container: inner 1000 x 100 -> 400 x 100
    mockStageRect = { width: 1008, height: 108 };
    act(() => {
      for (const cb of resizeCallbacks) cb();
    });
    expect(viewport.style.width).toBe('400px');
    expect(viewport.style.height).toBe('100px');
  });

  it('fits the expanded preview modal to its container without overflowing or using fallback sizing', () => {
    mockStageRect = { width: 800, height: 100 };
    render(
      <ScreenBezel label="Preview LCD" aspectRatio="16 / 3">
        <div className="h-full w-full overflow-hidden">LCD</div>
      </ScreenBezel>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Expand Preview LCD' }));
    const dialog = screen.getByRole('dialog', { name: 'Preview LCD expanded view' });
    const modalViewport = dialog.querySelector('[class*="container-type:size"]') as HTMLElement;
    const modalStage = modalViewport.parentElement!;

    expect(modalStage).toHaveClass('overflow-hidden');
    expect(modalStage).not.toHaveClass('animate-modal-stage-in');
    // Height-constrained 800 x 100 at 16:3 -> 533 x 100 (NOT width: 100% / 800px)
    expect(modalViewport.style.width).toBe('533px');
    expect(modalViewport.style.height).toBe('100px');

    // Resizing modal stage updates fitted dimensions cleanly
    mockStageRect = { width: 480, height: 300 };
    act(() => {
      for (const cb of resizeCallbacks) cb();
    });
    expect(modalViewport.style.width).toBe('480px');
    expect(modalViewport.style.height).toBe('90px');
  });

  it('keeps S2OverheadLcdPims viewport pixels identical across transit, Hold On, and EXIT states', () => {
    const states: Array<{ name: string; patch: Partial<TrainSnapshot> }> = [
      {
        name: 'IN_TRANSIT_TO default',
        patch: { phase: 'IN_TRANSIT_TO', progressToNextStop: 0.5, doorSide: 'right' },
      },
      {
        name: 'IN_TRANSIT_TO Please Hold On',
        patch: { phase: 'IN_TRANSIT_TO', progressToNextStop: 0.2, doorSide: 'right' },
      },
      {
        name: 'INCOMING_AT EXIT left',
        patch: { phase: 'INCOMING_AT', doorSide: 'left' },
      },
      {
        name: 'STOPPED_AT EXIT right',
        patch: { phase: 'STOPPED_AT', doorSide: 'right', doorsOpen: true },
      },
      {
        name: 'STOPPED_AT EXIT both + long headsign',
        patch: {
          phase: 'STOPPED_AT',
          doorSide: 'both',
          doorsOpen: true,
          headsign: 'International District/Chinatown Downtown Terminus',
        },
      },
    ];

    const { rerender } = render(
      <ScreenBezel label="S700 LCD" aspectRatio="16 / 3">
        <S2OverheadLcdPims
          snapshot={baseSnapshot}
          stops={STOPS}
          stationMeta={STATION_META}
        />
      </ScreenBezel>,
    );

    const viewport = getViewport(screen.getByRole('button', { name: 'Expand S700 LCD' }));
    const initialW = viewport.style.width;
    const initialH = viewport.style.height;
    // Inner content box: 800 x 200; width-constrained at 16:3 (5.33:1) -> 800 x 150
    expect(initialW).toBe('800px');
    expect(initialH).toBe('150px');

    for (const st of states) {
      rerender(
        <ScreenBezel label="S700 LCD" aspectRatio="16 / 3">
          <S2OverheadLcdPims
            snapshot={{ ...baseSnapshot, ...st.patch }}
            stops={STOPS}
            stationMeta={STATION_META}
          />
        </ScreenBezel>,
      );

      expect(viewport.style.width, st.name).toBe(initialW);
      expect(viewport.style.height, st.name).toBe(initialH);

      const lcdRoot = viewport.firstElementChild;
      expect(lcdRoot, `${st.name} root`).toHaveClass('h-full', 'w-full', 'overflow-hidden');

      // Underlying 3-stop strip must stay mounted with identical symmetric 26% | 48% | 26% columns
      const strip = screen.getByTestId('pims-node-strip');
      const colWidths = Array.from(strip.children).map(
        (child) => (child as HTMLElement).style.width,
      );
      expect(colWidths, `${st.name} node strip columns`).toEqual(['26%', '48%', '26%']);
    }

    // Confirm both video-matched (23% of 16:3 = ~1.23:1) overlays render as absolute overlays
    const exitOverlay = screen.getByLabelText('Exit both sides');
    expect(exitOverlay).toHaveClass('absolute', 'inset-y-0', 'left-0', 'z-20');
    expect(exitOverlay.style.width).toBe('23%');

    vi.useFakeTimers();
    rerender(
      <ScreenBezel label="S700 LCD" aspectRatio="16 / 3">
        <S2OverheadLcdPims
          snapshot={{
            ...baseSnapshot,
            phase: 'IN_TRANSIT_TO',
            doorsOpen: false,
            doorState: 'closed',
          }}
          stops={STOPS}
          stationMeta={STATION_META}
        />
      </ScreenBezel>,
    );
    act(() => {
      vi.advanceTimersByTime(3_000);
    });
    const holdOnOverlay = screen.getByText('Please Hold On').parentElement!;
    expect(holdOnOverlay).toHaveClass('absolute', 'inset-y-0', 'right-0', 'z-20');
    expect(holdOnOverlay.style.width).toBe('23%');
  });

  it('matches every LED bezel aspectRatio to its matrix dimensions across all fleet views', () => {
    const checkViewportRatio = (labelRegex: RegExp, expectedRatio: number) => {
      const viewport = getViewport(screen.getByRole('button', { name: labelRegex }));
      const w = parseFloat(viewport.style.width);
      const h = parseFloat(viewport.style.height);
      const actualRatio = w / h;
      const relativeError = Math.abs(actualRatio - expectedRatio) / expectedRatio;
      expect(relativeError, `${labelRegex} (${actualRatio.toFixed(3)} vs ${expectedRatio.toFixed(3)})`).toBeLessThan(0.01);
    };

    render(<HomePage />);
    // Switch to Sim immediately so no live fetch runs during sizing checks
    fireEvent.click(screen.getByRole('button', { name: /^Sim$/i }));

    // Use a large square stage box so neither axis clamps ratios artificially
    mockStageRect = { width: 2008, height: 2008 };
    act(() => {
      for (const cb of resizeCallbacks) cb();
    });

    // Series 2 (S700)
    checkViewportRatio(/Expand Interior Side-Wall LED/i, 112 / 16);
    checkViewportRatio(/Expand Side Exterior LED/i, 96 / 14);
    checkViewportRatio(/Expand Front Exterior LED/i, 73 / 10);
    checkViewportRatio(/Expand Run #/i, 21 / 11);

    // Series 1 Original
    fireEvent.click(screen.getByRole('button', { name: /^Series 1$/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Original$/i }));
    act(() => {
      for (const cb of resizeCallbacks) cb();
    });
    checkViewportRatio(/Expand S1 Original Front LED/i, 104 / 14);
    checkViewportRatio(/Expand Run #/i, 16 / 11);
    checkViewportRatio(/Expand S1 Original Side LED/i, 96 / 14);
    checkViewportRatio(/Expand S1 Original Interior LED/i, 112 / 14);

    // Series 1 Refurbish
    fireEvent.click(screen.getByRole('button', { name: /^Refurbish$/i }));
    act(() => {
      for (const cb of resizeCallbacks) cb();
    });
    checkViewportRatio(/Expand Refurbish Interior LED/i, 112 / 16);
    checkViewportRatio(/Expand Refurbish Side LED/i, 104 / 16);
    checkViewportRatio(/Expand Refurbish Front LED/i, 112 / 16);
    checkViewportRatio(/Expand Run #/i, 23 / 11);
  });
});

describe('HomePage layout isolation invariants', () => {
  it('overlays DebugDrawer without becoming a flex sibling of <main>', () => {
    render(<HomePage />);
    fireEvent.click(screen.getByRole('button', { name: /^Sim$/i }));

    const mainEl = document.querySelector('main');
    expect(mainEl).toBeInTheDocument();
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Debug/i }));
    const drawer = document.querySelector('aside');
    expect(drawer).toBeInTheDocument();
    expect(drawer).toHaveClass('absolute', 'top-0', 'right-0', 'bottom-0', 'z-30');

    // Every onboard display bezel viewport stays locked at 800x150 (16/3 inside 800x200)
    const lcdViewport = getViewport(
      screen.getByRole('button', { name: /Expand S700 Overhead LCD/i }),
    );
    expect(lcdViewport.style.width).toBe('800px');
    expect(lcdViewport.style.height).toBe('150px');
  });

  it('mounts PlatformPimsBoard outside <main> and outside the h-dvh onboard stage', () => {
    render(<HomePage />);
    fireEvent.click(screen.getByRole('button', { name: /^Sim$/i }));

    const mainEl = document.querySelector('main')!;
    const onboardLcd = getViewport(
      screen.getByRole('button', { name: /Expand S700 Overhead LCD/i }),
    );
    const beforeW = onboardLcd.style.width;
    const beforeH = onboardLcd.style.height;

    expect(document.getElementById('platform-pims')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Platform$/i }));
    const platformSection = document.getElementById('platform-pims');
    expect(platformSection).toBeInTheDocument();
    expect(mainEl.contains(platformSection)).toBe(false);

    // Stage wrapper around <main> is h-dvh and does NOT contain #platform-pims
    const stageWrapper = mainEl.closest('.h-dvh');
    expect(stageWrapper).toBeInTheDocument();
    expect(stageWrapper?.contains(platformSection)).toBe(false);

    // Onboard LCD stays exact same size after Platform toggle
    expect(onboardLcd.style.width).toBe(beforeW);
    expect(onboardLcd.style.height).toBe(beforeH);
  });
});

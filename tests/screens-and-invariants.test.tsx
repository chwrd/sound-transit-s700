// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PlatformPimsBoard } from '@/components/screens/platform/PlatformPimsBoard';
import {
  S1ESuiteDoorIndicator,
  S1ESuiteFrontLed,
  S1ESuiteInteriorLed,
  S1ESuiteOverheadLcd,
  S1ESuiteRunNumberLed,
  S1ESuiteSideLed,
  S1OrigFrontLed,
  S1OrigInteriorLed,
  S1OrigRunNumberLed,
  S1OrigSideLed,
} from '@/components/screens/series-1';
import {
  S2DoorIndicator,
  S2FrontLedSign,
  S2InteriorSideLed,
  S2OverheadLcdClassic,
  S2RunNumberLed,
  S2SideLedSign,
} from '@/components/screens/series-2';
import { STATION_META, STOPS } from '@/hooks/useSimulatedTrain';
import type { StopData, TrainSnapshot } from '@/lib/types';

const baseSnapshot: TrainSnapshot = {
  id: 'screen-test',
  vehicleId: 'S700-237B',
  carNumber: '237B',
  isLeadingCab: true,
  runNumber: '034',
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
  progressToNextStop: 0.45,
  stationCode: '49',
  sharedLines: ['1', '2'],
  connectToLine: '2',
  servesAirport: false,
  doorSide: 'left',
  doorsOpen: false,
  doorState: 'closed',
  etas: [
    {
      stopId: 'N03',
      stopName: 'Capitol Hill Station',
      shortDisplayName: 'Capitol Hill',
      etaMinutes: 2,
      scheduled: false,
      isPredicted: true,
      doorSide: 'left',
    },
    {
      stopId: 'N05',
      stopName: 'University of Washington Station',
      shortDisplayName: 'Univ of Washington',
      etaMinutes: 5,
      scheduled: false,
      isPredicted: true,
      doorSide: 'left',
    },
  ],
  alerts: [],
  transfers: [],
  isSimulated: true,
  timestamp: '2026-12-28T20:00:00.000Z',
};

function readDirFilesRecursive(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...readDirFilesRecursive(full));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Screen isolation and architecture guardrails', () => {
  const screensRoot = path.resolve(process.cwd(), 'src/components/screens');

  it('has zero cross-imports between series-1 and series-2', () => {
    const s1Files = readDirFilesRecursive(path.join(screensRoot, 'series-1'));
    const s2Files = readDirFilesRecursive(path.join(screensRoot, 'series-2'));

    for (const file of s1Files) {
      const src = fs.readFileSync(file, 'utf8');
      expect(src, `${path.basename(file)} imports series-2`).not.toMatch(
        /from\s+['"][^'"]*series-2/,
      );
    }
    for (const file of s2Files) {
      const src = fs.readFileSync(file, 'utf8');
      expect(src, `${path.basename(file)} imports series-1`).not.toMatch(
        /from\s+['"][^'"]*series-1/,
      );
    }
  });

  it('forbids ScreenBezel imports, viewport breakpoints, vw/vh units, and prohibited copy in screen components', () => {
    const allScreenFiles = readDirFilesRecursive(screensRoot);
    expect(allScreenFiles.length).toBeGreaterThan(15);

    for (const file of allScreenFiles) {
      const src = fs.readFileSync(file, 'utf8');
      const rel = path.relative(screensRoot, file);

      expect(src, `${rel} must not import ScreenBezel`).not.toMatch(
        /ScreenBezel/,
      );
      expect(src, `${rel} must not use Tailwind viewport breakpoints`).not.toMatch(
        /\b(?:sm|md|lg|xl|2xl):/,
      );
      expect(src, `${rel} must not use @media queries`).not.toMatch(/@media\b/);
      expect(src, `${rel} must not use vw/vh units`).not.toMatch(
        /\d(?:\.\d+)?(?:d?vh|d?vw)\b/,
      );
      expect(src, `${rel} must not include prohibited signage copy`).not.toMatch(
        /SIMULATED SERVICE|DO NOT BOARD|World Cup|matchday/i,
      );
    }
  });
});

describe('Series 2 (S700) screens', () => {
  it('renders S2OverheadLcdClassic with 4 stops and italic destination announcement', () => {
    const { rerender } = render(
      <S2OverheadLcdClassic
        snapshot={baseSnapshot}
        stops={STOPS}
        stationMeta={STATION_META}
      />,
    );

    expect(screen.getByText('CAPITOL HILL')).toBeInTheDocument();
    expect(screen.getByText(/This is the train to LYNNWOOD CITY CENTER\. Next stop CAPITOL HILL\./i)).toBeInTheDocument();

    // During STOPPED_AT, anchor shifts to currentStopId (Westlake)
    rerender(
      <S2OverheadLcdClassic
        snapshot={{ ...baseSnapshot, phase: 'STOPPED_AT' }}
        stops={STOPS}
        stationMeta={STATION_META}
      />,
    );
    expect(screen.getByText('WESTLAKE')).toBeInTheDocument();
  });

  it('renders S2FrontLedSign with leading amber vs trailing red marker bars and headsign abbreviations', () => {
    const { rerender } = render(
      <S2FrontLedSign
        snapshot={{ ...baseSnapshot, headsign: 'Federal Way Downtown', isLeadingCab: true }}
        bloom
      />,
    );

    expect(screen.getByLabelText('Leading cab amber marker light')).toHaveStyle({
      backgroundColor: 'rgb(245, 166, 35)', // #f5a623 (Line Yellow)
    });
    expect(
      screen.getByLabelText(/Front LED sign: 1 Line FEDERAL WAY/i),
    ).toBeInTheDocument();

    rerender(
      <S2FrontLedSign
        snapshot={{
          ...baseSnapshot,
          lineId: '2',
          headsign: 'Downtown Redmond',
          isLeadingCab: false,
        }}
        bloom={false}
      />,
    );

    const trailingBar = screen.getByLabelText('Rear cab red marker light');
    expect(trailingBar).toHaveStyle({
      backgroundColor: 'rgb(239, 68, 68)', // #ef4444
      boxShadow: 'none',
    });
    expect(
      screen.getByLabelText(/Front LED sign: 2 Line DTWN REDMOND/i),
    ).toBeInTheDocument();

    rerender(
      <S2FrontLedSign
        snapshot={{ ...baseSnapshot, headsign: 'International District/Chinatown' }}
      />,
    );
    expect(
      screen.getByLabelText(/Front LED sign: 1 Line ID\/CHINATOWN/i),
    ).toBeInTheDocument();
  });

  it('renders S2InteriorSideLed with phase-aware text', () => {
    const { rerender } = render(<S2InteriorSideLed snapshot={baseSnapshot} />);
    expect(
      screen.getByLabelText('Interior side-wall LED showing NEXT: CAPITOL HILL'),
    ).toBeInTheDocument();

    rerender(
      <S2InteriorSideLed
        snapshot={{ ...baseSnapshot, phase: 'IN_TRANSIT_TO', progressToNextStop: 0.1 }}
      />,
    );
    expect(
      screen.getByLabelText(
        'Interior side-wall LED showing NEXT: CAPITOL HILL · TRAIN IS DEPARTING, PLEASE HOLD ON',
      ),
    ).toBeInTheDocument();

    // At exact 0.25 threshold or non-transit phase, Hold On message is cleared
    rerender(
      <S2InteriorSideLed
        snapshot={{ ...baseSnapshot, phase: 'IN_TRANSIT_TO', progressToNextStop: 0.25 }}
      />,
    );
    expect(
      screen.getByLabelText('Interior side-wall LED showing NEXT: CAPITOL HILL'),
    ).toBeInTheDocument();

    rerender(
      <S2InteriorSideLed
        snapshot={{ ...baseSnapshot, phase: 'INCOMING_AT', progressToNextStop: 0.1 }}
      />,
    );
    expect(
      screen.getByLabelText('Interior side-wall LED showing ARRIVING: CAPITOL HILL'),
    ).toBeInTheDocument();

    rerender(
      <S2InteriorSideLed
        snapshot={{ ...baseSnapshot, phase: 'STOPPED_AT', etas: [{ stopId: 'C03', stopName: 'Westlake Station', etaMinutes: 0 }] }}
      />,
    );
    expect(
      screen.getByLabelText('Interior side-wall LED showing WESTLAKE'),
    ).toBeInTheDocument();
  });

  it('renders S2SideLedSign and S2RunNumberLed formatting', () => {
    const { rerender } = render(
      <S2SideLedSign snapshot={{ ...baseSnapshot, headsign: 'Lynnwood City Center' }} />,
    );
    expect(
      screen.getByLabelText('Side exterior LED: 1 Line LYNNWOOD'),
    ).toBeInTheDocument();

    rerender(<S2RunNumberLed snapshot={{ ...baseSnapshot, runNumber: '5' }} />);
    expect(screen.getByLabelText('Run number LED showing 005')).toBeInTheDocument();

    rerender(<S2RunNumberLed snapshot={{ ...baseSnapshot, runNumber: '9876' }} />);
    expect(screen.getByLabelText('Run number LED showing 876')).toBeInTheDocument();

    rerender(<S2RunNumberLed snapshot={{ ...baseSnapshot, runNumber: '' }} />);
    expect(screen.getByLabelText('Run number LED showing 000')).toBeInTheDocument();
  });

  it('renders S2DoorIndicator colors, 2Hz blink, door side labels, and prop precedence', () => {
    const { rerender } = render(
      <S2DoorIndicator snapshot={{ ...baseSnapshot, doorState: 'closed', doorSide: 'left' }} />,
    );
    expect(
      screen.getByLabelText('S700 door-jamb LED strips (Closed: Solid blue LEDs)'),
    ).toBeInTheDocument();
    expect(screen.getByText('Left Doors')).toBeInTheDocument();

    rerender(
      <S2DoorIndicator
        snapshot={{ ...baseSnapshot, doorState: 'closed', doorSide: 'right' }}
        doorState="opening"
      />,
    );
    const openingEl = screen.getByLabelText(
      'S700 door-jamb LED strips (Opening: Flashing green LEDs)',
    );
    expect(openingEl.firstElementChild).toHaveClass('animate-led-blink-2hz', 'bg-[#22c55e]');
    expect(screen.getByText('Right Doors')).toBeInTheDocument();

    rerender(
      <S2DoorIndicator snapshot={{ ...baseSnapshot, doorState: 'open', doorSide: 'both' }} />,
    );
    const openEl = screen.getByLabelText(
      'S700 door-jamb LED strips (Open: Solid green LEDs)',
    );
    expect(openEl.firstElementChild).toHaveClass('bg-[#22c55e]');
    expect(openEl.firstElementChild).not.toHaveClass('animate-led-blink-2hz');
    expect(screen.getByText('Both Doors')).toBeInTheDocument();

    rerender(
      <S2DoorIndicator snapshot={{ ...baseSnapshot, doorState: 'closing', doorSide: 'none' }} />,
    );
    const closingEl = screen.getByLabelText(
      'S700 door-jamb LED strips (Closing: Flashing red LEDs)',
    );
    expect(closingEl.firstElementChild).toHaveClass('animate-led-blink-2hz', 'bg-[#ef4444]');
    expect(screen.getByText('Doors')).toBeInTheDocument();
  });
});

describe('Series 1 (Kinkisharyo Original & Refurbish) screens', () => {
  it('renders S1 Original monochrome marquee, 2-digit run number, side, and interior LEDs', () => {
    const { rerender } = render(<S1OrigFrontLed snapshot={baseSnapshot} />);
    expect(screen.getByRole('img')).toHaveAttribute(
      'aria-label',
      'Series 1 Original front LED sign: LYNNWOOD CITY CENTER   1 LINE',
    );

    rerender(<S1OrigRunNumberLed snapshot={{ ...baseSnapshot, runNumber: '7' }} />);
    expect(
      screen.getByLabelText('Series 1 Original windshield run number: 07'),
    ).toBeInTheDocument();

    rerender(<S1OrigRunNumberLed snapshot={{ ...baseSnapshot, runNumber: '' }} />);
    expect(
      screen.getByLabelText('Series 1 Original windshield run number: 32'),
    ).toBeInTheDocument();

    rerender(<S1OrigSideLed snapshot={baseSnapshot} />);
    expect(screen.getByRole('img')).toHaveAttribute(
      'aria-label',
      'Series 1 Original side LED sign: 1 LINE  LYNNWOOD CITY CENTER',
    );

    rerender(<S1OrigInteriorLed snapshot={baseSnapshot} />);
    expect(
      screen.getByLabelText('Series 1 Original interior side-wall LED: NEXT STOP: CAPITOL HILL'),
    ).toBeInTheDocument();

    rerender(
      <S1OrigInteriorLed snapshot={{ ...baseSnapshot, phase: 'INCOMING_AT' }} />,
    );
    expect(
      screen.getByLabelText('Series 1 Original interior side-wall LED: ARRIVING: CAPITOL HILL'),
    ).toBeInTheDocument();

    rerender(
      <S1OrigInteriorLed snapshot={{ ...baseSnapshot, phase: 'STOPPED_AT' }} />,
    );
    expect(
      screen.getByLabelText('Series 1 Original interior side-wall LED: NOW: CAPITOL HILL'),
    ).toBeInTheDocument();

    rerender(
      <S1OrigInteriorLed snapshot={{ ...baseSnapshot, etas: [], headsign: '' }} />,
    );
    expect(
      screen.getByLabelText('Series 1 Original interior side-wall LED: SOUND TRANSIT'),
    ).toBeInTheDocument();
  });

  it('renders S1 E-Suite LED signs with abbreviated headsigns, 3-digit run #, and mixed-case interior text', () => {
    const { rerender } = render(
      <S1ESuiteFrontLed snapshot={{ ...baseSnapshot, lineId: '2', headsign: 'Downtown Redmond' }} />,
    );
    expect(
      screen.getByLabelText('Series 1 Refurbish front LED sign: 2 Line DTWN REDMOND'),
    ).toBeInTheDocument();

    rerender(
      <S1ESuiteSideLed snapshot={{ ...baseSnapshot, headsign: 'Federal Way Downtown' }} />,
    );
    expect(
      screen.getByLabelText('Series 1 Refurbish exterior side LED sign: 1 Line FEDERAL WAY'),
    ).toBeInTheDocument();

    rerender(<S1ESuiteRunNumberLed snapshot={{ ...baseSnapshot, runNumber: '9' }} />);
    expect(
      screen.getByLabelText('Series 1 Refurbish windshield run number: 009'),
    ).toBeInTheDocument();

    rerender(<S1ESuiteRunNumberLed snapshot={{ ...baseSnapshot, runNumber: '' }} />);
    expect(
      screen.getByLabelText('Series 1 Refurbish windshield run number: 054'),
    ).toBeInTheDocument();

    rerender(
      <S1ESuiteInteriorLed snapshot={{ ...baseSnapshot, phase: 'IN_TRANSIT_TO' }} />,
    );
    expect(
      screen.getByLabelText('Series 1 Refurbish interior wall LED: Next stop: Capitol Hill'),
    ).toBeInTheDocument();

    rerender(
      <S1ESuiteInteriorLed snapshot={{ ...baseSnapshot, phase: 'INCOMING_AT' }} />,
    );
    expect(
      screen.getByLabelText('Series 1 Refurbish interior wall LED: Now arriving: Capitol Hill'),
    ).toBeInTheDocument();

    rerender(
      <S1ESuiteInteriorLed
        snapshot={{
          ...baseSnapshot,
          phase: 'STOPPED_AT',
          etas: [{ stopId: 'C03', stopName: 'WESTLAKE STATION', etaMinutes: 0 }],
        }}
      />,
    );
    expect(
      screen.getByLabelText('Series 1 Refurbish interior wall LED: Westlake Station'),
    ).toBeInTheDocument();
  });

  it('renders S1ESuiteOverheadLcd 4-stop strip, gray exit panel updates, and ETA fallback', () => {
    const { rerender } = render(
      <S1ESuiteOverheadLcd
        snapshot={{ ...baseSnapshot, phase: 'IN_TRANSIT_TO', doorSide: 'left' }}
        stops={STOPS}
        stationMeta={STATION_META}
      />,
    );

    expect(
      screen.getByLabelText('Series 1 Refurbish overhead 4-stop LCD (1 Line)'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Exit /i)).not.toBeInTheDocument();

    rerender(
      <S1ESuiteOverheadLcd
        snapshot={{ ...baseSnapshot, phase: 'INCOMING_AT', doorSide: 'left' }}
        stops={STOPS}
        stationMeta={STATION_META}
      />,
    );
    expect(screen.getByText('Exit left')).toBeInTheDocument();

    rerender(
      <S1ESuiteOverheadLcd
        snapshot={{ ...baseSnapshot, phase: 'STOPPED_AT', doorSide: 'both' }}
        stops={STOPS}
        stationMeta={STATION_META}
      />,
    );
    expect(screen.getByText('Exit both sides')).toBeInTheDocument();

    rerender(
      <S1ESuiteOverheadLcd
        snapshot={{ ...baseSnapshot, phase: 'STOPPED_AT', doorSide: 'none' }}
        stops={STOPS}
        stationMeta={STATION_META}
      />,
    );
    expect(screen.queryByText(/Exit /i)).not.toBeInTheDocument();

    // Fallback when stops have no sequence metadata
    const unsequencedStops: StopData[] = [
      { id: 'X1', name: 'Alpha', lat: 47.6, lon: -122.3, lineIds: ['1'], sequences: {} },
    ];
    rerender(
      <S1ESuiteOverheadLcd
        snapshot={baseSnapshot}
        stops={unsequencedStops}
        stationMeta={{}}
      />,
    );
    expect(screen.getByText('Capitol Hill')).toBeInTheDocument();
  });

  it('renders S1ESuiteDoorIndicator 1Hz blink states and precedence', () => {
    const { rerender, container } = render(
      <S1ESuiteDoorIndicator snapshot={{ ...baseSnapshot, doorState: 'closed' }} />,
    );
    expect(
      screen.getByLabelText('Series 1 Refurbish door indicator: CLOSED · BLUE'),
    ).toBeInTheDocument();
    expect(container.querySelector('.animate-led-blink-1hz')).toBeNull();

    rerender(
      <S1ESuiteDoorIndicator
        snapshot={{ ...baseSnapshot, doorState: 'closed' }}
        doorState="opening"
      />,
    );
    expect(
      screen.getByLabelText('Series 1 Refurbish door indicator: OPENING · BLUE'),
    ).toBeInTheDocument();
    expect(container.querySelector('.animate-led-blink-1hz')).toBeInTheDocument();

    rerender(
      <S1ESuiteDoorIndicator snapshot={{ ...baseSnapshot, doorState: 'open' }} />,
    );
    expect(
      screen.getByLabelText('Series 1 Refurbish door indicator: OPEN · GREEN'),
    ).toBeInTheDocument();
    expect(container.querySelector('.animate-led-blink-1hz')).toBeNull();

    rerender(
      <S1ESuiteDoorIndicator snapshot={{ ...baseSnapshot, doorState: 'closing' }} />,
    );
    expect(
      screen.getByLabelText('Series 1 Refurbish door indicator: CLOSING'),
    ).toBeInTheDocument();
    expect(container.querySelector('.animate-led-blink-1hz')).toBeInTheDocument();
  });

  it('assigns unique SVG filter IDs across multiple S1ESuiteDoorIndicator instances', () => {
    const { container } = render(
      <>
        <S1ESuiteDoorIndicator snapshot={{ ...baseSnapshot, doorState: 'closed' }} />
        <S1ESuiteDoorIndicator snapshot={{ ...baseSnapshot, doorState: 'open' }} />
      </>,
    );

    const filters = Array.from(container.querySelectorAll('filter'));
    expect(filters).toHaveLength(2);
    const ids = filters.map((f) => f.getAttribute('id'));
    expect(ids[0]).toBeTruthy();
    expect(ids[1]).toBeTruthy();
    expect(ids[0]).not.toBe(ids[1]);

    const filteredGroups = Array.from(container.querySelectorAll('g[filter]'));
    expect(filteredGroups.map((g) => g.getAttribute('filter'))).toEqual([
      `url(#${ids[0]})`,
      `url(#${ids[1]})`,
    ]);
  });
});

describe('PlatformPimsBoard modes and filtering', () => {
  it('renders arrival rows with abbreviations, shared-trunk second line, and ETA labels', () => {
    const { rerender } = render(
      <PlatformPimsBoard
        snapshot={{
          ...baseSnapshot,
          lineId: '1',
          direction: 'SB',
          headsign: 'Federal Way Downtown',
          servesAirport: true,
          sharedLines: ['1', '2'],
          phase: 'STOPPED_AT',
          etas: [{ stopId: 'C03', stopName: 'Westlake', etaMinutes: 0, scheduled: false }],
        }}
        lineFilter="all"
      />,
    );

    expect(screen.getByText('Federal Way')).toBeInTheDocument();
    expect(screen.getByText('Now')).toBeInTheDocument();
    expect(screen.getByText('Dtwn Redmond')).toBeInTheDocument();
    expect(screen.getByText('5 min')).toBeInTheDocument();

    // Filtering to 1 Line removes the 2 Line shared row
    rerender(
      <PlatformPimsBoard
        snapshot={{
          ...baseSnapshot,
          lineId: '1',
          direction: 'NB',
          headsign: 'Lynnwood City Center',
          sharedLines: ['1', '2'],
          phase: 'INCOMING_AT',
          etas: [{ stopId: 'C03', stopName: 'Westlake', etaMinutes: 1, scheduled: true }],
        }}
        lineFilter="1"
      />,
    );
    expect(screen.getAllByText('Lynnwood')).toHaveLength(2);
    expect(screen.getByText('Due')).toBeInTheDocument();
    expect(screen.getByText('10 min')).toBeInTheDocument();
    expect(screen.queryByText('5 min')).not.toBeInTheDocument();
  });

  it('switches between arrivals, warning, and emergency banners based on alerts and overrides', () => {
    const warningAlert = {
      id: 'w1',
      severity: 'warning' as const,
      header: 'Delay',
      description: 'Single tracking near SODO.',
      affectedLines: ['1' as const],
    };
    const severeAlert = {
      id: 'e1',
      severity: 'severe' as const,
      header: 'Evacuate',
      description: 'Follow station staff instructions.',
      affectedLines: ['1' as const],
    };

    const { rerender } = render(
      <PlatformPimsBoard snapshot={{ ...baseSnapshot, alerts: [warningAlert] }} />,
    );
    expect(screen.getByText('Service Alert')).toBeInTheDocument();
    expect(screen.getByText('Single tracking near SODO.')).toBeInTheDocument();

    // info override suppresses warning alert and restores arrivals
    rerender(
      <PlatformPimsBoard
        snapshot={{ ...baseSnapshot, alerts: [warningAlert] }}
        alertSeverityOverride="info"
      />,
    );
    expect(screen.getByLabelText('Platform PIMS Arrival Predictions')).toBeInTheDocument();

    // severe alert triggers EMERGENCY banner automatically
    rerender(
      <PlatformPimsBoard
        snapshot={{ ...baseSnapshot, alerts: [warningAlert, severeAlert] }}
      />,
    );
    expect(screen.getByText('EMERGENCY')).toBeInTheDocument();
    expect(screen.getByText('Follow station staff instructions.')).toBeInTheDocument();

    // emergency override works even without alerts
    rerender(
      <PlatformPimsBoard
        snapshot={baseSnapshot}
        alertSeverityOverride="emergency"
      />,
    );
    expect(screen.getByText('EMERGENCY')).toBeInTheDocument();
    expect(
      screen.getByText(/Exit the station immediately/i),
    ).toBeInTheDocument();
  });
});

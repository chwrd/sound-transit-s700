// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import HomePage from '@/app/page';
import { DebugDrawer } from '@/components/DebugDrawer';
import { GtfsDataPanel } from '@/components/GtfsDataPanel';
import { useSimulatedTrain } from '@/hooks/useSimulatedTrain';
import type { TrainSnapshot } from '@/lib/types';

const sampleSnapshot: TrainSnapshot = {
  id: '455.627546',
  vehicleId: '287',
  carNumber: '287',
  tripId: 'LLR_WEEKDAY_100479_1008',
  runNumber: '24',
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
  stationCode: '50',
  sharedLines: ['1', '2'],
  connectToLine: '2',
  servesAirport: false,
  doorSide: 'left',
  doorsOpen: false,
  doorState: 'closed',
  speedMph: 38,
  speedSource: 'estimated',
  lat: 47.6114,
  lon: -122.3375,
  consistCars: 4,
  etas: [
    {
      stopId: 'N03',
      stopName: 'Capitol Hill Station',
      shortDisplayName: 'Capitol Hill',
      etaMinutes: 0,
      arrivalTimeIso: '2026-12-28T20:00:00.000Z',
      isPredicted: true,
      delaySeconds: 185,
      doorSide: 'left',
    },
    {
      stopId: 'N05',
      stopName: 'University of Washington Station',
      shortDisplayName: 'Univ of Washington',
      etaMinutes: 4,
      arrivalTimeIso: '2026-12-28T20:04:00.000Z',
      isPredicted: false,
      delaySeconds: -45,
      doorSide: 'left',
    },
  ],
  alerts: [
    {
      id: 'alert-1',
      severity: 'warning',
      header: '1 Line signal delay',
      description: 'Expect 5 minute delays near Westlake.',
      affectedLines: ['1'],
      activeFrom: '2026-12-28T19:00:00.000Z',
      url: 'https://www.soundtransit.org/alerts',
    },
  ],
  transfers: [
    {
      id: 'monorail',
      label: 'Seattle Monorail',
      mode: 'rail',
      color: '#1e3a8a',
    },
  ],
  isSimulated: false,
  timestamp: '2026-12-28T20:00:00.000Z',
};

beforeEach(() => {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('DebugDrawer view-scoped controls', () => {
  it('shows S700 cab markers and door LEDs on Series 2, and hides them on S1 Original', () => {
    const onClose = vi.fn();
    const { result } = renderHook(() => useSimulatedTrain(false));
    const { rerender } = render(<DebugDrawer sim={result.current} onClose={onClose} />);

    expect(screen.getByText('S700 · PIMS')).toBeInTheDocument();
    expect(screen.getByText('(3-digit)')).toBeInTheDocument();
    expect(screen.getByText('Cab Marker Bars')).toBeInTheDocument();
    expect(screen.getByText('Door LEDs')).toBeInTheDocument();
    expect(screen.queryByText('Platform Alerts')).not.toBeInTheDocument();

    // Active train selector lists all 7 seeded 1 Line runs and switches selection
    const trainSelect = screen.getByLabelText(/Active Train \(7 on 1 Line\)/i) as HTMLSelectElement;
    expect(trainSelect.options).toHaveLength(7);
    fireEvent.change(trainSelect, { target: { value: 'sim-1-041' } });
    expect(result.current.selectedTrainId).toBe('sim-1-041');

    // Run number input strips non-digits
    const runInput = screen.getByLabelText(/Run #/i) as HTMLInputElement;
    fireEvent.change(runInput, { target: { value: '1a2b3' } });
    expect(result.current.runNumberOverride).toBe('123');

    // Playback buttons mutate hook state
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(result.current.paused).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Step Phase' }));
    expect(result.current.snapshot.phase).toBe('INCOMING_AT');
    fireEvent.click(screen.getByRole('button', { name: '5x' }));
    expect(result.current.speedMultiplier).toBe(5);

    // Switch to S1 Refurbish: badge, 3-digit run #, cab markers, and door LEDs stay visible
    act(() => {
      result.current.setTrainView({ series: 'series1', variant: 'esuite' });
    });
    rerender(<DebugDrawer sim={result.current} onClose={onClose} />);

    expect(screen.getByText('S1 · Refurbish')).toBeInTheDocument();
    expect(screen.getByText('(3-digit)')).toBeInTheDocument();
    expect(screen.getByText('Cab Marker Bars')).toBeInTheDocument();
    expect(screen.getByText('Door LEDs')).toBeInTheDocument();

    // Switch to S1 Original and enable Platform alerts
    act(() => {
      result.current.setTrainView({ series: 'series1', variant: 'original' });
      result.current.setShowPlatform(true);
    });
    rerender(<DebugDrawer sim={result.current} onClose={onClose} />);

    expect(screen.getByText('S1 · Original')).toBeInTheDocument();
    expect(screen.getByText('(2-digit)')).toBeInTheDocument();
    expect(screen.queryByText('Cab Marker Bars')).not.toBeInTheDocument();
    expect(screen.queryByText('Door LEDs')).not.toBeInTheDocument();
    expect(screen.getByText('Platform Alerts')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Show Alert Banner'));
    expect(result.current.alertEnabled).toBe(true);
    rerender(<DebugDrawer sim={result.current} onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Emergency' }));
    expect(result.current.alertSeverity).toBe('emergency');

    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(result.current.paused).toBe(false);
    expect(result.current.speedMultiplier).toBe(1);
    expect(result.current.alertEnabled).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Close debug drawer' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('GtfsDataPanel', () => {
  it('renders telemetry cards, upcoming stops, alerts, transfers, and interactive tabs', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const onSelectLiveTrain = vi.fn();
    const onSwitchToLive = vi.fn();
    const onRefreshLive = vi.fn();
    const onScrollTop = vi.fn();

    render(
      <GtfsDataPanel
        snapshot={sampleSnapshot}
        liveTrains={[sampleSnapshot]}
        mode="live"
        lineId="1"
        updatedAt="2026-12-28T20:00:00.000Z"
        stale={false}
        loading={false}
        error={null}
        onSelectLiveTrain={onSelectLiveTrain}
        onSwitchToLive={onSwitchToLive}
        onRefreshLive={onRefreshLive}
        onScrollTop={onScrollTop}
      />,
    );

    // Telemetry highlights
    expect(screen.getByText('Series 2 · 200–399')).toBeInTheDocument();
    expect(screen.getByText('~38')).toBeInTheDocument();
    expect(screen.getByText('GPS Est')).toBeInTheDocument();
    expect(screen.getByText('47.6114, -122.3375')).toBeInTheDocument();

    // Upcoming stops & delays
    expect(screen.getByText('Due')).toBeInTheDocument();
    expect(screen.getByText('4 min')).toBeInTheDocument();
    expect(screen.getByText('+3m 5s')).toBeInTheDocument();
    expect(screen.getByText('−45s')).toBeInTheDocument();

    // Alerts & transfers
    expect(screen.getByText('1 Line signal delay')).toBeInTheDocument();
    expect(screen.getByText('Details ↗')).toHaveAttribute(
      'href',
      'https://www.soundtransit.org/alerts',
    );
    expect(screen.getByText('Seattle Monorail')).toBeInTheDocument();

    // Action buttons
    fireEvent.click(screen.getByRole('button', { name: /Refresh Feed/i }));
    expect(onRefreshLive).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: /Back to Displays/i }));
    expect(onScrollTop).toHaveBeenCalledTimes(1);

    // Stops filter & search
    fireEvent.click(screen.getByRole('button', { name: /Shared \(/i }));
    const stopsTable = screen.getByRole('table');
    expect(within(stopsTable).getByText('Westlake')).toBeInTheDocument();
    const search = screen.getByPlaceholderText(/Search station/i);
    fireEvent.change(search, { target: { value: 'zzzz-no-match' } });
    expect(screen.getByText(/No stations match/i)).toBeInTheDocument();
    fireEvent.change(search, { target: { value: '' } });

    // Live Fleet tab
    fireEvent.click(screen.getByRole('tab', { name: /Live Fleet/i }));
    const fleetBtn = screen.getByRole('button', { name: 'Selected' });
    fireEvent.click(fleetBtn);
    expect(onSelectLiveTrain).toHaveBeenCalledWith('455.627546');

    // Stop Aliases tab
    fireEvent.click(screen.getByRole('tab', { name: /Stop Aliases/i }));
    const aliasInput = screen.getByPlaceholderText(/Filter child ID/i);
    fireEvent.change(aliasInput, { target: { value: 'E25-T2' } });
    expect(screen.getByText('E25-T2')).toBeInTheDocument();

    // Raw JSON tab + Copy JSON
    fireEvent.click(screen.getByRole('tab', { name: 'Raw JSON' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy JSON' }));
    });
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText.mock.calls[0][0]).toContain('"455.627546"');
    expect(screen.getByRole('button', { name: 'Copied!' })).toBeInTheDocument();
  });

  it('shows simulated empty fleet prompt and triggers onSwitchToLive', () => {
    const onSwitchToLive = vi.fn();
    render(
      <GtfsDataPanel
        snapshot={{ ...sampleSnapshot, isSimulated: true, alerts: [], transfers: [] }}
        liveTrains={[]}
        mode="sim"
        lineId="1"
        updatedAt={null}
        stale={false}
        loading={false}
        error={null}
        onSelectLiveTrain={vi.fn()}
        onSwitchToLive={onSwitchToLive}
        onRefreshLive={vi.fn()}
        onScrollTop={vi.fn()}
      />,
    );

    expect(screen.getByText(/No active alerts affecting this train/i)).toBeInTheDocument();
    expect(screen.getByText(/No transfer connections listed/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Live Fleet' }));
    fireEvent.click(screen.getByRole('button', { name: /Enable Live Mode/i }));
    expect(onSwitchToLive).toHaveBeenCalledTimes(1);
  });

  it('shows honest loading/fallback status when live mode falls back to a simulated snapshot', () => {
    const { rerender } = render(
      <GtfsDataPanel
        snapshot={{ ...sampleSnapshot, isSimulated: true }}
        liveTrains={[]}
        mode="live"
        lineId="2"
        updatedAt={null}
        stale={false}
        loading={true}
        error={null}
        onSelectLiveTrain={vi.fn()}
        onSwitchToLive={vi.fn()}
        onRefreshLive={vi.fn()}
        onScrollTop={vi.fn()}
      />,
    );

    expect(screen.getByText('Live · Loading')).toBeInTheDocument();
    expect(screen.getByText('LOADING')).toBeInTheDocument();

    rerender(
      <GtfsDataPanel
        snapshot={{ ...sampleSnapshot, isSimulated: true }}
        liveTrains={[]}
        mode="live"
        lineId="2"
        updatedAt={null}
        stale={false}
        loading={false}
        error={null}
        onSelectLiveTrain={vi.fn()}
        onSwitchToLive={vi.fn()}
        onRefreshLive={vi.fn()}
        onScrollTop={vi.fn()}
      />,
    );

    expect(screen.getByText('Live · No Live Train')).toBeInTheDocument();
    expect(screen.getByText('NO LIVE')).toBeInTheDocument();
  });
});

describe('HomePage fleet grids and live mode auto-suggestion', () => {
  it('renders strictly isolated display inventories for S2, S1 Original, and S1 Refurbish', () => {
    render(<HomePage />);
    fireEvent.click(screen.getByRole('button', { name: /^Sim$/i }));
    const main = document.querySelector('main')!;

    // Default: S2 PIMS has 6 bezels (LCD + 2 side/interior + front + run + door)
    expect(within(main).getAllByRole('button', { name: /^Expand /i })).toHaveLength(6);
    expect(within(main).getByRole('button', { name: /S700 Overhead LCD · PIMS/i })).toBeInTheDocument();

    // Switch to S2 Classic
    fireEvent.click(screen.getByRole('button', { name: /^Classic$/i }));
    expect(within(main).getByRole('button', { name: /S700 Overhead LCD · Classic/i })).toBeInTheDocument();

    // Switch to S1 Original: strictly 4 LEDs, NO LCD, NO door LEDs
    fireEvent.click(screen.getByRole('button', { name: /^Series 1$/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Original$/i }));
    expect(within(main).getAllByRole('button', { name: /^Expand /i })).toHaveLength(4);
    expect(within(main).queryByRole('button', { name: /LCD/i })).not.toBeInTheDocument();
    expect(within(main).queryByRole('button', { name: /Door/i })).not.toBeInTheDocument();

    // Switch to S1 Refurbish: 6 bezels including Refurbish LCD and 3-Bar Door LEDs
    fireEvent.click(screen.getByRole('button', { name: /^Refurbish$/i }));
    expect(within(main).getAllByRole('button', { name: /^Expand /i })).toHaveLength(6);
    expect(within(main).getByRole('button', { name: /S1 Refurbish Overhead LCD/i })).toBeInTheDocument();
    expect(within(main).getByRole('button', { name: /Refurbish Door LEDs/i })).toBeInTheDocument();
  });

  it('auto-suggests fleet series once per live train and respects manual override afterward', async () => {
    vi.useFakeTimers();
    const s1LiveTrain: TrainSnapshot = {
      ...sampleSnapshot,
      id: 'live-s1-142',
      vehicleId: '142',
      carNumber: '142',
    };

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request) => {
        const url = String(input);
        if (url.startsWith('/api/trains')) {
          return Response.json({
            trains: [s1LiveTrain],
            mode: 'live',
            updatedAt: '2026-12-28T20:00:00.000Z',
          });
        }
        return Response.json({
          train: s1LiveTrain,
          mode: 'live',
          updatedAt: '2026-12-28T20:00:00.000Z',
        });
      }),
    );

    const flushTicks = async (steps = 3) => {
      for (let i = 0; i < steps; i += 1) {
        await act(async () => {
          await vi.advanceTimersByTimeAsync(10);
        });
      }
    };

    render(<HomePage />);
    // Defaults to Live mode without needing to click the Live button
    expect(
      screen.getByRole('button', { name: /^Live$/i }),
    ).toHaveAttribute('aria-pressed', 'true');

    await flushTicks(4);

    // Live train selector includes the current/last station name
    expect(
      screen.getByRole('option', { name: /Car 142 · NB · Westlake → Lynnwood City Center/i }),
    ).toBeInTheDocument();

    // Auto-switched to Series 1 Refurbish for vehicle 142
    expect(
      screen.getByRole('button', { name: /^Series 1$/i }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(
      screen.getByRole('button', { name: /^Refurbish$/i }),
    ).toHaveAttribute('aria-pressed', 'true');

    // User manually switches back to Series 2; subsequent poll must NOT override it
    fireEvent.click(screen.getByRole('button', { name: /^Series 2 \(S700\)$/i }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(12_500);
    });
    expect(
      screen.getByRole('button', { name: /^Series 2 \(S700\)$/i }),
    ).toHaveAttribute('aria-pressed', 'true');
  });

  it('updates GTFS Data & Telemetry when switching trains in both Sim and Live modes', async () => {
    vi.useFakeTimers();
    const liveTrain1: TrainSnapshot = {
      ...sampleSnapshot,
      id: 'live-1-287',
      vehicleId: '287',
      carNumber: '287',
      runNumber: '24',
      tripId: 'TRIP_287',
      currentStopId: 'C03',
      nextStopId: 'N03',
    };
    const liveTrain2: TrainSnapshot = {
      ...sampleSnapshot,
      id: 'live-1-142',
      vehicleId: '142',
      carNumber: '142',
      runNumber: '77',
      tripId: 'TRIP_142',
      currentStopId: 'N03',
      nextStopId: 'N05',
    };

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request) => {
        const url = String(input);
        if (url.startsWith('/api/trains')) {
          return Response.json({
            trains: [liveTrain1, liveTrain2],
            mode: 'live',
            updatedAt: '2026-12-28T20:00:00.000Z',
          });
        }
        if (url.includes('live-1-142')) {
          return Response.json({
            train: liveTrain2,
            mode: 'live',
            updatedAt: '2026-12-28T20:00:02.000Z',
          });
        }
        return Response.json({
          train: liveTrain1,
          mode: 'live',
          updatedAt: '2026-12-28T20:00:01.000Z',
        });
      }),
    );

    render(<HomePage />);
    const gtfs = document.getElementById('gtfs-data')!;

    for (let i = 0; i < 3; i += 1) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(10);
      });
    }
    expect(within(gtfs).getByText('live-1-287')).toBeInTheDocument();
    expect(within(gtfs).getByText('Run 24')).toBeInTheDocument();
    expect(within(gtfs).getByText('TRIP_287')).toBeInTheDocument();

    // Switch live train via top selector -> GTFS telemetry reflects live-1-142 immediately
    const trainSelect = screen.getByLabelText('Select train run') as HTMLSelectElement;
    fireEvent.change(trainSelect, { target: { value: 'live-1-142' } });
    expect(within(gtfs).getByText('live-1-142')).toBeInTheDocument();
    expect(within(gtfs).getByText('Run 77')).toBeInTheDocument();
    expect(within(gtfs).getByText('TRIP_142')).toBeInTheDocument();

    // Switch to Sim mode and select Run 012 -> GTFS telemetry updates runNumber & snapshot ID
    fireEvent.click(screen.getByRole('button', { name: /^Sim$/i }));
    expect(within(gtfs).getByText('sim-1-034')).toBeInTheDocument();
    expect(within(gtfs).getByText('Run 034')).toBeInTheDocument();

    fireEvent.change(trainSelect, { target: { value: 'sim-1-012' } });
    expect(within(gtfs).getByText('sim-1-012')).toBeInTheDocument();
    expect(within(gtfs).getByText('Run 012')).toBeInTheDocument();
    expect(within(gtfs).getByText('244A')).toBeInTheDocument();

    // Upcoming Stops & Trip Updates is a scrollable region listing all remaining stations to terminus
    fireEvent.change(trainSelect, { target: { value: 'sim-1-019' } });
    const upcomingRegion = within(gtfs).getByRole('region', {
      name: 'Upcoming stops list',
    });
    expect(upcomingRegion.className).toContain('overflow-y-auto');
    expect(within(upcomingRegion).getAllByRole('listitem')).toHaveLength(27);
    expect(within(upcomingRegion).getByText('Federal Way Downtown')).toBeInTheDocument();
  });

  it('restores the previously tracked live or sim train on reload', async () => {
    vi.useFakeTimers();
    const live2Train1: TrainSnapshot = {
      ...sampleSnapshot,
      id: 'live-2-201',
      vehicleId: '201',
      carNumber: '201',
      lineId: '2',
      routeId: '2LINE',
      runNumber: '31',
      tripId: 'TRIP_201',
      currentStopId: 'E15',
      nextStopId: 'E17',
    };
    const live2Train2: TrainSnapshot = {
      ...sampleSnapshot,
      id: 'live-2-255',
      vehicleId: '255',
      carNumber: '255',
      lineId: '2',
      routeId: '2LINE',
      runNumber: '52',
      tripId: 'TRIP_255',
      currentStopId: 'E17',
      nextStopId: 'E19',
    };

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request) => {
        const url = String(input);
        if (url.includes('line=2')) {
          return Response.json({
            trains: [live2Train1, live2Train2],
            mode: 'live',
            updatedAt: '2026-12-28T20:00:00.000Z',
          });
        }
        if (url.includes('live-2-255')) {
          return Response.json({
            train: live2Train2,
            mode: 'live',
            updatedAt: '2026-12-28T20:00:01.000Z',
          });
        }
        return Response.json({
          trains: [],
          mode: 'live',
          updatedAt: '2026-12-28T20:00:00.000Z',
        });
      }),
    );

    const flushTicks = async (steps = 3) => {
      for (let i = 0; i < steps; i += 1) {
        await act(async () => {
          await vi.advanceTimersByTimeAsync(10);
        });
      }
    };

    const first = render(<HomePage />);
    await flushTicks();

    // Switch to 2 Line and pick live-2-255
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Select Link line' })).getByRole(
        'button',
        { name: /^2 Line$/i },
      ),
    );
    await flushTicks();
    fireEvent.change(screen.getByLabelText('Select train run'), {
      target: { value: 'live-2-255' },
    });
    await flushTicks();
    first.unmount();

    // Reload -> restores 2 Line + live-2-255
    const second = render(<HomePage />);
    await flushTicks();
    const gtfs2 = document.getElementById('gtfs-data')!;
    expect(
      within(screen.getByRole('group', { name: 'Select Link line' })).getByRole(
        'button',
        { name: /^2 Line$/i },
      ),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(within(gtfs2).getByText('live-2-255')).toBeInTheDocument();
    expect(within(gtfs2).getByText('Run 52')).toBeInTheDocument();

    // Now switch to Sim and pick sim-2-042, then reload
    fireEvent.click(screen.getByRole('button', { name: /^Sim$/i }));
    fireEvent.change(screen.getByLabelText('Select train run'), {
      target: { value: 'sim-2-042' },
    });
    second.unmount();

    render(<HomePage />);
    await flushTicks();
    const gtfs3 = document.getElementById('gtfs-data')!;
    expect(screen.getByRole('button', { name: /^Sim$/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(
      within(screen.getByRole('group', { name: 'Select Link line' })).getByRole(
        'button',
        { name: /^2 Line$/i },
      ),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(within(gtfs3).getByText('sim-2-042')).toBeInTheDocument();
  });
});

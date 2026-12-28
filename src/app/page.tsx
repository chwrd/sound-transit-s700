'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DebugDrawer } from '@/components/DebugDrawer';
import { ScreenBezel } from '@/components/ScreenBezel';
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
  S2OverheadLcdPims,
  S2RunNumberLed,
  S2SideLedSign,
} from '@/components/screens/series-2';
import { useLiveTrain } from '@/hooks/useLiveTrain';
import {
  ROUTES,
  STATION_META,
  STOPS,
  useSimulatedTrain,
} from '@/hooks/useSimulatedTrain';
import type { AppMode, FleetSeries, LineId, TrainView } from '@/lib/types';

const STOPS_BY_ID = Object.fromEntries(STOPS.map((s) => [s.id, s]));

function formatPacificClock(date: Date): string {
  return `${new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date)} PT`;
}

export default function HomePage() {
  const [mode, setMode] = useState<AppMode>('sim');
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [liveSelectedTrainId, setLiveSelectedTrainId] = useState<string | null>(null);
  const [clockText, setClockText] = useState<string>('--:--:-- PT');

  // Track last train ID we auto-switched fleet series for, so manual toggles stay respected
  const lastAutoSeriesTrainIdRef = useRef<string | null>(null);

  const sim = useSimulatedTrain(mode === 'sim');
  const live = useLiveTrain({
    enabled: mode === 'live',
    lineId: sim.lineId,
    selectedTrainId: liveSelectedTrainId,
  });

  // Safe client-only Pacific Time clock (no SSR new Date())
  useEffect(() => {
    const update = () => setClockText(formatPacificClock(new Date()));
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Auto-select Series 1 / Series 2 once per newly selected live train (when inferable)
  const liveTrainId = live.activeSnapshot?.id ?? null;
  const suggestedSeries = live.suggestedSeries;
  const setTrainView = sim.setTrainView;
  useEffect(() => {
    if (mode !== 'live' || !liveTrainId || !suggestedSeries) return;
    if (lastAutoSeriesTrainIdRef.current === liveTrainId) return;
    lastAutoSeriesTrainIdRef.current = liveTrainId;

    const timer = window.setTimeout(() => {
      if (suggestedSeries === 'series1') {
        setTrainView({ series: 'series1', variant: 'esuite' });
      } else {
        setTrainView({ series: 'series2', variant: 'pims' });
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [mode, liveTrainId, suggestedSeries, setTrainView]);

  const activeSnapshot =
    mode === 'live' && live.activeSnapshot ? live.activeSnapshot : sim.snapshot;

  const activeRouteStops = useMemo(() => {
    const route = ROUTES[activeSnapshot.lineId];
    const ids = route.stopIds[activeSnapshot.direction];
    return ids.map((id) => STOPS_BY_ID[id]).filter(Boolean);
  }, [activeSnapshot.lineId, activeSnapshot.direction]);

  const handleLineChange = (nextLine: LineId) => {
    sim.setLineId(nextLine);
    setLiveSelectedTrainId(null);
  };

  const handleSeriesChange = (series: FleetSeries) => {
    const nextView: TrainView =
      series === 'series2'
        ? { series: 'series2', variant: 'pims' }
        : { series: 'series1', variant: 'esuite' };
    sim.setTrainView(nextView);
  };

  const { trainView, showPlatform, bloom } = sim;
  const lineAccent = sim.lineId === '1' ? '#28813f' : '#007cad';

  const platformAlertOverride =
    mode === 'sim' && sim.alertEnabled ? sim.alertSeverity : null;

  return (
    <div className="flex h-dvh w-dvw flex-col overflow-hidden bg-[#070a0f] text-slate-100">
      {/* 48px Top Toolbar */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-slate-800/90 bg-[#0b1018] px-3">
        {/* Left: Branding + Line + Train */}
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white shadow"
            style={{ backgroundColor: lineAccent }}
          >
            {sim.lineId}
          </span>
          <h1 className="hidden truncate text-xs font-semibold tracking-tight text-slate-100 xl:block">
            Sound Transit Link
          </h1>

          {/* 1 Line / 2 Line selector */}
          <div className="flex items-center rounded-md border border-slate-800 bg-[#070a0f] p-0.5">
            {(['1', '2'] as const).map((lid) => {
              const active = sim.lineId === lid;
              const bg = lid === '1' ? '#28813f' : '#007cad';
              return (
                <button
                  key={lid}
                  type="button"
                  onClick={() => handleLineChange(lid)}
                  className={`rounded px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                    active ? 'text-white shadow-sm' : 'text-slate-400 hover:text-slate-200'
                  }`}
                  style={active ? { backgroundColor: bg } : undefined}
                >
                  {lid} Line
                </button>
              );
            })}
          </div>

          {/* Train selector */}
          <select
            value={
              mode === 'sim'
                ? sim.selectedTrainId
                : liveSelectedTrainId ?? live.trains[0]?.id ?? ''
            }
            onChange={(e) => {
              if (mode === 'sim') {
                sim.setSelectedTrainId(e.target.value);
              } else {
                setLiveSelectedTrainId(e.target.value || null);
              }
            }}
            aria-label="Select train run"
            className="h-7 max-w-[205px] rounded-md border border-slate-800 bg-[#070a0f] px-2 text-[11px] text-slate-200 outline-none focus:border-slate-600"
          >
            {mode === 'sim' ? (
              sim.availableTrains.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))
            ) : live.trains.length > 0 ? (
              live.trains.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.vehicleId ? `Car ${t.vehicleId}` : t.id} · {t.direction} → {t.headsign}
                </option>
              ))
            ) : (
              <option value="">
                {live.loading ? 'Loading live trains…' : 'No live trains'}
              </option>
            )}
          </select>
        </div>

        {/* Center: Two-level Fleet/Variant Switcher + Platform Chip */}
        <div className="flex items-center gap-2">
          {/* Primary Fleet Toggle */}
          <div className="flex items-center rounded-md border border-slate-800 bg-[#070a0f] p-0.5">
            <button
              type="button"
              onClick={() => handleSeriesChange('series2')}
              className={`rounded px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                trainView.series === 'series2'
                  ? 'bg-sky-500/20 text-sky-200'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Series 2 (S700)
            </button>
            <button
              type="button"
              onClick={() => handleSeriesChange('series1')}
              className={`rounded px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                trainView.series === 'series1'
                  ? 'bg-indigo-500/25 text-indigo-200'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Series 1
            </button>
          </div>

          {/* Secondary Variant Toggle (scoped to active fleet) */}
          <div className="flex items-center rounded-md border border-slate-800 bg-[#070a0f] p-0.5">
            {trainView.series === 'series2' ? (
              <>
                <button
                  type="button"
                  onClick={() => sim.setTrainView({ series: 'series2', variant: 'pims' })}
                  className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
                    trainView.variant === 'pims'
                      ? 'bg-slate-700 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  PIMS
                </button>
                <button
                  type="button"
                  onClick={() => sim.setTrainView({ series: 'series2', variant: 'classic' })}
                  className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
                    trainView.variant === 'classic'
                      ? 'bg-slate-700 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Classic
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => sim.setTrainView({ series: 'series1', variant: 'original' })}
                  className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
                    trainView.variant === 'original'
                      ? 'bg-slate-700 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Original
                </button>
                <button
                  type="button"
                  onClick={() => sim.setTrainView({ series: 'series1', variant: 'esuite' })}
                  className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
                    trainView.variant === 'esuite'
                      ? 'bg-slate-700 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  E-Suite
                </button>
              </>
            )}
          </div>

          {/* Optional Platform PIMS toggle chip */}
          <button
            type="button"
            onClick={sim.togglePlatform}
            aria-pressed={showPlatform}
            className={`h-7 rounded-md border px-2.5 text-[11px] font-medium transition-colors ${
              showPlatform
                ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200'
                : 'border-slate-800 bg-[#070a0f] text-slate-400 hover:border-slate-600 hover:text-slate-200'
            }`}
          >
            Platform
          </button>
        </div>

        {/* Right: LIVE | SIM, Clock, Debug (Sim only) */}
        <div className="flex shrink-0 items-center gap-2">
          <div className="flex items-center rounded-md border border-slate-800 bg-[#070a0f] p-0.5">
            <button
              type="button"
              onClick={() => setMode('live')}
              className={`flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                mode === 'live'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  mode === 'live'
                    ? live.error
                      ? 'bg-rose-400'
                      : 'animate-pulse bg-emerald-400'
                    : 'bg-slate-600'
                }`}
              />
              Live
            </button>
            <button
              type="button"
              onClick={() => setMode('sim')}
              className={`rounded px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                mode === 'sim'
                  ? 'bg-amber-500/20 text-amber-200'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Sim
            </button>
          </div>

          <div className="rounded border border-slate-800 bg-[#070a0f] px-2 py-1 font-mono text-[11px] tabular-nums text-slate-300">
            {clockText}
          </div>

          {mode === 'sim' && (
            <button
              type="button"
              onClick={() => setDrawerOpen((o) => !o)}
              className={`flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors ${
                drawerOpen
                  ? 'border-sky-500/60 bg-sky-500/15 text-sky-200'
                  : 'border-slate-800 bg-[#070a0f] text-slate-300 hover:border-slate-600'
              }`}
              aria-pressed={drawerOpen}
            >
              <svg className="h-3.5 w-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
                <rect x="2" y="2.5" width="12" height="11" rx="1.5" />
                <path d="M9.5 2.5v11" />
              </svg>
              <span>Debug</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Body */}
      <div className="flex flex-1 min-h-0 min-w-0 overflow-hidden">
        <main className="relative flex flex-1 min-h-0 min-w-0 flex-col gap-3 overflow-hidden p-3">
          {/* Compact Live-mode error overlay banner */}
          {mode === 'live' && live.error && (
            <div className="pointer-events-auto absolute top-4 left-1/2 z-30 flex max-w-2xl -translate-x-1/2 items-center gap-3 rounded-lg border border-rose-500/40 bg-[#180d11]/95 px-3.5 py-2 text-xs text-rose-100 shadow-xl backdrop-blur">
              <span className="h-2 w-2 shrink-0 rounded-full bg-rose-400" />
              <div className="min-w-0">
                <p className="truncate font-semibold">
                  {live.isMissingApiKey
                    ? 'OBA_API_KEY missing on server'
                    : 'Live telemetry error'}
                </p>
                <p className="truncate text-[11px] text-rose-200/80">{live.error}</p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={live.refetch}
                  className="rounded border border-rose-400/40 bg-rose-500/20 px-2 py-1 text-[11px] font-medium hover:bg-rose-500/30"
                >
                  Retry
                </button>
                <button
                  type="button"
                  onClick={() => setMode('sim')}
                  className="rounded border border-slate-600 bg-slate-800 px-2 py-1 text-[11px] font-medium text-slate-100 hover:bg-slate-700"
                >
                  Switch to Sim
                </button>
              </div>
            </div>
          )}

          {/* Fleet-strict onboard display grid */}
          <div className="flex-1 min-h-0 min-w-0 overflow-hidden">
            {trainView.series === 'series2' && (
              <div className="grid h-full w-full min-h-0 min-w-0 grid-rows-[minmax(0,1.25fr)_minmax(0,0.72fr)_minmax(0,0.95fr)] gap-3">
                {/* Row 1: Hero stretched S700 Overhead LCD */}
                <div className="min-h-0 min-w-0">
                  <ScreenBezel
                    label={
                      trainView.variant === 'pims'
                        ? 'S700 Overhead LCD · PIMS'
                        : 'S700 Overhead LCD · Classic'
                    }
                    subtitle={
                      trainView.variant === 'pims' ? 'Jelly Beans · 3-stop' : '4-stop'
                    }
                    aspectRatio="36 / 9"
                  >
                    {trainView.variant === 'pims' ? (
                      <S2OverheadLcdPims
                        snapshot={activeSnapshot}
                        stops={activeRouteStops}
                        stationMeta={STATION_META}
                      />
                    ) : (
                      <S2OverheadLcdClassic
                        snapshot={activeSnapshot}
                        stops={activeRouteStops}
                        stationMeta={STATION_META}
                      />
                    )}
                  </ScreenBezel>
                </div>

                {/* Row 2: Center-section Side-Wall LED + Exterior Side LED */}
                <div className="grid min-h-0 min-w-0 grid-cols-12 gap-3">
                  <div className="col-span-6 min-h-0 min-w-0">
                    <ScreenBezel
                      label="Interior Side-Wall LED"
                      subtitle="Center Section"
                      aspectRatio="96 / 14"
                    >
                      <S2InteriorSideLed snapshot={activeSnapshot} bloom={bloom} />
                    </ScreenBezel>
                  </div>
                  <div className="col-span-6 min-h-0 min-w-0">
                    <ScreenBezel
                      label="Side Exterior LED"
                      subtitle="Window Pocket"
                      aspectRatio="128 / 16"
                    >
                      <S2SideLedSign snapshot={activeSnapshot} bloom={bloom} />
                    </ScreenBezel>
                  </div>
                </div>

                {/* Row 3: Front Brow LED, Run #, Door Jamb LEDs */}
                <div className="grid min-h-0 min-w-0 grid-cols-12 gap-3">
                  <div className="col-span-7 min-h-0 min-w-0">
                    <ScreenBezel
                      label="Front Exterior LED"
                      subtitle={
                        activeSnapshot.isLeadingCab === false
                          ? 'Trailing · Red Markers'
                          : 'Leading · Amber Markers'
                      }
                      aspectRatio="144 / 24"
                    >
                      <S2FrontLedSign snapshot={activeSnapshot} bloom={bloom} />
                    </ScreenBezel>
                  </div>
                  <div className="col-span-2 min-h-0 min-w-0">
                    <ScreenBezel
                      label="Run #"
                      subtitle="3-digit"
                      aspectRatio="24 / 12"
                    >
                      <S2RunNumberLed snapshot={activeSnapshot} bloom={bloom} />
                    </ScreenBezel>
                  </div>
                  <div className="col-span-3 min-h-0 min-w-0">
                    <ScreenBezel
                      label="Door Jamb LEDs"
                      subtitle="Blue / Green / Red"
                      aspectRatio="4 / 3"
                    >
                      <S2DoorIndicator
                        snapshot={activeSnapshot}
                        doorState={activeSnapshot.doorState}
                      />
                    </ScreenBezel>
                  </div>
                </div>
              </div>
            )}

            {trainView.series === 'series1' && trainView.variant === 'original' && (
              /* Series 1 Original: strictly NO overhead LCD and NO door LED bars */
              <div className="grid h-full w-full min-h-0 min-w-0 grid-rows-[minmax(0,1fr)_minmax(0,1fr)] gap-3">
                <div className="grid min-h-0 min-w-0 grid-cols-12 gap-3">
                  <div className="col-span-9 min-h-0 min-w-0">
                    <ScreenBezel
                      label="S1 Original Front LED"
                      subtitle="Amber Monochrome"
                      aspectRatio="128 / 16"
                    >
                      <S1OrigFrontLed snapshot={activeSnapshot} bloom={bloom} />
                    </ScreenBezel>
                  </div>
                  <div className="col-span-3 min-h-0 min-w-0">
                    <ScreenBezel
                      label="Run #"
                      subtitle="2-digit"
                      aspectRatio="18 / 12"
                    >
                      <S1OrigRunNumberLed snapshot={activeSnapshot} bloom={bloom} />
                    </ScreenBezel>
                  </div>
                </div>
                <div className="grid min-h-0 min-w-0 grid-cols-12 gap-3">
                  <div className="col-span-6 min-h-0 min-w-0">
                    <ScreenBezel
                      label="S1 Original Side LED"
                      subtitle="Exterior Window"
                      aspectRatio="128 / 16"
                    >
                      <S1OrigSideLed snapshot={activeSnapshot} bloom={bloom} />
                    </ScreenBezel>
                  </div>
                  <div className="col-span-6 min-h-0 min-w-0">
                    <ScreenBezel
                      label="S1 Original Interior LED"
                      subtitle="Above Window"
                      aspectRatio="112 / 14"
                    >
                      <S1OrigInteriorLed snapshot={activeSnapshot} bloom={bloom} />
                    </ScreenBezel>
                  </div>
                </div>
              </div>
            )}

            {trainView.series === 'series1' && trainView.variant === 'esuite' && (
              /* Series 1 E-Suite refurbished (Nov 2026) */
              <div className="grid h-full w-full min-h-0 min-w-0 grid-rows-[minmax(0,1.25fr)_minmax(0,0.72fr)_minmax(0,0.95fr)] gap-3">
                {/* Row 1: Hero E-Suite 4-stop Overhead LCD */}
                <div className="min-h-0 min-w-0">
                  <ScreenBezel
                    label="S1 E-Suite Overhead LCD"
                    subtitle="4-stop · Gray Panel"
                    aspectRatio="36 / 9"
                  >
                    <S1ESuiteOverheadLcd
                      snapshot={activeSnapshot}
                      stops={activeRouteStops}
                      stationMeta={STATION_META}
                    />
                  </ScreenBezel>
                </div>

                {/* Row 2: Mixed-case Interior Side-Wall LED + Exterior Side LED */}
                <div className="grid min-h-0 min-w-0 grid-cols-12 gap-3">
                  <div className="col-span-6 min-h-0 min-w-0">
                    <ScreenBezel
                      label="E-Suite Interior LED"
                      subtitle="Title-case"
                      aspectRatio="128 / 16"
                    >
                      <S1ESuiteInteriorLed snapshot={activeSnapshot} bloom={bloom} />
                    </ScreenBezel>
                  </div>
                  <div className="col-span-6 min-h-0 min-w-0">
                    <ScreenBezel
                      label="E-Suite Side LED"
                      subtitle="RGB Bullet"
                      aspectRatio="128 / 16"
                    >
                      <S1ESuiteSideLed snapshot={activeSnapshot} bloom={bloom} />
                    </ScreenBezel>
                  </div>
                </div>

                {/* Row 3: Front LED, Run #, 3-Bar Door LEDs */}
                <div className="grid min-h-0 min-w-0 grid-cols-12 gap-3">
                  <div className="col-span-7 min-h-0 min-w-0">
                    <ScreenBezel
                      label="E-Suite Front LED"
                      subtitle="Circular Bullet"
                      aspectRatio="144 / 20"
                    >
                      <S1ESuiteFrontLed snapshot={activeSnapshot} bloom={bloom} />
                    </ScreenBezel>
                  </div>
                  <div className="col-span-2 min-h-0 min-w-0">
                    <ScreenBezel
                      label="Run #"
                      subtitle="3-digit"
                      aspectRatio="24 / 12"
                    >
                      <S1ESuiteRunNumberLed snapshot={activeSnapshot} bloom={bloom} />
                    </ScreenBezel>
                  </div>
                  <div className="col-span-3 min-h-0 min-w-0">
                    <ScreenBezel
                      label="E-Suite Door LEDs"
                      subtitle="3-Bar Blue / Green / Red"
                      aspectRatio="4 / 3"
                    >
                      <S1ESuiteDoorIndicator
                        snapshot={activeSnapshot}
                        doorState={activeSnapshot.doorState}
                      />
                    </ScreenBezel>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Optional Station Platform PIMS board row */}
          {showPlatform && (
            <div className="h-[26%] max-h-[250px] shrink-0 min-h-0 min-w-0">
              <ScreenBezel
                label="Station Platform PIMS"
                subtitle="Overhead Arrival Board"
                aspectRatio="32 / 9"
              >
                <PlatformPimsBoard
                  snapshot={activeSnapshot}
                  lineFilter="all"
                  alertSeverityOverride={platformAlertOverride}
                />
              </ScreenBezel>
            </div>
          )}
        </main>

        {/* Right-hand Debug Drawer (Sim mode only) */}
        {mode === 'sim' && drawerOpen && (
          <DebugDrawer sim={sim} onClose={() => setDrawerOpen(false)} />
        )}
      </div>
    </div>
  );
}

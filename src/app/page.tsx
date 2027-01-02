'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DebugDrawer } from '@/components/DebugDrawer';
import { GtfsDataPanel } from '@/components/GtfsDataPanel';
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
  SIM_TRAINS,
  STATION_META,
  STOPS,
  useSimulatedTrain,
} from '@/hooks/useSimulatedTrain';
import type { AppMode, FleetSeries, LineId, TrainView } from '@/lib/types';

const STOPS_BY_ID = Object.fromEntries(STOPS.map((s) => [s.id, s]));
const TRACKED_TRAIN_STORAGE_KEY = 'sound-transit-tracked-train-v1';

interface SavedTrackingState {
  mode: AppMode;
  lineId: LineId;
  liveTrainId: string | null;
  simTrainId: string;
}

function readSavedTrackingState(): Partial<SavedTrackingState> | null {
  try {
    const raw = window.sessionStorage.getItem(TRACKED_TRAIN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;
    const result: Partial<SavedTrackingState> = {};
    if (parsed.mode === 'live' || parsed.mode === 'sim') {
      result.mode = parsed.mode;
    }
    if (parsed.lineId === '1' || parsed.lineId === '2') {
      result.lineId = parsed.lineId;
    }
    if (typeof parsed.liveTrainId === 'string' && parsed.liveTrainId.trim().length > 0) {
      result.liveTrainId = parsed.liveTrainId;
    } else if (parsed.liveTrainId === null) {
      result.liveTrainId = null;
    }
    if (typeof parsed.simTrainId === 'string' && parsed.simTrainId.trim().length > 0) {
      result.simTrainId = parsed.simTrainId;
    }
    return result;
  } catch {
    return null;
  }
}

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
  const [mode, setMode] = useState<AppMode>('live');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [liveSelectedTrainId, setLiveSelectedTrainId] = useState<string | null>(null);
  const [trackingReady, setTrackingReady] = useState(false);
  const [clockText, setClockText] = useState<string>('--:--:-- PT');

  // Track last train ID we auto-switched fleet series for, so manual toggles stay respected
  const lastAutoSeriesTrainIdRef = useRef<string | null>(null);
  const hasRestoredTrackingRef = useRef(false);

  const sim = useSimulatedTrain(mode === 'sim');
  const live = useLiveTrain({
    enabled: trackingReady && mode === 'live',
    lineId: sim.lineId,
    selectedTrainId: liveSelectedTrainId,
  });

  const setSimLineId = sim.setLineId;
  const setSimSelectedTrainId = sim.setSelectedTrainId;

  // Restore last tracked train (mode, line, live/sim train ID) on reload without SSR mismatch
  // or firing a wasted initial fetch for the default line before restore completes.
  useEffect(() => {
    if (hasRestoredTrackingRef.current) return;
    const timer = window.setTimeout(() => {
      hasRestoredTrackingRef.current = true;
      const saved = readSavedTrackingState();
      if (saved) {
        if (saved.mode) setMode(saved.mode);
        if (saved.lineId) setSimLineId(saved.lineId);
        if (saved.liveTrainId !== undefined) {
          setLiveSelectedTrainId(saved.liveTrainId);
        }
        if (saved.simTrainId) {
          const seed = SIM_TRAINS.find((t) => t.id === saved.simTrainId);
          if (seed && (!saved.lineId || seed.lineId === saved.lineId)) {
            setSimSelectedTrainId(seed.id);
          }
        }
      }
      setTrackingReady(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [setSimLineId, setSimSelectedTrainId]);

  // Persist tracked train whenever selection, line, or mode changes (after initial restore)
  useEffect(() => {
    if (!trackingReady) return;
    try {
      const payload: SavedTrackingState = {
        mode,
        lineId: sim.lineId,
        liveTrainId: liveSelectedTrainId,
        simTrainId: sim.selectedTrainId,
      };
      window.sessionStorage.setItem(TRACKED_TRAIN_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage errors (private browsing / quota)
    }
  }, [trackingReady, mode, sim.lineId, liveSelectedTrainId, sim.selectedTrainId]);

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
  const lineGlowRgba =
    sim.lineId === '1' ? 'rgba(40, 129, 63, 0.085)' : 'rgba(0, 124, 173, 0.095)';

  const hasActiveOverrides =
    mode === 'sim' &&
    (sim.paused ||
      sim.speedMultiplier !== 1 ||
      sim.phaseOverride !== 'auto' ||
      sim.doorStateOverride !== 'auto' ||
      sim.doorSideOverride !== 'auto' ||
      sim.delayOffsetMinutes > 0 ||
      sim.runNumberOverride.trim().length > 0 ||
      !sim.isLeadingCab ||
      sim.alertEnabled);

  const platformAlertOverride =
    mode === 'sim' && sim.alertEnabled ? sim.alertSeverity : null;

  const scrollToGtfs = () => {
    document.getElementById('gtfs-data')?.scrollIntoView({ behavior: 'smooth' });
  };

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const activeCurrentMeta = STATION_META[activeSnapshot.currentStopId];
  const activeCurrentStop = STOPS_BY_ID[activeSnapshot.currentStopId];

  return (
    <div className="min-h-dvh w-full bg-[#080b10] text-slate-100">
      {/* Above-the-fold full-bleed display studio stage (stacks & scrolls below lg) */}
      <div className="flex h-dvh w-full flex-col overflow-hidden max-lg:h-auto max-lg:min-h-dvh max-lg:overflow-visible">
      {/* Responsive Toolbar (multi-row on mobile/tablet, single 48px bar on lg+) */}
      <header className="relative z-20 flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1.5 border-b border-white/[0.08] bg-[#0b0f16]/95 px-2.5 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 shadow-[0_1px_0_rgba(255,255,255,0.03),0_8px_24px_-6px_rgba(0,0,0,0.55)] backdrop-blur-md lg:h-12 lg:flex-nowrap lg:justify-between lg:gap-2 lg:px-3 lg:py-0">
        {/* Branding + Line selector */}
        <div className="order-1 flex shrink-0 items-center gap-1.5 sm:gap-2">
          <div className="flex shrink-0 items-center gap-2">
            <span
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-bold leading-none text-white shadow-[0_0_0_1px_rgba(255,255,255,0.18),0_2px_8px_rgba(0,0,0,0.45)] transition-colors"
              style={{ backgroundColor: lineAccent }}
            >
              {sim.lineId}
            </span>
            <div className="hidden flex-col leading-none xl:flex">
              <span className="text-[11px] font-semibold tracking-tight text-slate-100">
                Sound Transit Link
              </span>
              <span className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.12em] text-slate-500">
                Display Studio
              </span>
            </div>
          </div>

          <span className="mx-0.5 hidden h-5 w-px shrink-0 bg-white/[0.08] xl:block" aria-hidden="true" />

          {/* 1 Line / 2 Line selector */}
          <div
            className="flex shrink-0 items-center rounded-md border border-white/[0.08] bg-[#06090e] p-0.5 shadow-inner"
            role="group"
            aria-label="Select Link line"
          >
            {(['1', '2'] as const).map((lid) => {
              const active = sim.lineId === lid;
              const bg = lid === '1' ? '#28813f' : '#007cad';
              return (
                <button
                  key={lid}
                  type="button"
                  onClick={() => handleLineChange(lid)}
                  aria-pressed={active}
                  className={`rounded-[5px] px-2 py-0.5 text-[11px] font-semibold tracking-tight transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70 ${
                    active
                      ? 'text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_1px_4px_rgba(0,0,0,0.4)]'
                      : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
                  }`}
                  style={active ? { backgroundColor: bg } : undefined}
                >
                  {lid} Line
                </button>
              );
            })}
          </div>
        </div>

        {/* Train selector (full-width row on mobile/tablet, inline on lg+) */}
        <div className="order-3 flex w-full min-w-0 items-center lg:order-2 lg:mr-auto lg:w-auto lg:max-w-[230px] lg:flex-1 xl:max-w-[290px]">
          <select
            value={
              mode === 'sim'
                ? sim.selectedTrainId
                : live.activeSnapshot?.id ?? live.trains[0]?.id ?? ''
            }
            onChange={(e) => {
              if (mode === 'sim') {
                sim.setSelectedTrainId(e.target.value);
              } else {
                setLiveSelectedTrainId(e.target.value || null);
              }
            }}
            aria-label="Select train run"
            className="st-select h-8 w-full min-w-0 rounded-md border border-white/[0.08] bg-[#06090e] pl-2.5 text-[12px] font-medium text-slate-200 shadow-inner transition-colors hover:border-white/[0.16] focus:border-sky-500/60 focus:outline-none focus:ring-2 focus:ring-sky-500/25 lg:h-7 lg:text-[11px]"
          >
            {mode === 'sim' ? (
              sim.availableTrains.map((t) => (
                <option key={t.id} value={t.id} className="bg-[#0b0f16] text-slate-100">
                  {t.label}
                </option>
              ))
            ) : live.trains.length > 0 ? (
              live.trains.map((t) => {
                const lastStop =
                  STATION_META[t.currentStopId]?.shortDisplayName ??
                  STOPS_BY_ID[t.currentStopId]?.name ??
                  t.currentStopId;
                return (
                  <option key={t.id} value={t.id} className="bg-[#0b0f16] text-slate-100">
                    {t.vehicleId ? `Car ${t.vehicleId}` : t.id} · {t.direction} · {lastStop} → {t.headsign}
                  </option>
                );
              })
            ) : (
              <option value="" className="bg-[#0b0f16] text-slate-400">
                {live.loading ? 'Loading live trains…' : 'No live trains'}
              </option>
            )}
          </select>
        </div>

        {/* Center: Two-level Fleet/Variant Switcher + Platform Chip */}
        <div className="no-scrollbar order-4 flex w-full shrink-0 items-center gap-1.5 overflow-x-auto lg:order-3 lg:w-auto lg:overflow-visible">
          {/* Primary Fleet Toggle */}
          <div
            className="flex shrink-0 items-center rounded-md border border-white/[0.08] bg-[#06090e] p-0.5 shadow-inner"
            role="group"
            aria-label="Select fleet series"
          >
            <button
              type="button"
              onClick={() => handleSeriesChange('series2')}
              aria-pressed={trainView.series === 'series2'}
              className={`whitespace-nowrap rounded-[5px] px-2 py-0.5 text-[11px] font-semibold tracking-tight transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70 lg:px-2.5 ${
                trainView.series === 'series2'
                  ? 'bg-sky-500/20 text-sky-100 shadow-[inset_0_0_0_1px_rgba(56,189,248,0.35)]'
                  : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
              }`}
            >
              Series 2 (S700)
            </button>
            <button
              type="button"
              onClick={() => handleSeriesChange('series1')}
              aria-pressed={trainView.series === 'series1'}
              className={`whitespace-nowrap rounded-[5px] px-2 py-0.5 text-[11px] font-semibold tracking-tight transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/70 lg:px-2.5 ${
                trainView.series === 'series1'
                  ? 'bg-indigo-500/25 text-indigo-100 shadow-[inset_0_0_0_1px_rgba(129,140,248,0.35)]'
                  : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
              }`}
            >
              Series 1
            </button>
          </div>

          {/* Secondary Variant Toggle (scoped to active fleet) */}
          <div
            className="flex shrink-0 items-center rounded-md border border-white/[0.08] bg-[#06090e] p-0.5 shadow-inner"
            role="group"
            aria-label="Select hardware variant"
          >
            {trainView.series === 'series2' ? (
              <>
                <button
                  type="button"
                  onClick={() => sim.setTrainView({ series: 'series2', variant: 'pims' })}
                  aria-pressed={trainView.variant === 'pims'}
                  className={`whitespace-nowrap rounded-[5px] px-2 py-0.5 text-[11px] font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70 ${
                    trainView.variant === 'pims'
                      ? 'bg-white/[0.12] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                      : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
                  }`}
                >
                  PIMS
                </button>
                <button
                  type="button"
                  onClick={() => sim.setTrainView({ series: 'series2', variant: 'classic' })}
                  aria-pressed={trainView.variant === 'classic'}
                  className={`whitespace-nowrap rounded-[5px] px-2 py-0.5 text-[11px] font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70 ${
                    trainView.variant === 'classic'
                      ? 'bg-white/[0.12] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                      : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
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
                  aria-pressed={trainView.variant === 'original'}
                  className={`whitespace-nowrap rounded-[5px] px-2 py-0.5 text-[11px] font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/70 ${
                    trainView.variant === 'original'
                      ? 'bg-white/[0.12] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                      : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
                  }`}
                >
                  Original
                </button>
                <button
                  type="button"
                  onClick={() => sim.setTrainView({ series: 'series1', variant: 'esuite' })}
                  aria-pressed={trainView.variant === 'esuite'}
                  className={`whitespace-nowrap rounded-[5px] px-2 py-0.5 text-[11px] font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/70 ${
                    trainView.variant === 'esuite'
                      ? 'bg-white/[0.12] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                      : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
                  }`}
                >
                  Refurbish
                </button>
              </>
            )}
          </div>

          {/* Optional Platform PIMS toggle chip */}
          <button
            type="button"
            onClick={() => {
              const willShow = !showPlatform;
              sim.togglePlatform();
              if (willShow) {
                window.requestAnimationFrame(() => {
                  document
                    .getElementById('platform-pims')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                });
              }
            }}
            aria-pressed={showPlatform}
            className={`flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-2 text-[11px] font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70 lg:px-2.5 ${
              showPlatform
                ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200 shadow-[inset_0_1px_0_rgba(52,211,153,0.18)]'
                : 'border-white/[0.08] bg-[#06090e] text-slate-400 hover:border-white/[0.16] hover:text-slate-200'
            }`}
          >
            <svg
              className="h-3.5 w-3.5 opacity-80"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              aria-hidden="true"
            >
              <rect x="2" y="3" width="12" height="7" rx="1.2" />
              <path d="M5 13h6M8 10v3" />
            </svg>
            <span>Platform</span>
          </button>
        </div>

        {/* Right: LIVE | SIM, Clock, Debug (Sim only) */}
        <div className="order-2 ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2 lg:order-4">
          <div
            className="flex items-center rounded-md border border-white/[0.08] bg-[#06090e] p-0.5 shadow-inner"
            role="group"
            aria-label="Data source mode"
          >
            <button
              type="button"
              onClick={() => setMode('live')}
              aria-pressed={mode === 'live'}
              className={`flex items-center gap-1.5 rounded-[5px] px-2 py-0.5 text-[11px] font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70 ${
                mode === 'live'
                  ? 'bg-emerald-500/20 text-emerald-200 shadow-[inset_0_0_0_1px_rgba(52,211,153,0.3)]'
                  : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  mode === 'live'
                    ? live.error
                      ? 'bg-rose-400 shadow-[0_0_6px_rgba(251,113,133,0.8)]'
                      : 'animate-pulse bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.8)]'
                    : 'bg-slate-600'
                }`}
              />
              Live
            </button>
            <button
              type="button"
              onClick={() => setMode('sim')}
              aria-pressed={mode === 'sim'}
              className={`rounded-[5px] px-2 py-0.5 text-[11px] font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/70 ${
                mode === 'sim'
                  ? 'bg-amber-500/20 text-amber-200 shadow-[inset_0_0_0_1px_rgba(251,191,36,0.3)]'
                  : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
              }`}
            >
              Sim
            </button>
          </div>

          <div
            className="hidden h-7 items-center rounded-md border border-white/[0.08] bg-[#06090e] px-2.5 font-mono text-[11px] font-medium tabular-nums text-slate-300 shadow-inner sm:flex"
            aria-label="Pacific Time clock"
          >
            {clockText}
          </div>

          {mode === 'sim' && (
            <button
              type="button"
              onClick={() => setDrawerOpen((o) => !o)}
              className={`relative flex h-7 items-center gap-1.5 rounded-md border px-2 text-[11px] font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70 sm:px-2.5 ${
                drawerOpen
                  ? 'border-sky-500/50 bg-sky-500/15 text-sky-200 shadow-[inset_0_1px_0_rgba(56,189,248,0.2)]'
                  : 'border-white/[0.08] bg-[#06090e] text-slate-300 hover:border-white/[0.18] hover:text-white'
              }`}
              aria-pressed={drawerOpen}
              aria-label="Debug simulation menu"
              title={drawerOpen ? 'Hide simulation debug menu' : 'Open simulation debug menu'}
            >
              <svg
                className="h-3.5 w-3.5"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                aria-hidden="true"
              >
                <rect x="2" y="2.5" width="12" height="11" rx="1.5" />
                <path d="M9.5 2.5v11" />
              </svg>
              <span className="hidden min-[370px]:inline">Debug</span>
              {hasActiveOverrides && (
                <span
                  className="h-1.5 w-1.5 rounded-full bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.9)]"
                  title="Active simulation overrides"
                  aria-label="Overrides active"
                />
              )}
            </button>
          )}
        </div>
      </header>

      {/* Main Body (relative so DebugDrawer overlays without resizing displays) */}
      <div className="relative flex flex-1 min-h-0 min-w-0 overflow-hidden max-lg:overflow-visible">
        <main
          className="studio-canvas relative flex flex-1 min-h-0 min-w-0 flex-col gap-3 overflow-hidden p-2.5 sm:p-3.5 max-lg:flex-none max-lg:w-full max-lg:overflow-visible"
          style={{
            boxShadow: `inset 0 80px 120px -90px ${lineGlowRgba}`,
          }}
        >
          {/* Compact Live-mode error overlay banner */}
          {mode === 'live' && live.error && (
            <div className="pointer-events-auto absolute top-3 inset-x-3 z-30 flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-rose-500/40 bg-[#180d11]/95 px-3 py-2 text-xs text-rose-100 shadow-xl backdrop-blur sm:inset-x-auto sm:top-4 sm:left-1/2 sm:max-w-2xl sm:-translate-x-1/2 sm:flex-nowrap sm:gap-3 sm:px-3.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="h-2 w-2 shrink-0 rounded-full bg-rose-400" />
                <div className="min-w-0">
                  <p className="truncate font-semibold">Live telemetry error</p>
                  <p className="truncate text-[11px] text-rose-200/80">{live.error}</p>
                </div>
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
          <div className="flex-1 min-h-0 min-w-0 overflow-hidden max-lg:overflow-visible">
            {trainView.series === 'series2' && (
              <div
                key={`s2-${trainView.variant}`}
                className="animate-panel-in flex flex-col gap-2.5 sm:gap-3 lg:grid lg:h-full lg:w-full lg:min-h-0 lg:min-w-0 lg:grid-rows-[minmax(0,1.25fr)_minmax(0,0.72fr)_minmax(0,0.95fr)]"
              >
                {/* Row 1: Hero stretched S700 Overhead LCD */}
                <div className="h-[138px] min-h-0 min-w-0 sm:h-[188px] md:h-[214px] lg:h-auto">
                  <ScreenBezel
                    label={
                      trainView.variant === 'pims'
                        ? 'S700 Overhead LCD · PIMS'
                        : 'S700 Overhead LCD · Classic'
                    }
                    subtitle={
                      trainView.variant === 'pims' ? 'Jelly Beans · 3-stop' : '4-stop'
                    }
                    aspectRatio="16 / 3"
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
                <div className="grid min-h-0 min-w-0 grid-cols-1 gap-2.5 sm:gap-3 md:grid-cols-12">
                  <div className="h-[104px] min-h-0 min-w-0 sm:h-[138px] md:col-span-6 md:h-[120px] lg:h-auto">
                    <ScreenBezel
                      label="Interior Side-Wall LED"
                      subtitle="112×16 · Center Section"
                      aspectRatio="112 / 16"
                    >
                      <S2InteriorSideLed snapshot={activeSnapshot} bloom={bloom} />
                    </ScreenBezel>
                  </div>
                  <div className="h-[112px] min-h-0 min-w-0 sm:h-[146px] md:col-span-6 md:h-[120px] lg:h-auto">
                    <ScreenBezel
                      label="Side Exterior LED"
                      subtitle="Window Pocket"
                      aspectRatio="96 / 14"
                    >
                      <S2SideLedSign snapshot={activeSnapshot} bloom={bloom} />
                    </ScreenBezel>
                  </div>
                </div>

                {/* Row 3: Front Brow LED, Run #, Door Jamb LEDs */}
                <div className="grid min-h-0 min-w-0 grid-cols-12 gap-2.5 sm:gap-3">
                  <div className="col-span-12 h-[112px] min-h-0 min-w-0 sm:h-[146px] md:col-span-7 md:h-[172px] lg:h-auto">
                    <ScreenBezel
                      label="Front Exterior LED"
                      subtitle={
                        activeSnapshot.isLeadingCab === false
                          ? 'Trailing · Red Markers'
                          : 'Leading · Amber Markers'
                      }
                      aspectRatio="73 / 10"
                    >
                      <S2FrontLedSign snapshot={activeSnapshot} bloom={bloom} />
                    </ScreenBezel>
                  </div>
                  <div className="col-span-6 h-[156px] min-h-0 min-w-0 sm:h-[192px] md:col-span-2 md:h-[172px] lg:h-auto">
                    <ScreenBezel
                      label="Run #"
                      subtitle="3-digit"
                      aspectRatio="21 / 11"
                    >
                      <S2RunNumberLed snapshot={activeSnapshot} bloom={bloom} />
                    </ScreenBezel>
                  </div>
                  <div className="col-span-6 h-[156px] min-h-0 min-w-0 sm:h-[192px] md:col-span-3 md:h-[172px] lg:h-auto">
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
              <div
                key="s1-original"
                className="animate-panel-in flex flex-col gap-2.5 sm:gap-3 lg:grid lg:h-full lg:w-full lg:min-h-0 lg:min-w-0 lg:grid-rows-[minmax(0,1fr)_minmax(0,1fr)]"
              >
                <div className="grid min-h-0 min-w-0 grid-cols-12 gap-2.5 sm:gap-3">
                  <div className="col-span-12 h-[112px] min-h-0 min-w-0 sm:h-[148px] md:col-span-9 md:h-[168px] lg:h-auto">
                    <ScreenBezel
                      label="S1 Original Front LED"
                      subtitle="Amber Monochrome"
                      aspectRatio="104 / 14"
                    >
                      <S1OrigFrontLed snapshot={activeSnapshot} bloom={bloom} />
                    </ScreenBezel>
                  </div>
                  <div className="col-span-12 h-[142px] min-h-0 min-w-0 sm:h-[172px] md:col-span-3 md:h-[168px] lg:h-auto">
                    <ScreenBezel
                      label="Run #"
                      subtitle="2-digit"
                      aspectRatio="16 / 11"
                    >
                      <S1OrigRunNumberLed snapshot={activeSnapshot} bloom={bloom} />
                    </ScreenBezel>
                  </div>
                </div>
                <div className="grid min-h-0 min-w-0 grid-cols-12 gap-2.5 sm:gap-3">
                  <div className="col-span-12 h-[112px] min-h-0 min-w-0 sm:h-[148px] md:col-span-6 md:h-[136px] lg:h-auto">
                    <ScreenBezel
                      label="S1 Original Side LED"
                      subtitle="Exterior Window"
                      aspectRatio="96 / 14"
                    >
                      <S1OrigSideLed snapshot={activeSnapshot} bloom={bloom} />
                    </ScreenBezel>
                  </div>
                  <div className="col-span-12 h-[106px] min-h-0 min-w-0 sm:h-[140px] md:col-span-6 md:h-[136px] lg:h-auto">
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
              /* Series 1 Refurbish (Nov 2026 E-Suite) */
              <div
                key="s1-esuite"
                className="animate-panel-in flex flex-col gap-2.5 sm:gap-3 lg:grid lg:h-full lg:w-full lg:min-h-0 lg:min-w-0 lg:grid-rows-[minmax(0,1.25fr)_minmax(0,0.72fr)_minmax(0,0.95fr)]"
              >
                {/* Row 1: Hero Refurbish 4-stop Overhead LCD */}
                <div className="h-[148px] min-h-0 min-w-0 sm:h-[204px] md:h-[240px] lg:h-auto">
                  <ScreenBezel
                    label="S1 Refurbish Overhead LCD"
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
                <div className="grid min-h-0 min-w-0 grid-cols-1 gap-2.5 sm:gap-3 md:grid-cols-12">
                  <div className="h-[108px] min-h-0 min-w-0 sm:h-[142px] md:col-span-6 md:h-[124px] lg:h-auto">
                    <ScreenBezel
                      label="Refurbish Interior LED"
                      subtitle="Title-case"
                      aspectRatio="112 / 16"
                    >
                      <S1ESuiteInteriorLed snapshot={activeSnapshot} bloom={bloom} />
                    </ScreenBezel>
                  </div>
                  <div className="h-[112px] min-h-0 min-w-0 sm:h-[146px] md:col-span-6 md:h-[124px] lg:h-auto">
                    <ScreenBezel
                      label="Refurbish Side LED"
                      subtitle="RGB Bullet"
                      aspectRatio="104 / 16"
                    >
                      <S1ESuiteSideLed snapshot={activeSnapshot} bloom={bloom} />
                    </ScreenBezel>
                  </div>
                </div>

                {/* Row 3: Front LED, Run #, 3-Bar Door LEDs */}
                <div className="grid min-h-0 min-w-0 grid-cols-12 gap-2.5 sm:gap-3">
                  <div className="col-span-12 h-[112px] min-h-0 min-w-0 sm:h-[146px] md:col-span-7 md:h-[172px] lg:h-auto">
                    <ScreenBezel
                      label="Refurbish Front LED"
                      subtitle="Circular Bullet"
                      aspectRatio="112 / 16"
                    >
                      <S1ESuiteFrontLed snapshot={activeSnapshot} bloom={bloom} />
                    </ScreenBezel>
                  </div>
                  <div className="col-span-6 h-[156px] min-h-0 min-w-0 sm:h-[192px] md:col-span-2 md:h-[172px] lg:h-auto">
                    <ScreenBezel
                      label="Run #"
                      subtitle="3-digit"
                      aspectRatio="23 / 11"
                    >
                      <S1ESuiteRunNumberLed snapshot={activeSnapshot} bloom={bloom} />
                    </ScreenBezel>
                  </div>
                  <div className="col-span-6 h-[156px] min-h-0 min-w-0 sm:h-[192px] md:col-span-3 md:h-[172px] lg:h-auto">
                    <ScreenBezel
                      label="Refurbish Door LEDs"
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
        </main>

        {/* Right-hand overlay Debug Drawer (Sim mode only; never resizes displays) */}
        {mode === 'sim' && drawerOpen && (
          <>
            <div
              className="fixed inset-0 z-20 bg-black/55 backdrop-blur-[2px] lg:hidden"
              onClick={() => setDrawerOpen(false)}
              aria-hidden="true"
            />
            <DebugDrawer sim={sim} onClose={() => setDrawerOpen(false)} />
          </>
        )}
      </div>

      {/* Slim bottom telemetry bar & scroll cue */}
      <button
        type="button"
        onClick={scrollToGtfs}
        className="group flex h-8 shrink-0 items-center justify-between border-t border-white/[0.07] bg-[#0a0e15] px-3 text-[11px] text-slate-400 transition-colors hover:bg-[#0f1520] hover:text-slate-200 lg:h-7 lg:px-3.5"
      >
        <span className="flex min-w-0 items-center gap-2 truncate font-mono text-[10px] tracking-wide">
          <span
            className="h-1.5 w-1.5 shrink-0 rounded-full"
            style={{ backgroundColor: mode === 'live' ? '#34d399' : '#fbbf24' }}
          />
          <span className="uppercase text-slate-300">{mode}</span>
          <span className="text-slate-600">·</span>
          <span>{activeSnapshot.lineId} Line {activeSnapshot.direction}</span>
          <span className="hidden text-slate-600 sm:inline">·</span>
          <span className="hidden truncate text-slate-300 sm:inline">
            {activeCurrentMeta?.shortDisplayName ?? activeCurrentStop?.name ?? activeSnapshot.currentStopId}
            {activeCurrentMeta?.stationCode ? ` (${activeCurrentMeta.stationCode})` : ''}
          </span>
          <span className="hidden text-slate-600 md:inline">·</span>
          <span className="hidden text-slate-500 md:inline">
            {activeSnapshot.phase}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-slate-400 transition-colors group-hover:text-sky-300">
          <span>GTFS Data</span>
          <svg
            className="h-3 w-3 transition-transform group-hover:translate-y-0.5"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            aria-hidden="true"
          >
            <path d="M4 6.5 8 10.5l4-4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </button>
      </div>

      {/* Optional Station Platform PIMS band (outside h-dvh so onboard displays never resize) */}
      {showPlatform && (
        <section
          id="platform-pims"
          aria-label="Station Platform PIMS"
          className="animate-panel-in border-t border-white/[0.08] bg-[#080b10] px-2.5 py-3.5 sm:px-3.5 sm:py-4"
        >
          <div className="mx-auto h-[156px] w-full max-w-[1440px] sm:h-[208px] lg:h-[260px]">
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
        </section>
      )}

      {/* Scroll-down GTFS Data & Telemetry Inspector */}
      <GtfsDataPanel
        snapshot={activeSnapshot}
        liveTrains={live.trains}
        mode={mode}
        lineId={sim.lineId}
        updatedAt={live.updatedAt}
        stale={live.stale}
        loading={live.loading}
        error={live.error}
        onSelectLiveTrain={(trainId) => setLiveSelectedTrainId(trainId)}
        onSwitchToLive={() => setMode('live')}
        onRefreshLive={live.refetch}
        onScrollTop={scrollToTop}
      />
    </div>
  );
}

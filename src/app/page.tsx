'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { DebugDrawer } from '@/components/DebugDrawer';
import { ScreenBezel } from '@/components/ScreenBezel';
import { FrontLedSign } from '@/components/screens/FrontLedSign';
import { InteriorLedStrip } from '@/components/screens/InteriorLedStrip';
import { OverheadInfoLcd } from '@/components/screens/OverheadInfoLcd';
import { OverheadStripLcd } from '@/components/screens/OverheadStripLcd';
import { SideLedSign } from '@/components/screens/SideLedSign';
import { useLiveTrain } from '@/hooks/useLiveTrain';
import {
  ROUTES,
  STATION_META,
  STOPS,
  useSimulatedTrain,
} from '@/hooks/useSimulatedTrain';
import type { AppMode, LineId } from '@/lib/types';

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

  const handleModeChange = (nextMode: AppMode) => {
    setMode(nextMode);
  };

  const lineAccent = sim.lineId === '1' ? '#28813f' : '#007cad';

  return (
    <div className="flex h-dvh w-dvw flex-col overflow-hidden bg-[#070a0f] text-slate-100">
      {/* 48px Top Toolbar */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-slate-800/90 bg-[#0b1018] px-4">
        {/* Left: Branding */}
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white shadow"
            style={{ backgroundColor: lineAccent }}
          >
            {sim.lineId}
          </span>
          <div className="flex min-w-0 items-baseline gap-2">
            <h1 className="truncate text-sm font-semibold tracking-tight text-slate-100">
              Sound Transit S700 PIMS
            </h1>
            <span className="hidden font-mono text-[10px] uppercase tracking-wider text-slate-500 xl:inline">
              Siemens Link LRV
            </span>
          </div>
        </div>

        {/* Center: Line, Train, Mode */}
        <div className="flex items-center gap-2">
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
                  className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-semibold transition-colors ${
                    active ? 'text-white shadow-sm' : 'text-slate-400 hover:text-slate-200'
                  }`}
                  style={active ? { backgroundColor: bg } : undefined}
                >
                  <span>{lid} Line</span>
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
            className="h-7 max-w-[230px] rounded-md border border-slate-800 bg-[#070a0f] px-2 text-xs text-slate-200 outline-none focus:border-slate-600"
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

          {/* Sim / Live toggle */}
          <div className="flex items-center rounded-md border border-slate-800 bg-[#070a0f] p-0.5">
            <button
              type="button"
              onClick={() => handleModeChange('sim')}
              className={`rounded px-2.5 py-1 text-xs font-semibold transition-colors ${
                mode === 'sim'
                  ? 'bg-amber-500/20 text-amber-200'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Sim
            </button>
            <button
              type="button"
              onClick={() => handleModeChange('live')}
              className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-semibold transition-colors ${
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
          </div>
        </div>

        {/* Right: Pacific Time clock & Drawer toggle (Sim only) */}
        <div className="flex shrink-0 items-center gap-2.5">
          <div className="rounded border border-slate-800 bg-[#070a0f] px-2.5 py-1 font-mono text-xs tabular-nums text-slate-300">
            {clockText}
          </div>
          {mode === 'sim' && (
            <button
              type="button"
              onClick={() => setDrawerOpen((o) => !o)}
              className={`flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors ${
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
              <span>Controls</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Body */}
      <div className="flex flex-1 min-h-0 min-w-0 overflow-hidden">
        {/* Display Stage */}
        <main className="relative flex-1 min-h-0 min-w-0 overflow-hidden p-3">
          {/* Compact Live-mode status/error banner overlay */}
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
                  onClick={() => handleModeChange('sim')}
                  className="rounded border border-slate-600 bg-slate-800 px-2 py-1 text-[11px] font-medium text-slate-100 hover:bg-slate-700"
                >
                  Switch to Sim
                </button>
              </div>
            </div>
          )}

          {/* 6-Screen Modular Zero-Scroll Grid */}
          <div className="grid h-full w-full min-h-0 min-w-0 grid-rows-[minmax(0,0.88fr)_minmax(0,1.22fr)_minmax(0,1.7fr)] gap-3">
            {/* Row 1: Exterior & Interior LED Signs */}
            <div className="grid min-h-0 min-w-0 grid-cols-12 gap-3">
              <div className="col-span-3 min-h-0 min-w-0">
                <ScreenBezel label="Front LED" subtitle="144×24" aspectRatio="144 / 24">
                  <FrontLedSign
                    snapshot={activeSnapshot}
                    colorMode={sim.ledColorMode}
                    bloom={sim.bloom}
                  />
                </ScreenBezel>
              </div>
              <div className="col-span-4 min-h-0 min-w-0">
                <ScreenBezel label="Side LED" subtitle="192×16" aspectRatio="192 / 16">
                  <SideLedSign
                    snapshot={activeSnapshot}
                    colorMode={sim.ledColorMode}
                    bloom={sim.bloom}
                  />
                </ScreenBezel>
              </div>
              <div className="col-span-5 min-h-0 min-w-0">
                <ScreenBezel label="Interior LED" subtitle="256×16" aspectRatio="256 / 16">
                  <InteriorLedStrip
                    snapshot={activeSnapshot}
                    colorMode={sim.ledColorMode}
                    bloom={sim.bloom}
                  />
                </ScreenBezel>
              </div>
            </div>

            {/* Row 2: Stretched Overhead Strip LCD */}
            <div className="min-h-0 min-w-0">
              <ScreenBezel label="Overhead Strip LCD" subtitle="36:9 Route Map" aspectRatio="36 / 9">
                <OverheadStripLcd
                  snapshot={activeSnapshot}
                  stops={activeRouteStops}
                  stationMeta={STATION_META}
                />
              </ScreenBezel>
            </div>

            {/* Row 3: Dual Overhead Info LCDs */}
            <div className="grid min-h-0 min-w-0 grid-cols-2 gap-3">
              <div className="min-h-0 min-w-0">
                <ScreenBezel label="Overhead Info Left" subtitle="16:9 Next Stop" aspectRatio="16 / 9">
                  <OverheadInfoLcd
                    snapshot={activeSnapshot}
                    stops={activeRouteStops}
                    stationMeta={STATION_META}
                    variant="left"
                  />
                </ScreenBezel>
              </div>
              <div className="min-h-0 min-w-0">
                <ScreenBezel label="Overhead Info Right" subtitle="16:9 Service Info" aspectRatio="16 / 9">
                  <OverheadInfoLcd
                    snapshot={activeSnapshot}
                    stops={activeRouteStops}
                    stationMeta={STATION_META}
                    variant="right"
                    lockedSlide={mode === 'sim' ? sim.lockedSlide : null}
                  />
                </ScreenBezel>
              </div>
            </div>
          </div>
        </main>

        {/* Right-hand Debug Drawer (Sim mode only) */}
        {mode === 'sim' && drawerOpen && (
          <DebugDrawer sim={sim} onClose={() => setDrawerOpen(false)} />
        )}
      </div>
    </div>
  );
}

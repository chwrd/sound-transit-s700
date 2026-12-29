'use client';

import React from 'react';
import {
  inferSeriesFromVehicleId,
  type AppMode,
  type TrainSnapshot,
} from '@/lib/types';
import {
  GTFS_LOOKUP,
  LINE_COLORS,
  ROUTES,
  STATION_META,
  STOPS_BY_ID,
  formatPacificTime,
  phaseBadgeStyle,
} from './shared';

export interface TelemetryCardsProps {
  snapshot: TrainSnapshot;
  mode: AppMode;
  isClient: boolean;
}

export function TelemetryCards({
  snapshot,
  mode,
  isClient,
}: TelemetryCardsProps) {
  const activeRoute = ROUTES[snapshot.lineId];
  const lineAccent = LINE_COLORS[snapshot.lineId];
  const phaseStyle = phaseBadgeStyle(snapshot.phase);
  const fleetSeries = inferSeriesFromVehicleId(
    snapshot.vehicleId ?? snapshot.carNumber ?? null,
  );
  const currentStop = STOPS_BY_ID[snapshot.currentStopId];
  const nextStop = STOPS_BY_ID[snapshot.nextStopId];
  const currentMeta = STATION_META[snapshot.currentStopId];
  const nextMeta = STATION_META[snapshot.nextStopId];
  const routeDirectionEntries = GTFS_LOOKUP.routeDirectionMap[snapshot.lineId];
  const progressPct = Math.round(
    Math.max(0, Math.min(1, snapshot.progressToNextStop)) * 100,
  );
  const stopIdxPct =
    snapshot.totalStops > 1
      ? Math.round((snapshot.currentStopIndex / (snapshot.totalStops - 1)) * 100)
      : 0;

  return (
    <div className="grid grid-cols-1 gap-3 sm:gap-4 md:grid-cols-2 xl:grid-cols-4">
      {/* Card 1: Vehicle Identity */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0c1118] p-4 shadow-[0_12px_32px_-20px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.04)]">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
            Vehicle &amp; Consist
          </span>
          <span className="rounded border border-white/[0.08] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[9px] font-medium text-slate-300">
            {fleetSeries === 'series1'
              ? 'Series 1 · 100–199'
              : fleetSeries === 'series2'
                ? 'Series 2 · 200–399'
                : 'Fleet Uninferred'}
          </span>
        </div>

        <div className="mt-3 flex items-baseline gap-2.5">
          <span className="font-mono text-2xl font-semibold tracking-tight text-white tabular-nums">
            {snapshot.carNumber ?? snapshot.vehicleId ?? '—'}
          </span>
          {snapshot.runNumber && (
            <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[11px] font-medium text-amber-300 tabular-nums">
              Run {snapshot.runNumber}
            </span>
          )}
        </div>

        <dl className="mt-3.5 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-white/[0.06] pt-3 text-[11px]">
          <div>
            <dt className="text-slate-500">Snapshot ID</dt>
            <dd className="truncate font-mono text-slate-200" title={snapshot.id}>
              {snapshot.id}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Consist Cars</dt>
            <dd className="font-mono text-slate-200 tabular-nums">
              {snapshot.consistCars ?? '—'}
            </dd>
          </div>
          <div className="col-span-2">
            <dt className="text-slate-500">Trip ID</dt>
            <dd
              className="truncate font-mono text-[10.5px] text-slate-300"
              title={snapshot.tripId ?? '—'}
            >
              {snapshot.tripId ?? '—'}
            </dd>
          </div>
        </dl>
      </div>

      {/* Card 2: Route & Position */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0c1118] p-4 shadow-[0_12px_32px_-20px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.04)]">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
            Position &amp; Phase
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-semibold ${phaseStyle.classes}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${phaseStyle.dot}`} />
            {phaseStyle.label}
          </span>
        </div>

        <div className="mt-3 space-y-1.5">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-100">
            <span className="truncate">
              {currentMeta?.shortDisplayName ??
                currentStop?.name ??
                snapshot.currentStopId}
            </span>
            {currentMeta?.stationCode && (
              <span className="rounded bg-white/[0.07] px-1 py-0.2 font-mono text-[10px] text-slate-300 tabular-nums">
                {currentMeta.stationCode}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <span>→</span>
            <span className="truncate">
              {nextMeta?.shortDisplayName ?? nextStop?.name ?? snapshot.nextStopId}
            </span>
            <span className="font-mono text-[10px] text-slate-500">
              ({snapshot.nextStopId})
            </span>
          </div>
        </div>

        <div className="mt-3.5 space-y-1.5 border-t border-white/[0.06] pt-3">
          <div className="flex items-center justify-between text-[10.5px]">
            <span className="text-slate-500">
              Stop {snapshot.currentStopIndex + 1} of {snapshot.totalStops}
            </span>
            <span className="font-mono text-slate-300 tabular-nums">
              {progressPct}% leg · {stopIdxPct}% route
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${Math.max(4, stopIdxPct)}%`,
                backgroundColor: lineAccent,
              }}
            />
          </div>
        </div>
      </div>

      {/* Card 3: Kinematics & Doors */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0c1118] p-4 shadow-[0_12px_32px_-20px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.04)]">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
            Kinematics &amp; Doors
          </span>
          <span className="font-mono text-[10px] text-slate-500 tabular-nums">
            {formatPacificTime(snapshot.timestamp, isClient)}
          </span>
        </div>

        <div className="mt-3 flex items-baseline gap-2">
          <span className="font-mono text-2xl font-semibold tracking-tight text-white tabular-nums">
            {snapshot.speedMph !== undefined
              ? `${snapshot.speedSource === 'estimated' ? '~' : ''}${snapshot.speedMph}`
              : '—'}
          </span>
          <span className="text-xs text-slate-400">mph</span>
          {snapshot.speedSource === 'estimated' && (
            <span
              className="rounded border border-sky-500/35 bg-sky-500/12 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase text-sky-200"
              title="Calculated from consecutive live GPS samples"
            >
              GPS Est
            </span>
          )}
          {snapshot.speedMph === undefined && mode === 'live' && (
            <span className="font-mono text-[10px] text-slate-500">
              Measuring…
            </span>
          )}
          <span
            className={`ml-auto rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium ${
              snapshot.doorsOpen
                ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-200'
                : 'border-white/[0.08] bg-white/[0.04] text-slate-400'
            }`}
          >
            {snapshot.doorsOpen ? 'Doors Open' : 'Doors Closed'}
          </span>
        </div>

        <dl className="mt-3.5 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-white/[0.06] pt-3 text-[11px]">
          <div>
            <dt className="text-slate-500">Coordinates</dt>
            <dd className="font-mono text-[10.5px] text-slate-200 tabular-nums">
              {snapshot.lat !== undefined && snapshot.lon !== undefined
                ? `${snapshot.lat.toFixed(4)}, ${snapshot.lon.toFixed(4)}`
                : '—'}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Door Side *</dt>
            <dd className="font-mono uppercase text-slate-200">
              {snapshot.doorSide}
              {snapshot.doorState ? ` · ${snapshot.doorState}` : ''}
            </dd>
          </div>
          <div className="col-span-2 text-[10px] text-slate-500">
            * Speed is estimated from GPS deltas when omitted by Sound Transit; door
            side comes from <span className="font-mono">stationMeta.json</span>.
          </div>
        </dl>
      </div>

      {/* Card 4: Route Metadata */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0c1118] p-4 shadow-[0_12px_32px_-20px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.04)]">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
            Route &amp; Direction
          </span>
          <span
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white"
            style={{ backgroundColor: lineAccent }}
          >
            {activeRoute.shortName}
          </span>
        </div>

        <div className="mt-3">
          <p className="truncate text-sm font-semibold text-slate-100">
            {snapshot.direction} → {snapshot.headsign}
          </p>
          <p className="mt-0.5 truncate text-[11px] text-slate-400">
            {activeRoute.longName}
          </p>
        </div>

        <dl className="mt-3.5 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-white/[0.06] pt-3 text-[11px]">
          <div>
            <dt className="text-slate-500">Route ID</dt>
            <dd className="font-mono text-slate-200">{snapshot.routeId}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Direction Map</dt>
            <dd className="font-mono text-slate-200">
              0:{routeDirectionEntries['0']} · 1:{routeDirectionEntries['1']}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Terminus</dt>
            <dd className="font-mono text-slate-200">{snapshot.terminusStopId}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Airport Flag</dt>
            <dd className="font-mono text-slate-200">
              {snapshot.servesAirport ? 'SEA (yes)' : 'No'}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );
}

'use client';

import React, { useMemo } from 'react';
import type { AppMode, EtaEntry, LineId, TrainSnapshot } from '@/lib/types';
import { GtfsExplorerTabs } from './gtfs/GtfsExplorerTabs';
import { TelemetryCards } from './gtfs/TelemetryCards';
import { TripUpdatesAndAlerts } from './gtfs/TripUpdatesAndAlerts';
import {
  GTFS_LOOKUP,
  LineDot,
  ROUTES,
  STOPS,
  formatPacificTime,
  useIsClient,
} from './gtfs/shared';

export interface GtfsDataPanelProps {
  snapshot: TrainSnapshot;
  liveTrains: TrainSnapshot[];
  mode: AppMode;
  lineId: LineId;
  updatedAt: string | null;
  stale: boolean;
  loading: boolean;
  error: string | null;
  onSelectLiveTrain: (trainId: string) => void;
  onSwitchToLive: () => void;
  onRefreshLive: () => void;
  onScrollTop: () => void;
}

export function GtfsDataPanel({
  snapshot,
  liveTrains,
  mode,
  lineId,
  updatedAt,
  stale,
  loading,
  error,
  onSelectLiveTrain,
  onSwitchToLive,
  onRefreshLive,
  onScrollTop,
}: GtfsDataPanelProps) {
  const isClient = useIsClient();
  const isLiveFallback = mode === 'live' && snapshot.isSimulated;

  const upcomingStops: EtaEntry[] =
    snapshot.upcomingStops && snapshot.upcomingStops.length > 0
      ? snapshot.upcomingStops
      : snapshot.etas;

  const totalAliases = useMemo(
    () => Object.keys(GTFS_LOOKUP.childStopToParent).length,
    [],
  );
  const sharedCount = useMemo(
    () => STOPS.filter((s) => s.lineIds.length > 1).length,
    [],
  );

  return (
    <section
      id="gtfs-data"
      aria-label="GTFS data and live telemetry"
      className="relative w-full border-t border-white/[0.08] bg-[#070a0f]"
    >
      {/* Ambient top glow matching active line */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-56 opacity-70"
        style={{
          background: `radial-gradient(ellipse 65% 100% at 50% 0%, ${
            snapshot.lineId === '1'
              ? 'rgba(40, 129, 63, 0.14)'
              : 'rgba(0, 124, 173, 0.15)'
          }, transparent 75%)`,
        }}
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-[1440px] space-y-5 px-3 py-7 sm:space-y-6 sm:px-6 sm:py-10 lg:px-8 lg:py-12">
        {/* Section Header */}
        <div className="flex flex-col gap-4 border-b border-white/[0.07] pb-6 md:flex-row md:items-end md:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <LineDot lineId={snapshot.lineId} size="md" />
              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                Sound Transit · GTFS Inspector
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide ${
                  mode === 'live'
                    ? error
                      ? 'border-rose-500/40 bg-rose-500/15 text-rose-200'
                      : stale || isLiveFallback
                        ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                        : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                    : 'border-amber-500/35 bg-amber-500/12 text-amber-200'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    mode === 'live'
                      ? error
                        ? 'bg-rose-400'
                        : stale || isLiveFallback
                          ? 'bg-amber-400'
                          : 'animate-pulse bg-emerald-400'
                      : 'bg-amber-400'
                  }`}
                />
                {mode === 'live'
                  ? error
                    ? 'Feed Error'
                    : isLiveFallback
                      ? loading
                        ? 'Live · Loading'
                        : 'Live · No Live Train'
                      : stale
                        ? 'Live · Stale'
                        : 'Live · Keyless GTFS-RT'
                  : 'Sim · Seeded Snapshot'}
              </span>
            </div>

            <h2 className="text-2xl font-semibold tracking-tight text-slate-50 sm:text-[28px]">
              GTFS Data &amp; Telemetry
            </h2>
            <p className="max-w-2xl text-sm text-slate-400">
              Normalized schedule structure from{' '}
              <span className="font-mono text-[12px] text-slate-200">
                40_gtfs.zip
              </span>{' '}
              paired with real-time protobuf positions, trip updates, and service
              alerts.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {mode === 'live' ? (
              <button
                type="button"
                onClick={onRefreshLive}
                disabled={loading}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-white/[0.1] bg-[#0c1118] px-3 text-xs font-medium text-slate-200 transition-colors hover:border-white/[0.2] hover:bg-[#121923] disabled:opacity-50"
              >
                <svg
                  className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  aria-hidden="true"
                >
                  <path
                    d="M13.5 8a5.5 5.5 0 1 1-1.3-3.55"
                    strokeLinecap="round"
                  />
                  <path
                    d="M13.5 3v3h-3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                {loading ? 'Refreshing…' : 'Refresh Feed'}
              </button>
            ) : (
              <button
                type="button"
                onClick={onSwitchToLive}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-3 text-xs font-medium text-emerald-100 transition-colors hover:bg-emerald-500/25"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Switch to Live Feed
              </button>
            )}

            <button
              type="button"
              onClick={onScrollTop}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-white/[0.1] bg-[#0c1118] px-3 text-xs font-medium text-slate-300 transition-colors hover:border-white/[0.2] hover:text-white"
            >
              <svg
                className="h-3.5 w-3.5"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                aria-hidden="true"
              >
                <path
                  d="M8 12.5v-9M4.25 7.25 8 3.5l3.75 3.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              Back to Displays
            </button>
          </div>
        </div>

        {/* Feed Source Status Strip */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              name: '40_gtfs.zip',
              role: 'Static rail schedule & stops',
              badge: 'SYNCED',
              meta: `${STOPS.length} parent · ${totalAliases} aliases`,
              tone: 'border-sky-500/25 bg-sky-500/[0.06] text-sky-200',
            },
            {
              name: 'vehicle_positions.pb',
              role: 'GPS, speed, status & consist',
              badge:
                mode === 'live'
                  ? error
                    ? 'ERROR'
                    : isLiveFallback
                      ? loading
                        ? 'LOADING'
                        : 'NO LIVE'
                      : 'LIVE'
                  : 'SIM',
              meta:
                mode === 'live'
                  ? `${liveTrains.length} active on ${lineId} Line`
                  : `Snapshot ${formatPacificTime(snapshot.timestamp, isClient)}`,
              tone:
                mode === 'live' && !error && !isLiveFallback
                  ? 'border-emerald-500/25 bg-emerald-500/[0.06] text-emerald-200'
                  : mode === 'live' && error
                    ? 'border-rose-500/30 bg-rose-500/[0.08] text-rose-200'
                    : 'border-amber-500/25 bg-amber-500/[0.06] text-amber-200',
            },
            {
              name: 'trip_updates.pb',
              role: 'Per-stop ETAs & delay seconds',
              badge: upcomingStops.some((s) => s.isPredicted)
                ? 'PREDICTED'
                : 'SCHEDULED',
              meta: `${upcomingStops.length} upcoming stop${upcomingStops.length === 1 ? '' : 's'}`,
              tone: upcomingStops.some((s) => s.isPredicted)
                ? 'border-emerald-500/25 bg-emerald-500/[0.06] text-emerald-200'
                : 'border-slate-500/25 bg-slate-500/[0.07] text-slate-300',
            },
            {
              name: 'alerts_pb.json',
              role: 'Active service disruptions',
              badge: `${snapshot.alerts.length} ACTIVE`,
              meta:
                mode === 'live'
                  ? `Polled ${formatPacificTime(updatedAt, isClient)}`
                  : 'Debug / local alert state',
              tone:
                snapshot.alerts.length > 0
                  ? 'border-amber-500/30 bg-amber-500/[0.08] text-amber-200'
                  : 'border-white/[0.08] bg-white/[0.03] text-slate-300',
            },
          ].map((feed) => (
            <div
              key={feed.name}
              className="flex items-start justify-between gap-3 rounded-xl border border-white/[0.07] bg-[#0c1118]/90 px-3.5 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]"
            >
              <div className="min-w-0">
                <p className="truncate font-mono text-[12px] font-medium text-slate-100">
                  {feed.name}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">{feed.role}</p>
                <p className="mt-1.5 font-mono text-[10px] text-slate-500 tabular-nums">
                  {feed.meta}
                </p>
              </div>
              <span
                className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider ${feed.tone}`}
              >
                {feed.badge}
              </span>
            </div>
          ))}
        </div>

        {/* Row 1: Active Train Telemetry Cards */}
        <TelemetryCards snapshot={snapshot} mode={mode} isClient={isClient} />

        {/* Row 2: Trip Updates Timeline + Alerts & Transfers */}
        <TripUpdatesAndAlerts
          snapshot={snapshot}
          upcomingStops={upcomingStops}
          isClient={isClient}
        />

        {/* Row 3: Static GTFS Explorer Tabs */}
        <GtfsExplorerTabs
          snapshot={snapshot}
          liveTrains={liveTrains}
          mode={mode}
          lineId={lineId}
          loading={loading}
          error={error}
          totalAliases={totalAliases}
          sharedCount={sharedCount}
          onSelectLiveTrain={onSelectLiveTrain}
          onSwitchToLive={onSwitchToLive}
        />

        {/* Footer attribution */}
        <footer className="flex flex-col items-start justify-between gap-2 border-t border-white/[0.06] pt-5 text-[11px] text-slate-500 sm:flex-row sm:items-center">
          <p>
            Static GTFS &amp; GTFS-Realtime feeds provided by{' '}
            <span className="text-slate-300">Sound Transit</span> (public,
            keyless).
          </p>
          <p className="font-mono text-[10.5px] text-slate-500">
            1 Line: {ROUTES['1'].stopIds.NB.length} stops · 2 Line:{' '}
            {ROUTES['2'].stopIds.NB.length} stops · {sharedCount} shared spine ·{' '}
            {STOPS.length} unique
          </p>
        </footer>
      </div>
    </section>
  );
}

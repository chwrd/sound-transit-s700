'use client';

import React from 'react';
import type { EtaEntry, TrainSnapshot } from '@/lib/types';
import {
  LINE_COLORS,
  LineDot,
  STATION_META,
  alertSeverityStyle,
  formatDelay,
  formatPacificShort,
} from './shared';

export interface TripUpdatesAndAlertsProps {
  snapshot: TrainSnapshot;
  upcomingStops: EtaEntry[];
  isClient: boolean;
}

export function TripUpdatesAndAlerts({
  snapshot,
  upcomingStops,
  isClient,
}: TripUpdatesAndAlertsProps) {
  const lineAccent = LINE_COLORS[snapshot.lineId];

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Trip Updates / Upcoming Stops */}
      <div className="flex flex-col rounded-xl border border-white/[0.08] bg-[#0c1118] shadow-[0_12px_32px_-20px_rgba(0,0,0,0.85)] lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] px-3 py-2.5 sm:px-4 sm:py-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">
              Upcoming Stops &amp; Trip Updates
            </h3>
            <p className="text-[11px] text-slate-400">
              Ordered from <span className="font-mono">trip_updates.pb</span>{' '}
              (falls back to scheduled spacing when unmatched)
            </p>
          </div>
          <span className="rounded border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] text-slate-300 tabular-nums">
            {upcomingStops.length} stops
          </span>
        </div>

        <div
          className="drawer-scroll flex-1 min-h-0 max-h-[420px] overflow-y-auto overscroll-contain px-3 py-2.5 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-sky-500/40 sm:px-4 sm:py-3"
          tabIndex={0}
          role="region"
          aria-label="Upcoming stops list"
        >
          {upcomingStops.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              No upcoming stop updates available for this train.
            </p>
          ) : (
            <ol className="relative space-y-1">
              {/* Continuous vertical route rail */}
              <div
                className="pointer-events-none absolute top-3 bottom-3 left-[13px] w-[2px] rounded-full opacity-60"
                style={{ backgroundColor: lineAccent }}
                aria-hidden="true"
              />

              {upcomingStops.map((stop, idx) => {
                const meta = STATION_META[stop.stopId];
                const delay = formatDelay(stop.delaySeconds);
                const isFirst = idx === 0;
                const isLast = idx === upcomingStops.length - 1;
                return (
                  <li
                    key={`${stop.stopId}-${idx}`}
                    className={`relative flex items-center gap-2 rounded-lg px-2 py-2 transition-colors sm:gap-3 ${
                      isFirst
                        ? 'bg-white/[0.045] ring-1 ring-white/[0.07]'
                        : 'hover:bg-white/[0.025]'
                    }`}
                  >
                    {/* Station node */}
                    <span
                      className="relative z-10 flex h-3 w-3 shrink-0 items-center justify-center rounded-full border-2 bg-[#0c1118]"
                      style={{
                        borderColor: isFirst || isLast ? '#ffffff' : lineAccent,
                        backgroundColor: isFirst ? lineAccent : '#0c1118',
                      }}
                    />

                    {/* Code + Name */}
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      {meta?.stationCode && (
                        <span className="shrink-0 rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-300 tabular-nums">
                          {meta.stationCode}
                        </span>
                      )}
                      <div className="min-w-0">
                        <p
                          className={`truncate text-[13px] ${
                            isFirst
                              ? 'font-semibold text-white'
                              : 'font-medium text-slate-200'
                          }`}
                        >
                          {stop.shortDisplayName ?? stop.stopName}
                        </p>
                        <p className="font-mono text-[10px] text-slate-500">
                          {stop.stopId}
                          {stop.doorSide ? ` · Doors ${stop.doorSide}` : ''}
                        </p>
                      </div>
                    </div>

                    {/* Prediction pill */}
                    <span
                      className={`hidden shrink-0 rounded border px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase sm:inline-block ${
                        stop.isPredicted
                          ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-200'
                          : 'border-white/[0.08] bg-white/[0.03] text-slate-400'
                      }`}
                    >
                      {stop.isPredicted ? 'LIVE' : 'SCHED'}
                    </span>

                    {/* Delay */}
                    <span
                      className={`hidden w-16 shrink-0 text-right font-mono text-[11px] tabular-nums md:inline-block ${delay.className}`}
                    >
                      {delay.label}
                    </span>

                    {/* ETA */}
                    <div className="w-[58px] shrink-0 text-right sm:w-[74px]">
                      <p
                        className={`font-mono text-[13px] font-semibold tabular-nums ${
                          stop.etaMinutes === 0 ? 'text-emerald-300' : 'text-slate-100'
                        }`}
                      >
                        {stop.etaMinutes === 0 ? 'Due' : `${stop.etaMinutes} min`}
                      </p>
                      <p className="font-mono text-[10px] text-slate-500 tabular-nums">
                        {formatPacificShort(stop.arrivalTimeIso, isClient)}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </div>

      {/* Right column: Service Alerts + Station Transfers */}
      <div className="flex flex-col gap-4 lg:col-span-5">
        {/* Service Alerts */}
        <div className="flex flex-1 flex-col rounded-xl border border-white/[0.08] bg-[#0c1118] shadow-[0_12px_32px_-20px_rgba(0,0,0,0.85)]">
          <div className="flex items-center justify-between gap-2 border-b border-white/[0.07] px-4 py-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">
                Service Alerts
              </h3>
              <p className="text-[11px] text-slate-400">
                Filtered from <span className="font-mono">alerts_pb.json</span>
              </p>
            </div>
            <span
              className={`rounded border px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${
                snapshot.alerts.length > 0
                  ? 'border-amber-500/35 bg-amber-500/12 text-amber-200'
                  : 'border-white/[0.08] bg-white/[0.04] text-slate-400'
              }`}
            >
              {snapshot.alerts.length}
            </span>
          </div>

          <div className="drawer-scroll max-h-[250px] space-y-2.5 overflow-y-auto p-4">
            {snapshot.alerts.length === 0 ? (
              <div className="flex items-center gap-2.5 rounded-lg border border-emerald-500/20 bg-emerald-500/[0.05] px-3 py-3 text-xs text-emerald-200/90">
                <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400" />
                <span>No active alerts affecting this train or corridor.</span>
              </div>
            ) : (
              snapshot.alerts.map((alert) => {
                const style = alertSeverityStyle(alert.severity);
                return (
                  <article
                    key={alert.id}
                    className={`space-y-1.5 rounded-lg border p-3 ${style.border}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`rounded border px-1.5 py-0.5 font-mono text-[9px] font-semibold tracking-wider ${style.badge}`}
                      >
                        {style.label}
                      </span>
                      <div className="flex items-center gap-1">
                        {alert.affectedLines.map((lid) => (
                          <LineDot key={lid} lineId={lid} />
                        ))}
                      </div>
                    </div>
                    <p className="text-[12.5px] font-semibold leading-snug text-slate-100">
                      {alert.header}
                    </p>
                    {alert.description && alert.description !== alert.header && (
                      <p className="text-[11.5px] leading-relaxed text-slate-400">
                        {alert.description}
                      </p>
                    )}
                    {(alert.activeFrom || alert.activeUntil || alert.url) && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 font-mono text-[10px] text-slate-500">
                        <span>
                          {alert.activeFrom
                            ? `From ${formatPacificShort(alert.activeFrom, isClient)}`
                            : ''}
                          {alert.activeUntil
                            ? `${alert.activeFrom ? ' · ' : ''}Until ${formatPacificShort(alert.activeUntil, isClient)}`
                            : ''}
                        </span>
                        {alert.url && (
                          <a
                            href={alert.url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-sky-300 underline-offset-2 hover:underline"
                          >
                            Details ↗
                          </a>
                        )}
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </div>
        </div>

        {/* Local Transfer Metadata */}
        <div className="rounded-xl border border-white/[0.08] bg-[#0c1118] p-4 shadow-[0_12px_32px_-20px_rgba(0,0,0,0.85)]">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-100">
              Station Transfers
            </h3>
            <span className="font-mono text-[10px] text-slate-500">
              stationMeta.json
            </span>
          </div>
          {snapshot.transfers.length === 0 ? (
            <p className="mt-2.5 text-xs text-slate-500">
              No transfer connections listed for this station.
            </p>
          ) : (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {snapshot.transfers.map((tr) => (
                <span
                  key={tr.id}
                  className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.1] px-2 py-1 text-[11px] font-medium"
                  style={{
                    backgroundColor: `${tr.color}24`,
                    color: tr.textColor ?? '#f1f5f9',
                  }}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: tr.color }}
                  />
                  {tr.label}
                  <span className="font-mono text-[9.5px] uppercase text-slate-300/70">
                    {tr.mode}
                  </span>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

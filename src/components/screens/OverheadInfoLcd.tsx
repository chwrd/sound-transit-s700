'use client';

import { useEffect, useMemo, useState } from 'react';
import type {
  DoorSide,
  LcdSlide,
  LineId,
  OverheadInfoLcdProps,
  ServiceAlert,
  TransferBadge,
  TransferMode,
} from '@/lib/types';

const LINE_STYLE: Record<LineId, { color: string; shortName: string }> = {
  '1': { color: '#28813f', shortName: '1' },
  '2': { color: '#007cad', shortName: '2' },
};

const SLIDE_ORDER: LcdSlide[] = ['alerts', 'etas', 'transfers'];
const SLIDE_DURATION_MS = 6000;

const SLIDE_TITLES: Record<LcdSlide, string> = {
  alerts: 'Service Alerts',
  etas: 'Upcoming Stops',
  transfers: 'Connections',
};

const PACIFIC_TIME_FORMATTER = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles',
  hour: 'numeric',
  minute: '2-digit',
});

function formatPacificTime(isoTimestamp: string): string {
  const parsed = Date.parse(isoTimestamp);
  if (Number.isNaN(parsed)) return '--:--';
  return PACIFIC_TIME_FORMATTER.format(parsed);
}

function getModeSubtitle(mode: TransferMode): string {
  switch (mode) {
    case 'rail':
      return 'Regional Rail';
    case 'bus':
      return 'Bus / RapidRide';
    case 'ferry':
      return 'WSF Ferry';
    case 'streetcar':
      return 'Streetcar';
    case 'airport':
      return 'Airport Terminal';
    case 'park-and-ride':
      return 'Park & Ride';
    default:
      return 'Connection';
  }
}

function ModeIcon({ mode, className }: { mode: TransferMode; className?: string }) {
  switch (mode) {
    case 'rail':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.1">
          <rect x="6" y="3" width="12" height="14" rx="2" />
          <path d="M6 11h12M9 21l2-4m4 4-2-4" strokeLinecap="round" />
          <circle cx="9.5" cy="14" r="0.8" fill="currentColor" stroke="none" />
          <circle cx="14.5" cy="14" r="0.8" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'bus':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.1">
          <rect x="5" y="3" width="14" height="15" rx="2" />
          <path d="M5 12h14M8 21v-3m8 3v-3" strokeLinecap="round" />
          <circle cx="8.5" cy="15" r="0.8" fill="currentColor" stroke="none" />
          <circle cx="15.5" cy="15" r="0.8" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'ferry':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.1">
          <path d="M4 14l2-5h12l2 5-8 4-8-4z" strokeLinejoin="round" />
          <path d="M9 9V5h6v4M3 20c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0" strokeLinecap="round" />
        </svg>
      );
    case 'streetcar':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.1">
          <path d="M9 3h6m-3 0v2" strokeLinecap="round" />
          <rect x="6" y="5" width="12" height="13" rx="2" />
          <path d="M6 12h12M9 21l2-3m4 3-2-3" strokeLinecap="round" />
        </svg>
      );
    case 'airport':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="currentColor">
          <path d="M21 16v-2l-8-5V3.5A1.5 1.5 0 0 0 11.5 2 1.5 1.5 0 0 0 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z" />
        </svg>
      );
    case 'park-and-ride':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.2">
          <rect x="4" y="4" width="16" height="16" rx="3" />
          <path d="M10 16V8h3.2a2.4 2.4 0 0 1 0 4.8H10" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.2">
          <circle cx="12" cy="12" r="8" />
          <path d="M12 8v8m-4-4h8" strokeLinecap="round" />
        </svg>
      );
  }
}

function getDoorHeading(doorSide: DoorSide, doorsOpen: boolean): string {
  if (doorSide === 'none') return 'Stay Clear of Doors';
  const sideText =
    doorSide === 'left'
      ? 'LEFT'
      : doorSide === 'right'
      ? 'RIGHT'
      : 'BOTH SIDES';
  if (doorsOpen) return `Doors Open — ${sideText}`;
  return `Doors Open on ${sideText}`;
}

function getDoorBadgeShort(doorSide?: DoorSide): string | null {
  if (!doorSide || doorSide === 'none') return null;
  if (doorSide === 'left') return 'L';
  if (doorSide === 'right') return 'R';
  return 'L·R';
}

function sortAlerts(alerts: ServiceAlert[]): ServiceAlert[] {
  const rank = { severe: 0, warning: 1, info: 2 };
  return [...alerts].sort((a, b) => rank[a.severity] - rank[b.severity]);
}

function severityMeta(severity: ServiceAlert['severity']) {
  switch (severity) {
    case 'severe':
      return { label: 'SEVERE', bar: '#dc2626', bg: '#fef2f2', text: '#991b1b' };
    case 'warning':
      return { label: 'ADVISORY', bar: '#d97706', bg: '#fffbeb', text: '#92400e' };
    default:
      return { label: 'INFO', bar: '#0284c7', bg: '#f0f9ff', text: '#075985' };
  }
}

function HeaderBar({
  lineId,
  headsign,
  timestamp,
  isSimulated,
}: {
  lineId: LineId;
  headsign: string;
  timestamp: string;
  isSimulated: boolean;
}) {
  const line = LINE_STYLE[lineId] ?? LINE_STYLE['1'];
  const timeText = formatPacificTime(timestamp);

  return (
    <>
      <div
        className="flex shrink-0 items-center justify-between bg-[#18202c] text-white"
        style={{ height: '14%', paddingLeft: '3.2cqw', paddingRight: '3.2cqw' }}
      >
        <div className="flex min-w-0 items-center" style={{ gap: '1.8cqw' }}>
          <span
            className="flex shrink-0 items-center justify-center rounded-full font-extrabold text-white"
            style={{
              backgroundColor: line.color,
              width: '5.2cqw',
              height: '5.2cqw',
              fontSize: '3.1cqw',
              lineHeight: 1,
            }}
          >
            {line.shortName}
          </span>
          <span
            className="truncate font-bold tracking-tight text-white"
            style={{ fontSize: '2.9cqw', lineHeight: 1.05 }}
          >
            {headsign}
          </span>
        </div>

        <div className="flex shrink-0 items-center" style={{ gap: '1.6cqw' }}>
          {isSimulated && (
            <span
              className="rounded border border-slate-500/70 bg-slate-700/70 font-bold uppercase tracking-wider text-slate-200"
              style={{ fontSize: '1.35cqw', padding: '0.25cqw 0.7cqw' }}
            >
              Sim
            </span>
          )}
          <span
            className="font-semibold tabular-nums text-slate-200"
            style={{ fontSize: '2.2cqw' }}
          >
            {timeText}
          </span>
        </div>
      </div>
      <div
        className="w-full shrink-0"
        style={{ height: '1.3cqh', backgroundColor: line.color }}
      />
    </>
  );
}

function LeftVariant({
  snapshot,
  stops,
  stationMeta,
}: Omit<OverheadInfoLcdProps, 'variant' | 'lockedSlide' | 'className'>) {
  const line = LINE_STYLE[snapshot.lineId] ?? LINE_STYLE['1'];
  const targetStopId =
    snapshot.phase === 'STOPPED_AT' ? snapshot.currentStopId : snapshot.nextStopId;
  const meta = stationMeta[targetStopId];
  const stop = stops.find((s) => s.id === targetStopId);
  const targetName = meta?.shortDisplayName || stop?.name || snapshot.headsign;

  const etaEntry = snapshot.etas.find((e) => e.stopId === targetStopId);
  const etaMinutes =
    etaEntry?.etaMinutes ?? (snapshot.phase === 'STOPPED_AT' ? 0 : 1);
  const etaText =
    snapshot.phase === 'STOPPED_AT' && snapshot.doorsOpen
      ? 'OPEN'
      : etaMinutes <= 0
      ? 'DUE'
      : `${etaMinutes} min`;

  const phaseText =
    snapshot.phase === 'STOPPED_AT'
      ? 'NOW STOPPED AT'
      : snapshot.phase === 'INCOMING_AT'
      ? 'NOW APPROACHING'
      : 'NEXT STOP';

  const leftActive = snapshot.doorSide === 'left' || snapshot.doorSide === 'both';
  const rightActive = snapshot.doorSide === 'right' || snapshot.doorSide === 'both';
  const shouldAnimate =
    snapshot.doorsOpen ||
    snapshot.phase === 'INCOMING_AT' ||
    snapshot.phase === 'STOPPED_AT';

  const activeColor = snapshot.doorsOpen ? '#16a34a' : '#f59e0b';
  const transfers: TransferBadge[] =
    snapshot.transfers.length > 0 ? snapshot.transfers : meta?.transfers ?? [];

  return (
    <div
      className="flex min-h-0 flex-1 flex-col justify-between"
      style={{ padding: '2.6cqw 3.4cqw', gap: '1.8cqw' }}
    >
      <style>{`
        @keyframes st-door-pulse-left {
          0%, 100% { transform: translateX(0); opacity: 1; }
          50% { transform: translateX(-8px); opacity: 0.45; }
        }
        @keyframes st-door-pulse-right {
          0%, 100% { transform: translateX(0); opacity: 1; }
          50% { transform: translateX(8px); opacity: 0.45; }
        }
      `}</style>

      {/* Hero Next Stop Row */}
      <div className="flex items-start justify-between" style={{ gap: '2cqw' }}>
        <div className="min-w-0 flex-1">
          <div className="flex items-center" style={{ gap: '1.4cqw', marginBottom: '0.8cqw' }}>
            <span
              className="rounded font-extrabold uppercase tracking-wider text-white"
              style={{
                fontSize: '1.75cqw',
                padding: '0.35cqw 1.1cqw',
                backgroundColor:
                  snapshot.phase === 'INCOMING_AT'
                    ? '#d97706'
                    : snapshot.phase === 'STOPPED_AT'
                    ? line.color
                    : '#1f2937',
              }}
            >
              {phaseText}
            </span>
            {snapshot.consistCars && (
              <span
                className="font-semibold text-slate-500"
                style={{ fontSize: '1.65cqw' }}
              >
                {snapshot.consistCars}-Car Train
              </span>
            )}
          </div>
          <h2
            className="line-clamp-2 font-black tracking-tight text-[#0f172a]"
            style={{ fontSize: '6.2cqw', lineHeight: 1.03 }}
          >
            {targetName}
          </h2>
        </div>

        <div
          className="flex shrink-0 flex-col items-end justify-center rounded-[1.2cqw] bg-[#18202c] text-white"
          style={{ padding: '1.2cqw 2cqw', minWidth: '17cqw' }}
        >
          <span
            className="font-semibold uppercase tracking-wider text-slate-400"
            style={{ fontSize: '1.35cqw' }}
          >
            {snapshot.doorsOpen ? 'Doors' : 'ETA'}
          </span>
          <span
            className="font-black tabular-nums leading-none"
            style={{
              fontSize: '4.1cqw',
              color:
                snapshot.doorsOpen || etaMinutes <= 0
                  ? '#4ade80'
                  : snapshot.phase === 'INCOMING_AT'
                  ? '#fbbf24'
                  : '#ffffff',
            }}
          >
            {etaText}
          </span>
        </div>
      </div>

      {/* Door Opening Schematic Card */}
      <div
        className="flex flex-1 flex-col items-center justify-center rounded-[1.6cqw] border border-slate-300 bg-white shadow-sm"
        style={{ padding: '1.5cqw 2.4cqw', gap: '0.9cqw' }}
      >
        <div
          className="font-extrabold uppercase tracking-wide"
          style={{
            fontSize: '2.45cqw',
            color:
              snapshot.doorSide === 'none'
                ? '#475569'
                : snapshot.doorsOpen
                ? '#15803d'
                : '#111827',
          }}
        >
          {getDoorHeading(snapshot.doorSide, snapshot.doorsOpen)}
        </div>

        <svg viewBox="0 0 420 96" className="w-full max-w-[92%]" style={{ height: '19cqh' }}>
          {/* Left Platform Strip */}
          <rect
            x="6"
            y="14"
            width="28"
            height="68"
            rx="6"
            fill={leftActive ? activeColor : '#cbd5e1'}
            opacity={leftActive ? 0.2 : 0.45}
          />
          <rect
            x="30"
            y="14"
            width="5"
            height="68"
            rx="2"
            fill={leftActive ? activeColor : '#94a3b8'}
          />

          {/* Left Directional Arrows */}
          <g
            style={{
              animation:
                leftActive && shouldAnimate
                  ? 'st-door-pulse-left 1.1s ease-in-out infinite'
                  : undefined,
            }}
            opacity={leftActive ? 1 : 0.16}
          >
            <path
              d="M92 28 L66 48 L92 68"
              fill="none"
              stroke={leftActive ? activeColor : '#94a3b8'}
              strokeWidth="8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M116 28 L90 48 L116 68"
              fill="none"
              stroke={leftActive ? activeColor : '#94a3b8'}
              strokeWidth="8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>

          {/* Center Train Car Silhouette */}
          <rect x="136" y="16" width="148" height="64" rx="12" fill="#18202c" />
          <rect
            x="148"
            y="28"
            width="124"
            height="22"
            rx="5"
            fill="#334155"
          />
          {/* Left/Right door bars on car body */}
          <rect
            x="136"
            y="26"
            width="7"
            height="44"
            rx="2"
            fill={leftActive ? activeColor : '#475569'}
          />
          <rect
            x="277"
            y="26"
            width="7"
            height="44"
            rx="2"
            fill={rightActive ? activeColor : '#475569'}
          />
          <text
            x="210"
            y="69"
            textAnchor="middle"
            fill="#e2e8f0"
            fontSize="12"
            fontWeight="700"
            letterSpacing="1.2"
          >
            DIRECTION OF TRAVEL ▲
          </text>

          {/* Right Directional Arrows */}
          <g
            style={{
              animation:
                rightActive && shouldAnimate
                  ? 'st-door-pulse-right 1.1s ease-in-out infinite'
                  : undefined,
            }}
            opacity={rightActive ? 1 : 0.16}
          >
            <path
              d="M304 28 L330 48 L304 68"
              fill="none"
              stroke={rightActive ? activeColor : '#94a3b8'}
              strokeWidth="8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M328 28 L354 48 L328 68"
              fill="none"
              stroke={rightActive ? activeColor : '#94a3b8'}
              strokeWidth="8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>

          {/* Right Platform Strip */}
          <rect
            x="386"
            y="14"
            width="28"
            height="68"
            rx="6"
            fill={rightActive ? activeColor : '#cbd5e1'}
            opacity={rightActive ? 0.2 : 0.45}
          />
          <rect
            x="385"
            y="14"
            width="5"
            height="68"
            rx="2"
            fill={rightActive ? activeColor : '#94a3b8'}
          />
        </svg>
      </div>

      {/* Bottom Transfers Strip */}
      <div className="flex shrink-0 items-center" style={{ gap: '1.2cqw', minHeight: '11cqh' }}>
        <span
          className="shrink-0 font-bold uppercase tracking-wider text-slate-500"
          style={{ fontSize: '1.5cqw' }}
        >
          Transfers
        </span>
        {transfers.length === 0 ? (
          <span
            className="font-medium text-slate-400"
            style={{ fontSize: '1.65cqw' }}
          >
            No major rail/bus connections listed
          </span>
        ) : (
          <div className="flex min-w-0 flex-1 flex-wrap items-center" style={{ gap: '0.9cqw' }}>
            {transfers.slice(0, 6).map((t) => (
              <span
                key={t.id}
                className="inline-flex items-center rounded-full font-bold shadow-xs"
                style={{
                  backgroundColor: t.color,
                  color: t.textColor || '#ffffff',
                  padding: '0.55cqw 1.35cqw',
                  fontSize: '1.75cqw',
                  gap: '0.6cqw',
                }}
              >
                <ModeIcon mode={t.mode} className="h-[1.9cqw] w-[1.9cqw]" />
                <span>{t.label}</span>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function RightVariant({
  snapshot,
  stops,
  stationMeta,
  lockedSlide = null,
}: Omit<OverheadInfoLcdProps, 'variant' | 'className'>) {
  const [cycleIndex, setCycleIndex] = useState(0);
  const line = LINE_STYLE[snapshot.lineId] ?? LINE_STYLE['1'];

  useEffect(() => {
    if (lockedSlide) return;
    const timer = setInterval(() => {
      setCycleIndex((prev) => (prev + 1) % SLIDE_ORDER.length);
    }, SLIDE_DURATION_MS);
    return () => clearInterval(timer);
  }, [lockedSlide]);

  const activeSlide: LcdSlide = lockedSlide ?? SLIDE_ORDER[cycleIndex];
  const activeSlideIdx = SLIDE_ORDER.indexOf(activeSlide);

  const targetStopId =
    snapshot.phase === 'STOPPED_AT' ? snapshot.currentStopId : snapshot.nextStopId;
  const targetMeta = stationMeta[targetStopId];
  const targetStop = stops.find((s) => s.id === targetStopId);
  const targetName =
    targetMeta?.shortDisplayName || targetStop?.name || snapshot.headsign;

  const sortedAlerts = useMemo(
    () => sortAlerts(snapshot.alerts),
    [snapshot.alerts]
  );

  const transfers: TransferBadge[] =
    snapshot.transfers.length > 0
      ? snapshot.transfers
      : targetMeta?.transfers ?? [];

  return (
    <div className="flex min-h-0 flex-1 flex-col justify-between overflow-hidden">
      <style>{`
        @keyframes st-slide-in {
          from { opacity: 0; transform: translateY(1.2cqh); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>

      {/* Slide Content */}
      <div
        key={activeSlide}
        className="flex min-h-0 flex-1 flex-col overflow-hidden"
        style={{
          padding: '2.5cqw 3.4cqw 1.4cqw',
          animation: 'st-slide-in 320ms ease-out',
        }}
      >
        {activeSlide === 'alerts' && (
          <div className="flex min-h-0 flex-1 flex-col" style={{ gap: '1.4cqw' }}>
            <div className="flex items-center justify-between">
              <h2
                className="font-black tracking-tight text-[#0f172a]"
                style={{ fontSize: '3.4cqw' }}
              >
                Service Alerts
              </h2>
              <span
                className="font-semibold uppercase tracking-wide text-slate-500"
                style={{ fontSize: '1.55cqw' }}
              >
                {sortedAlerts.length === 0
                  ? 'All Clear'
                  : `${sortedAlerts.length} Active`}
              </span>
            </div>

            {sortedAlerts.length === 0 ? (
              <div
                className="flex flex-1 flex-col items-center justify-center rounded-[1.4cqw] border border-emerald-200 bg-emerald-50/80 text-center"
                style={{ padding: '3cqw', gap: '1.4cqw' }}
              >
                <div
                  className="flex items-center justify-center rounded-full bg-[#16a34a] text-white shadow-sm"
                  style={{ width: '9cqw', height: '9cqw' }}
                >
                  <svg viewBox="0 0 24 24" className="h-[58%] w-[58%]" fill="none" stroke="currentColor" strokeWidth="3">
                    <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
                <div
                  className="font-extrabold text-emerald-950"
                  style={{ fontSize: '3.8cqw' }}
                >
                  Normal Service
                </div>
                <div
                  className="font-medium text-emerald-900/80"
                  style={{ fontSize: '2.1cqw' }}
                >
                  {line.shortName} Line trains operating normally toward {snapshot.headsign}.
                </div>
              </div>
            ) : (
              <div className="flex min-h-0 flex-1 flex-col overflow-hidden" style={{ gap: '1.3cqw' }}>
                {sortedAlerts.slice(0, 3).map((alert) => {
                  const sev = severityMeta(alert.severity);
                  return (
                    <div
                      key={alert.id}
                      className="flex min-h-0 flex-col rounded-[1cqw] border border-slate-200 shadow-xs"
                      style={{
                        backgroundColor: sev.bg,
                        borderLeft: `0.9cqw solid ${sev.bar}`,
                        padding: '1.35cqw 1.8cqw',
                        gap: '0.5cqw',
                      }}
                    >
                      <div className="flex items-center justify-between" style={{ gap: '1cqw' }}>
                        <span
                          className="rounded font-extrabold uppercase tracking-wider text-white"
                          style={{
                            backgroundColor: sev.bar,
                            fontSize: '1.25cqw',
                            padding: '0.2cqw 0.7cqw',
                          }}
                        >
                          {sev.label}
                        </span>
                        <div className="flex items-center" style={{ gap: '0.5cqw' }}>
                          {alert.affectedLines.map((ln) => (
                            <span
                              key={ln}
                              className="flex items-center justify-center rounded-full font-extrabold text-white"
                              style={{
                                backgroundColor: LINE_STYLE[ln]?.color ?? '#334155',
                                width: '2.4cqw',
                                height: '2.4cqw',
                                fontSize: '1.35cqw',
                              }}
                            >
                              {ln}
                            </span>
                          ))}
                        </div>
                      </div>
                      <div
                        className="line-clamp-1 font-extrabold"
                        style={{ color: sev.text, fontSize: '2.3cqw', lineHeight: 1.15 }}
                      >
                        {alert.header}
                      </div>
                      <div
                        className="line-clamp-2 font-medium text-slate-700"
                        style={{ fontSize: '1.65cqw', lineHeight: 1.25 }}
                      >
                        {alert.description}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeSlide === 'etas' && (
          <div className="flex min-h-0 flex-1 flex-col" style={{ gap: '1.2cqw' }}>
            <div className="flex items-baseline justify-between">
              <h2
                className="font-black tracking-tight text-[#0f172a]"
                style={{ fontSize: '3.4cqw' }}
              >
                Upcoming Stops
              </h2>
              <span
                className="font-bold uppercase tracking-wide text-slate-500"
                style={{ fontSize: '1.5cqw' }}
              >
                Est. Arrival
              </span>
            </div>

            <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[1.2cqw] border border-slate-300 bg-white shadow-sm">
              {snapshot.etas.length === 0 ? (
                <div
                  className="flex flex-1 items-center justify-center font-medium text-slate-500"
                  style={{ fontSize: '2.2cqw' }}
                >
                  Arrival estimates updating...
                </div>
              ) : (
                snapshot.etas.slice(0, 5).map((eta, idx) => {
                  const name =
                    eta.shortDisplayName ||
                    stationMeta[eta.stopId]?.shortDisplayName ||
                    eta.stopName;
                  const doorBadge = getDoorBadgeShort(
                    eta.doorSide ?? stationMeta[eta.stopId]?.doorSide?.[snapshot.direction]
                  );
                  const isFirst = idx === 0;
                  return (
                    <div
                      key={eta.stopId}
                      className="flex flex-1 items-center justify-between border-b border-slate-200 last:border-b-0"
                      style={{
                        paddingLeft: '2cqw',
                        paddingRight: '2cqw',
                        backgroundColor: isFirst
                          ? '#f0f9ff'
                          : idx % 2 === 1
                          ? '#f8fafc'
                          : '#ffffff',
                      }}
                    >
                      <div className="flex min-w-0 items-center" style={{ gap: '1.4cqw' }}>
                        <span
                          className="shrink-0 rounded-full"
                          style={{
                            width: isFirst ? '1.9cqw' : '1.4cqw',
                            height: isFirst ? '1.9cqw' : '1.4cqw',
                            backgroundColor: isFirst ? line.color : '#ffffff',
                            border: `0.32cqw solid ${line.color}`,
                          }}
                        />
                        <span
                          className={`truncate ${isFirst ? 'font-extrabold text-[#0f172a]' : 'font-bold text-slate-700'}`}
                          style={{ fontSize: isFirst ? '2.7cqw' : '2.35cqw' }}
                        >
                          {name}
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center" style={{ gap: '1.6cqw' }}>
                        {doorBadge && (
                          <span
                            className="rounded border border-slate-300 bg-slate-100 font-bold text-slate-600"
                            style={{ fontSize: '1.35cqw', padding: '0.2cqw 0.7cqw' }}
                          >
                            {doorBadge}
                          </span>
                        )}
                        <span
                          className="min-w-[8.5cqw] text-right font-black tabular-nums"
                          style={{
                            fontSize: isFirst ? '2.75cqw' : '2.4cqw',
                            color: eta.etaMinutes <= 0 ? '#15803d' : '#0f172a',
                          }}
                        >
                          {eta.etaMinutes <= 0 ? 'DUE' : `${eta.etaMinutes} min`}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {activeSlide === 'transfers' && (
          <div className="flex min-h-0 flex-1 flex-col" style={{ gap: '1.4cqw' }}>
            <div className="flex items-baseline justify-between" style={{ gap: '1.5cqw' }}>
              <h2
                className="truncate font-black tracking-tight text-[#0f172a]"
                style={{ fontSize: '3.2cqw' }}
              >
                Connections at {targetName}
              </h2>
              <span
                className="shrink-0 font-bold uppercase tracking-wide text-slate-500"
                style={{ fontSize: '1.45cqw' }}
              >
                {transfers.length} {transfers.length === 1 ? 'Option' : 'Options'}
              </span>
            </div>

            {transfers.length === 0 ? (
              <div
                className="flex flex-1 flex-col items-center justify-center rounded-[1.4cqw] border border-slate-200 bg-white text-center"
                style={{ padding: '3cqw', gap: '1.2cqw' }}
              >
                <div
                  className="font-bold text-slate-700"
                  style={{ fontSize: '2.8cqw' }}
                >
                  Local Neighborhood Station
                </div>
                <div
                  className="font-medium text-slate-500"
                  style={{ fontSize: '1.95cqw' }}
                >
                  No regional rail, ferry, or RapidRide transfers listed for {targetName}.
                </div>
              </div>
            ) : (
              <div
                className="grid flex-1 auto-rows-fr grid-cols-2"
                style={{ gap: '1.4cqw' }}
              >
                {transfers.slice(0, 6).map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center rounded-[1.1cqw] border border-slate-200 bg-white shadow-xs"
                    style={{
                      padding: '1.2cqw 1.6cqw',
                      gap: '1.4cqw',
                      borderLeft: `0.75cqw solid ${t.color}`,
                    }}
                  >
                    <div
                      className="flex shrink-0 items-center justify-center rounded-[0.8cqw]"
                      style={{
                        backgroundColor: t.color,
                        color: t.textColor || '#ffffff',
                        width: '5.8cqw',
                        height: '5.8cqw',
                      }}
                    >
                      <ModeIcon mode={t.mode} className="h-[62%] w-[62%]" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div
                        className="truncate font-extrabold text-[#0f172a]"
                        style={{ fontSize: '2.45cqw', lineHeight: 1.12 }}
                      >
                        {t.label}
                      </div>
                      <div
                        className="truncate font-semibold text-slate-500"
                        style={{ fontSize: '1.55cqw' }}
                      >
                        {getModeSubtitle(t.mode)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Slide Progress Footer */}
      <div
        className="flex shrink-0 items-center justify-between border-t border-slate-300 bg-[#e9edf1]"
        style={{ height: '11%', paddingLeft: '3.4cqw', paddingRight: '3.4cqw' }}
      >
        <span
          className="font-bold uppercase tracking-wider text-slate-600"
          style={{ fontSize: '1.45cqw', minWidth: '18cqw' }}
        >
          {SLIDE_TITLES[activeSlide]}
        </span>

        <div className="flex items-center" style={{ gap: '1.1cqw' }}>
          {SLIDE_ORDER.map((slide) => {
            const isActive = slide === activeSlide;
            return (
              <span
                key={slide}
                className="block rounded-full transition-all duration-300"
                style={{
                  height: '1.1cqw',
                  width: isActive ? '4.2cqw' : '1.1cqw',
                  backgroundColor: isActive ? line.color : '#94a3b8',
                }}
                aria-label={`${SLIDE_TITLES[slide]}${isActive ? ' (active)' : ''}`}
              />
            );
          })}
          {lockedSlide && (
            <span
              className="ml-[0.5cqw] rounded bg-amber-500/20 font-bold uppercase tracking-wider text-amber-800"
              style={{ fontSize: '1.1cqw', padding: '0.15cqw 0.55cqw' }}
            >
              Pinned
            </span>
          )}
        </div>

        <span
          className="text-right font-bold tabular-nums text-slate-600"
          style={{ fontSize: '1.45cqw', minWidth: '18cqw' }}
        >
          {activeSlideIdx + 1} / {SLIDE_ORDER.length}
        </span>
      </div>
    </div>
  );
}

export function OverheadInfoLcd({
  snapshot,
  stops,
  stationMeta,
  variant,
  lockedSlide = null,
  className = '',
}: OverheadInfoLcdProps) {
  return (
    <div
      className={`relative flex h-full w-full flex-col overflow-hidden bg-[#f4f6f8] font-sans text-[#111827] select-none ${className}`}
      role="region"
      aria-label={`Overhead ${variant} passenger information display`}
    >
      <HeaderBar
        lineId={snapshot.lineId}
        headsign={snapshot.headsign}
        timestamp={snapshot.timestamp}
        isSimulated={snapshot.isSimulated}
      />

      {variant === 'left' ? (
        <LeftVariant
          snapshot={snapshot}
          stops={stops}
          stationMeta={stationMeta}
        />
      ) : (
        <RightVariant
          snapshot={snapshot}
          stops={stops}
          stationMeta={stationMeta}
          lockedSlide={lockedSlide}
        />
      )}
    </div>
  );
}

export default OverheadInfoLcd;

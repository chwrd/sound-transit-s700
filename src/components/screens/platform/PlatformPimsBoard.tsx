'use client';

import React from 'react';
import type {
  AlertSeverity,
  LineId,
  PlatformPimsBoardProps,
  ServiceAlert,
} from '@/lib/types';
import { LineBullet } from '../shared/LineBullet';

/**
 * Station platform PIMS arrival / alert / emergency board.
 * Pure full-bleed display sized strictly with container query units (cqw/cqh).
 * Derived from reference/station-platform/stb-sim-IMG_8105.jpeg and
 * reference/docs/pims-cop-presentation-2024.pdf pp. 8–12.
 *
 * Alert icon/heading use official Sound Transit Hi-Lite Yellow (#ffb819, PMS 1235 C).
 * UNVERIFIED: exact Platform PIMS font family (station signage uses Rotis Semi Serif) and non-brand hex values.
 */

function AirplaneIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5Z" />
    </svg>
  );
}

function RealtimeSignalIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <circle cx="5" cy="19" r="2.2" fill="#22c55e" />
      <path
        d="M5 12.2A6.8 6.8 0 0 1 11.8 19"
        stroke="#22c55e"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d="M5 6A13 13 0 0 1 18 19"
        stroke="#22c55e"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

function ExclamationCircle({
  bg,
  fg,
  className = '',
}: {
  bg: string;
  fg: string;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={className}
    >
      <circle cx="12" cy="12" r="11" fill={bg} />
      <rect x="10.4" y="5.6" width="3.2" height="8.2" rx="1.6" fill={fg} />
      <circle cx="12" cy="17.2" r="1.8" fill={fg} />
    </svg>
  );
}

function resolveActiveMode(
  alerts: ServiceAlert[],
  override?: AlertSeverity | null
): { mode: 'arrivals' | 'warning' | 'emergency'; message: string; header: string } {
  if (override === 'emergency') {
    const match = alerts.find(
      (a) => a.severity === 'emergency' || a.severity === 'severe'
    );
    return {
      mode: 'emergency',
      header: 'EMERGENCY',
      message:
        match?.description ||
        match?.header ||
        'Exit the station immediately and follow Link staff instructions.',
    };
  }
  if (override === 'warning') {
    const match = alerts[0];
    return {
      mode: 'warning',
      header: 'Service Alert',
      message:
        match?.description ||
        match?.header ||
        'Read and listen for train announcements for updated service information.',
    };
  }
  if (override === 'info') {
    return { mode: 'arrivals', header: '', message: '' };
  }

  const emergencyAlert = alerts.find(
    (a) => a.severity === 'emergency' || a.severity === 'severe'
  );
  if (emergencyAlert) {
    return {
      mode: 'emergency',
      header: 'EMERGENCY',
      message: emergencyAlert.description || emergencyAlert.header,
    };
  }
  const warningAlert = alerts.find((a) => a.severity === 'warning');
  if (warningAlert) {
    return {
      mode: 'warning',
      header: 'Service Alert',
      message: warningAlert.description || warningAlert.header,
    };
  }
  return { mode: 'arrivals', header: '', message: '' };
}

function formatPlatformDestination(raw: string): string {
  const cleaned = raw.replace(/\s+Station$/i, '').trim();
  if (/^Downtown Redmond$/i.test(cleaned)) return 'Dtwn Redmond';
  if (/^Lynnwood City Center$/i.test(cleaned)) return 'Lynnwood';
  if (/^Federal Way Downtown$/i.test(cleaned)) return 'Federal Way';
  return cleaned;
}

function formatPlatformEta(
  minutes: number,
  phase?: 'IN_TRANSIT_TO' | 'INCOMING_AT' | 'STOPPED_AT'
): string {
  if (phase === 'STOPPED_AT' || minutes <= 0) return 'Now';
  if (phase === 'INCOMING_AT') return 'Due';
  return `${minutes} min`;
}

interface ArrivalRow {
  key: string;
  lineId: LineId;
  destination: string;
  etaText: string;
  servesAirport: boolean;
  isRealtime: boolean;
}

export function PlatformPimsBoard({
  snapshot,
  lineFilter = 'all',
  alertSeverityOverride = null,
  className = '',
}: PlatformPimsBoardProps) {
  const { mode, header, message } = resolveActiveMode(
    snapshot.alerts,
    alertSeverityOverride
  );

  // Emergency layout — red full-width top banner, off-white body panel (PDF p. 11)
  if (mode === 'emergency') {
    return (
      <div
        className={`flex h-full w-full flex-col overflow-hidden bg-[#ececec] select-none [container-type:size] ${className}`}
        role="region"
        aria-label="Platform PIMS Emergency Alert"
      >
        <div
          className="flex shrink-0 items-center bg-[#d91c1c]"
          style={{ height: '32cqh', paddingInline: '5cqw', gap: '3cqw' }}
        >
          <span
            className="inline-flex shrink-0 items-center"
            style={{ width: '19cqh', height: '19cqh' }}
          >
            <ExclamationCircle
              bg="#ffffff"
              fg="#d91c1c"
              className="h-full w-full"
            />
          </span>
          <span
            className="font-bold tracking-wide text-white uppercase"
            style={{ fontSize: '18cqh', lineHeight: 1 }}
          >
            {header}
          </span>
        </div>
        <div
          className="flex flex-1 items-center overflow-hidden bg-[#ececec]"
          style={{ padding: '5cqh 5cqw' }}
        >
          <p
            className="line-clamp-3 font-bold text-[#171717]"
            style={{ fontSize: '12cqh', lineHeight: 1.22 }}
          >
            {message}
          </p>
        </div>
      </div>
    );
  }

  // Service Alert layout — dark band, amber ! + bold amber header, white body (field photo PDF p. 12)
  if (mode === 'warning') {
    return (
      <div
        className={`flex h-full w-full flex-col justify-center overflow-hidden bg-[#0c0e11] select-none [container-type:size] ${className}`}
        role="region"
        aria-label="Platform PIMS Service Alert"
      >
        <div
          className="flex items-center"
          style={{ paddingInline: '4.5cqw', gap: '2.2cqw', marginBottom: '4cqh' }}
        >
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="shrink-0"
            style={{ width: '19cqh', height: '19cqh' }}
          >
            <circle cx="12" cy="12" r="11" fill="#ffb819" />
            <rect x="10.4" y="5.6" width="3.2" height="8.2" rx="1.6" fill="#0c0e11" />
            <circle cx="12" cy="17.2" r="1.8" fill="#0c0e11" />
          </svg>
          <span
            className="font-bold text-[#ffb819]"
            style={{ fontSize: '17cqh', lineHeight: 1.05 }}
          >
            {header}
          </span>
        </div>
        <div style={{ paddingInline: '4.5cqw' }}>
          <p
            className="line-clamp-3 font-semibold text-white"
            style={{ fontSize: '11.5cqh', lineHeight: 1.24 }}
          >
            {message}
          </p>
        </div>
      </div>
    );
  }

  // Arrival Predictions layout — dark charcoal/black board (stb-sim-IMG_8105.jpeg & PDF p. 12)
  const primaryMinutes =
    snapshot.etas[0]?.etaMinutes ??
    (snapshot.phase === 'STOPPED_AT' ? 0 : snapshot.phase === 'INCOMING_AT' ? 1 : 2);
  const nextHeadwayMinutes = Math.max(primaryMinutes + 8, 10);

  const otherLine: LineId = snapshot.lineId === '1' ? '2' : '1';
  const showSharedSecondLine =
    lineFilter === 'all' &&
    snapshot.sharedLines &&
    snapshot.sharedLines.includes(otherLine);

  const rows: ArrivalRow[] = [];

  if (lineFilter === 'all' || lineFilter === snapshot.lineId) {
    rows.push({
      key: `${snapshot.lineId}-first`,
      lineId: snapshot.lineId,
      destination: formatPlatformDestination(snapshot.headsign),
      etaText: formatPlatformEta(primaryMinutes, snapshot.phase),
      servesAirport: Boolean(
        snapshot.servesAirport ??
          (snapshot.lineId === '1' && snapshot.direction === 'SB')
      ),
      isRealtime: !snapshot.etas[0]?.scheduled,
    });
  }

  if (showSharedSecondLine) {
    // Verified on field Platform PIMS signs at Symphony (lExtwx9Nxig) & Bellevue Downtown (e8mfhubD9VQ):
    // 2 Line eastbound displays abbreviated "Dtwn Redmond".
    const otherDest =
      snapshot.direction === 'NB'
        ? 'Lynnwood'
        : otherLine === '2'
          ? 'Dtwn Redmond'
          : 'Federal Way';
    rows.push({
      key: `${otherLine}-shared`,
      lineId: otherLine,
      destination: otherDest,
      etaText: `${primaryMinutes + 5} min`,
      servesAirport: otherLine === '1' && snapshot.direction === 'SB',
      isRealtime: true,
    });
  } else if (lineFilter === 'all' || lineFilter === snapshot.lineId) {
    rows.push({
      key: `${snapshot.lineId}-second`,
      lineId: snapshot.lineId,
      destination: formatPlatformDestination(snapshot.headsign),
      etaText: `${nextHeadwayMinutes} min`,
      servesAirport: Boolean(
        snapshot.servesAirport ??
          (snapshot.lineId === '1' && snapshot.direction === 'SB')
      ),
      isRealtime: true,
    });
  }

  return (
    <div
      className={`flex h-full w-full flex-col justify-evenly overflow-hidden bg-[#0a0c10] text-white select-none [container-type:size] ${className}`}
      role="region"
      aria-label="Platform PIMS Arrival Predictions"
      style={{ padding: '4cqh 4cqw' }}
    >
      {rows.map((row) => (
        <div
          key={row.key}
          className="flex min-w-0 items-center justify-between"
          style={{ gap: '2.5cqw' }}
        >
          <div
            className="flex min-w-0 items-center"
            style={{ gap: '2.2cqw' }}
          >
            <LineBullet lineId={row.lineId} size="24cqh" />
            {row.servesAirport && (
              <span
                className="inline-flex shrink-0 items-center text-white"
                style={{ width: '16cqh', height: '16cqh' }}
              >
                <AirplaneIcon className="h-full w-full" />
              </span>
            )}
            <span
              className="truncate font-bold tracking-tight text-white"
              style={{ fontSize: '21cqh', lineHeight: 1.1 }}
            >
              {row.destination}
            </span>
          </div>

          <div
            className="flex shrink-0 items-center"
            style={{ gap: '1.2cqw' }}
          >
            {row.isRealtime && (
              <span
                className="inline-flex shrink-0 items-center"
                style={{ width: '15cqh', height: '15cqh' }}
              >
                <RealtimeSignalIcon className="h-full w-full" />
              </span>
            )}
            <span
              className="font-bold tracking-tight text-white tabular-nums"
              style={{ fontSize: '21cqh', lineHeight: 1.1 }}
            >
              {row.etaText}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}

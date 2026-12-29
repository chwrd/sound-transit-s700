'use client';

import React, { useSyncExternalStore } from 'react';
import gtfsLookupJson from '@/data/generated/gtfsLookup.json';
import routesJson from '@/data/generated/routes.json';
import stopsJson from '@/data/generated/stops.json';
import stationMetaJson from '@/data/stationMeta.json';
import type {
  DirectionId,
  LineId,
  RouteData,
  ServiceAlert,
  StationMeta,
  StopData,
  TrainSnapshot,
} from '@/lib/types';

export interface GtfsLookup {
  childStopToParent: Record<string, string>;
  routeDirectionMap: Record<LineId, Record<'0' | '1', DirectionId>>;
}

export const ROUTES = routesJson as Record<LineId, RouteData>;
export const STOPS = stopsJson as StopData[];
export const STATION_META = stationMetaJson as Record<string, StationMeta>;
export const GTFS_LOOKUP = gtfsLookupJson as GtfsLookup;
export const STOPS_BY_ID = Object.fromEntries(STOPS.map((s) => [s.id, s]));

export const LINE_COLORS: Record<LineId, string> = {
  '1': '#28813f',
  '2': '#007cad',
};

const EMPTY_SUBSCRIBE = () => () => {};
export function useIsClient(): boolean {
  return useSyncExternalStore(
    EMPTY_SUBSCRIBE,
    () => true,
    () => false,
  );
}

export function formatPacificTime(
  iso: string | undefined | null,
  isClient: boolean,
): string {
  if (!iso || !isClient) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return `${new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date)} PT`;
}

export function formatPacificShort(
  iso: string | undefined | null,
  isClient: boolean,
): string {
  if (!iso || !isClient) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function formatDelay(delaySeconds: number | undefined): {
  label: string;
  className: string;
} {
  if (delaySeconds === undefined) {
    return { label: '—', className: 'text-slate-500' };
  }
  const rounded = Math.round(delaySeconds);
  if (Math.abs(rounded) < 15) {
    return { label: 'On time', className: 'text-emerald-300/90' };
  }
  if (rounded > 0) {
    const mins = Math.floor(rounded / 60);
    const secs = rounded % 60;
    const label =
      mins > 0
        ? `+${mins}m ${secs > 0 ? `${secs}s` : ''}`.trim()
        : `+${rounded}s`;
    return {
      label,
      className: rounded >= 180 ? 'text-rose-300' : 'text-amber-300',
    };
  }
  const abs = Math.abs(rounded);
  const mins = Math.floor(abs / 60);
  const secs = abs % 60;
  const label =
    mins > 0 ? `−${mins}m ${secs > 0 ? `${secs}s` : ''}`.trim() : `−${abs}s`;
  return { label, className: 'text-sky-300' };
}

export function phaseBadgeStyle(phase: TrainSnapshot['phase']): {
  label: string;
  classes: string;
  dot: string;
} {
  if (phase === 'STOPPED_AT') {
    return {
      label: 'STOPPED_AT',
      classes: 'border-emerald-500/35 bg-emerald-500/12 text-emerald-200',
      dot: 'bg-emerald-400',
    };
  }
  if (phase === 'INCOMING_AT') {
    return {
      label: 'INCOMING_AT',
      classes: 'border-amber-500/35 bg-amber-500/12 text-amber-200',
      dot: 'bg-amber-400',
    };
  }
  return {
    label: 'IN_TRANSIT_TO',
    classes: 'border-sky-500/35 bg-sky-500/12 text-sky-200',
    dot: 'bg-sky-400',
  };
}

export function alertSeverityStyle(severity: ServiceAlert['severity']): {
  badge: string;
  border: string;
  label: string;
} {
  if (severity === 'severe' || severity === 'emergency') {
    return {
      badge: 'border-rose-500/40 bg-rose-500/15 text-rose-200',
      border: 'border-rose-500/25 bg-rose-500/[0.04]',
      label: severity.toUpperCase(),
    };
  }
  if (severity === 'warning') {
    return {
      badge: 'border-amber-500/40 bg-amber-500/15 text-amber-200',
      border: 'border-amber-500/25 bg-amber-500/[0.04]',
      label: 'WARNING',
    };
  }
  return {
    badge: 'border-sky-500/35 bg-sky-500/12 text-sky-200',
    border: 'border-white/[0.08] bg-white/[0.02]',
    label: 'INFO',
  };
}

export function LineDot({
  lineId,
  size = 'sm',
}: {
  lineId: LineId;
  size?: 'sm' | 'md';
}) {
  const dims = size === 'md' ? 'h-5 w-5 text-[11px]' : 'h-4 w-4 text-[10px]';
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-bold leading-none text-white shadow-[0_0_0_1px_rgba(255,255,255,0.16)] ${dims}`}
      style={{ backgroundColor: LINE_COLORS[lineId] }}
    >
      {lineId}
    </span>
  );
}

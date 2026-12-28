'use client';

import { useMemo } from 'react';
import type {
  DirectionId,
  DoorSide,
  LineId,
  OverheadStripLcdProps,
  StopData,
  TransferMode,
} from '@/lib/types';

const LINE_STYLE: Record<LineId, { color: string; shortName: string }> = {
  '1': { color: '#28813f', shortName: '1' },
  '2': { color: '#007cad', shortName: '2' },
};

const WINDOW_SIZE = 8;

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

function getOrderedStops(
  stops: StopData[],
  lineId: LineId,
  direction: DirectionId
): StopData[] {
  return stops
    .filter((s) => s.sequences?.[lineId]?.[direction] !== undefined)
    .sort(
      (a, b) =>
        (a.sequences[lineId]?.[direction] ?? 0) -
        (b.sequences[lineId]?.[direction] ?? 0)
    );
}

function getDoorLabel(doorSide: DoorSide): { text: string; arrow: string } {
  switch (doorSide) {
    case 'left':
      return { text: 'LEFT', arrow: '◄' };
    case 'right':
      return { text: 'RIGHT', arrow: '►' };
    case 'both':
      return { text: 'BOTH', arrow: '◄►' };
    default:
      return { text: 'CLOSED', arrow: '—' };
  }
}

function getModeDotFallback(mode: TransferMode): string {
  switch (mode) {
    case 'rail':
      return '#1d4ed8';
    case 'bus':
      return '#d6083b';
    case 'ferry':
      return '#007a5e';
    case 'streetcar':
      return '#e35205';
    case 'airport':
      return '#003366';
    case 'park-and-ride':
      return '#475569';
    default:
      return '#64748b';
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function OverheadStripLcd({
  snapshot,
  stops,
  stationMeta,
  className = '',
}: OverheadStripLcdProps) {
  const line = LINE_STYLE[snapshot.lineId] ?? LINE_STYLE['1'];
  const lineColor = line.color;

  const {
    windowStops,
    windowStartIdx,
    totalCount,
    activeIdx,
    nextIdx,
    hasMoreBefore,
    hasMoreAfter,
  } = useMemo(() => {
    const ordered = getOrderedStops(stops, snapshot.lineId, snapshot.direction);
    if (ordered.length === 0) {
      return {
        windowStops: [] as StopData[],
        windowStartIdx: 0,
        totalCount: 0,
        activeIdx: 0,
        nextIdx: 0,
        hasMoreBefore: false,
        hasMoreAfter: false,
      };
    }

    const foundActive = ordered.findIndex((s) => s.id === snapshot.currentStopId);
    const resolvedActive =
      foundActive >= 0
        ? foundActive
        : clamp(snapshot.currentStopIndex, 0, ordered.length - 1);

    const foundNext = ordered.findIndex((s) => s.id === snapshot.nextStopId);
    const resolvedNext =
      foundNext >= resolvedActive
        ? foundNext
        : clamp(resolvedActive + 1, 0, ordered.length - 1);

    const size = Math.min(WINDOW_SIZE, ordered.length);
    const idealStart = resolvedActive - 1;
    const start = clamp(idealStart, 0, Math.max(0, ordered.length - size));
    const end = start + size;

    return {
      windowStops: ordered.slice(start, end),
      windowStartIdx: start,
      totalCount: ordered.length,
      activeIdx: resolvedActive,
      nextIdx: resolvedNext,
      hasMoreBefore: start > 0,
      hasMoreAfter: end < ordered.length,
    };
  }, [
    stops,
    snapshot.lineId,
    snapshot.direction,
    snapshot.currentStopId,
    snapshot.currentStopIndex,
    snapshot.nextStopId,
  ]);

  const segmentCount = Math.max(1, windowStops.length - 1);
  const localActive = clamp(activeIdx - windowStartIdx, 0, segmentCount);
  const localNext = clamp(nextIdx - windowStartIdx, localActive, segmentCount);

  let trainPosUnits = localActive;
  if (snapshot.phase === 'INCOMING_AT') {
    const p = clamp(snapshot.progressToNextStop, 0.72, 0.96);
    trainPosUnits = localActive + (localNext - localActive) * p;
  } else if (snapshot.phase === 'IN_TRANSIT_TO') {
    const p = clamp(snapshot.progressToNextStop, 0.08, 0.92);
    trainPosUnits = localActive + (localNext - localActive) * p;
  }

  const padPct = 6;
  const spanPct = 100 - padPct * 2;
  const unitToPct = (u: number) =>
    windowStops.length <= 1 ? 50 : padPct + (u / segmentCount) * spanPct;

  const trainLeftPct = unitToPct(trainPosUnits);
  const passedEndPct = trainLeftPct;

  const targetStopId =
    snapshot.phase === 'STOPPED_AT' ? snapshot.currentStopId : snapshot.nextStopId;
  const targetMeta = stationMeta[targetStopId];
  const targetStop = stops.find((s) => s.id === targetStopId);
  const targetName =
    targetMeta?.shortDisplayName || targetStop?.name || snapshot.headsign;

  const nextEta = snapshot.etas.find((e) => e.stopId === targetStopId);
  const etaValue = nextEta?.etaMinutes ?? (snapshot.phase === 'STOPPED_AT' ? 0 : 1);
  const etaDisplay =
    snapshot.phase === 'STOPPED_AT' && snapshot.doorsOpen
      ? 'NOW'
      : etaValue <= 0
      ? 'DUE'
      : `${etaValue} min`;

  const phaseLabel =
    snapshot.phase === 'STOPPED_AT'
      ? 'NOW AT'
      : snapshot.phase === 'INCOMING_AT'
      ? 'ARRIVING'
      : 'NEXT STOP';

  const doorInfo = getDoorLabel(snapshot.doorSide);
  const displayTime = formatPacificTime(snapshot.timestamp);

  return (
    <div
      className={`relative flex h-full w-full flex-col overflow-hidden bg-[#f4f6f8] font-sans text-[#111827] select-none ${className}`}
      role="region"
      aria-label={`${line.shortName} Line overhead route strip`}
    >
      <style>{`
        @keyframes st-strip-pulse {
          0%, 100% { transform: translate(-50%, -50%) scale(1); opacity: 0.9; }
          50% { transform: translate(-50%, -50%) scale(1.45); opacity: 0.15; }
        }
        @keyframes st-train-bob {
          0%, 100% { transform: translate(-50%, -50%) translateX(0); }
          50% { transform: translate(-50%, -50%) translateX(12%); }
        }
      `}</style>

      {/* Top Dark Slate Header */}
      <div
        className="flex shrink-0 items-center justify-between bg-[#18202c] text-white"
        style={{ height: '27%', paddingLeft: '2cqw', paddingRight: '2cqw' }}
      >
        <div className="flex min-w-0 items-center" style={{ gap: '1.1cqw' }}>
          <span
            className="flex shrink-0 items-center justify-center rounded-full font-extrabold text-white shadow-inner"
            style={{
              backgroundColor: lineColor,
              width: '3.6cqw',
              height: '3.6cqw',
              fontSize: '2.1cqw',
              lineHeight: 1,
            }}
          >
            {line.shortName}
          </span>
          <span
            className="font-semibold uppercase tracking-wide text-slate-300"
            style={{ fontSize: '1.25cqw' }}
          >
            to
          </span>
          <span
            className="truncate font-bold tracking-tight text-white"
            style={{ fontSize: '2.05cqw', lineHeight: 1.05 }}
          >
            {snapshot.headsign}
          </span>
        </div>

        <div className="flex shrink-0 items-center" style={{ gap: '1.4cqw' }}>
          <span
            className="rounded font-bold uppercase tracking-wider text-white"
            style={{
              backgroundColor:
                snapshot.phase === 'INCOMING_AT'
                  ? '#d97706'
                  : snapshot.phase === 'STOPPED_AT'
                  ? lineColor
                  : '#334155',
              padding: '0.35cqw 0.85cqw',
              fontSize: '1.05cqw',
              lineHeight: 1.1,
            }}
          >
            {phaseLabel}
          </span>
          <span
            className="font-semibold tabular-nums tracking-tight text-slate-200"
            style={{ fontSize: '1.45cqw' }}
          >
            {displayTime}
          </span>
        </div>
      </div>

      {/* Official Line Accent Rule */}
      <div
        className="w-full shrink-0"
        style={{ height: '1.6cqh', backgroundColor: lineColor }}
      />

      {/* Main Content Area */}
      <div
        className="flex min-h-0 flex-1 items-stretch justify-between"
        style={{ padding: '0.7cqw 1.6cqw', gap: '1.4cqw' }}
      >
        {/* Horizontal Route Thermometer */}
        <div className="relative flex min-w-0 flex-1 flex-col justify-center">
          {/* Continuation markers */}
          {hasMoreBefore && (
            <div
              className="pointer-events-none absolute top-[34%] left-0 -translate-y-1/2 font-bold text-slate-400"
              style={{ fontSize: '1.5cqw' }}
              aria-hidden="true"
            >
              ‹
            </div>
          )}
          {hasMoreAfter && (
            <div
              className="pointer-events-none absolute top-[34%] right-0 -translate-y-1/2 font-bold"
              style={{ fontSize: '1.5cqw', color: lineColor }}
              aria-hidden="true"
            >
              ›
            </div>
          )}

          {/* Track container */}
          <div className="relative h-full w-full">
            {/* Base upcoming rail */}
            <div
              className="absolute top-[34%] -translate-y-1/2 rounded-full"
              style={{
                left: `${padPct}%`,
                right: `${padPct}%`,
                height: '0.85cqw',
                backgroundColor: lineColor,
                opacity: 0.9,
              }}
            />
            {/* Passed rail segment */}
            <div
              className="absolute top-[34%] -translate-y-1/2 rounded-full bg-slate-400/75 transition-all duration-700 ease-out"
              style={{
                left: `${padPct}%`,
                width: `${Math.max(0, passedEndPct - padPct)}%`,
                height: '0.85cqw',
              }}
            />

            {/* Animated Train Marker */}
            {windowStops.length > 0 && (
              <div
                className="pointer-events-none absolute top-[34%] z-20 transition-all duration-700 ease-out"
                style={{ left: `${trainLeftPct}%` }}
                aria-hidden="true"
              >
                {/* Pulsing ring when stopped or incoming */}
                {snapshot.phase !== 'IN_TRANSIT_TO' && (
                  <div
                    className="absolute top-0 left-0 rounded-full"
                    style={{
                      width: '2.5cqw',
                      height: '2.5cqw',
                      border: `0.28cqw solid ${lineColor}`,
                      animation: 'st-strip-pulse 1.5s ease-in-out infinite',
                    }}
                  />
                )}
                <div
                  className="flex items-center justify-center rounded-full border-white bg-[#18202c] text-white shadow-md"
                  style={{
                    width: '2.25cqw',
                    height: '2.25cqw',
                    borderWidth: '0.22cqw',
                    animation:
                      snapshot.phase === 'IN_TRANSIT_TO'
                        ? 'st-train-bob 1.8s ease-in-out infinite'
                        : undefined,
                    transform: 'translate(-50%, -50%)',
                  }}
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="h-[62%] w-[62%]"
                    fill="currentColor"
                  >
                    <path d="M8 5l8 7-8 7V5z" />
                  </svg>
                </div>
              </div>
            )}

            {/* Station Nodes, Transfer Dots & Labels */}
            {windowStops.map((stop, idx) => {
              const globalIdx = windowStartIdx + idx;
              const isPassed =
                globalIdx < activeIdx ||
                (globalIdx === activeIdx && snapshot.phase === 'IN_TRANSIT_TO');
              const isCurrent =
                globalIdx === activeIdx && snapshot.phase !== 'IN_TRANSIT_TO';
              const isNext = globalIdx === nextIdx && snapshot.phase !== 'STOPPED_AT';
              const isTerminus = globalIdx === totalCount - 1;

              const leftPct = unitToPct(idx);
              const meta = stationMeta[stop.id];
              const label = meta?.shortDisplayName || stop.name;
              const transfers = meta?.transfers ?? [];

              return (
                <div
                  key={stop.id}
                  className="absolute top-0 bottom-0 flex -translate-x-1/2 flex-col items-center"
                  style={{ left: `${leftPct}%`, width: `${spanPct / Math.max(windowStops.length - 1, 1) * 0.96}%` }}
                >
                  {/* Transfer dots row above track */}
                  <div
                    className="absolute flex items-center justify-center"
                    style={{ top: '4%', gap: '0.28cqw' }}
                  >
                    {transfers.slice(0, 4).map((t) => (
                      <span
                        key={t.id}
                        className="block rounded-full border border-white/80 shadow-xs"
                        style={{
                          width: '0.68cqw',
                          height: '0.68cqw',
                          backgroundColor: t.color || getModeDotFallback(t.mode),
                        }}
                        title={t.label}
                      />
                    ))}
                  </div>

                  {/* Station Node */}
                  <div
                    className="absolute top-[34%] z-10 -translate-y-1/2 transition-all duration-300"
                    style={{
                      width: isCurrent || isNext ? '1.75cqw' : isTerminus ? '1.45cqw' : '1.25cqw',
                      height: isCurrent || isNext ? '1.75cqw' : isTerminus ? '1.45cqw' : '1.25cqw',
                      borderRadius: isTerminus ? '0.25cqw' : '9999px',
                      backgroundColor: isCurrent
                        ? lineColor
                        : isPassed
                        ? '#94a3b8'
                        : '#ffffff',
                      borderStyle: 'solid',
                      borderWidth: isNext ? '0.32cqw' : '0.22cqw',
                      borderColor: isPassed ? '#64748b' : lineColor,
                      boxShadow:
                        isCurrent || isNext ? '0 0 0 0.2cqw rgba(255,255,255,0.9)' : undefined,
                    }}
                  />

                  {/* Station Name Label */}
                  <div
                    className="absolute w-full px-[0.2cqw] text-center"
                    style={{
                      top: '51%',
                      fontSize: isCurrent || isNext ? '1.12cqw' : '0.96cqw',
                      lineHeight: 1.12,
                      fontWeight: isCurrent || isNext ? 800 : isPassed ? 500 : 700,
                      color: isPassed
                        ? '#64748b'
                        : isCurrent || isNext
                        ? '#0f172a'
                        : '#334155',
                    }}
                  >
                    <span className="line-clamp-2 break-words">{label}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Prominent Next-Stop / Arriving Callout */}
        <div
          className="flex shrink-0 flex-col justify-between rounded-[0.8cqw] bg-[#18202c] text-white shadow-md"
          style={{
            width: '22%',
            padding: '0.85cqw 1.2cqw',
            borderLeft: `0.55cqw solid ${
              snapshot.phase === 'INCOMING_AT' ? '#f59e0b' : lineColor
            }`,
          }}
        >
          <div className="flex items-center justify-between" style={{ gap: '0.5cqw' }}>
            <span
              className="font-bold uppercase tracking-wider"
              style={{
                fontSize: '0.95cqw',
                color: snapshot.phase === 'INCOMING_AT' ? '#fbbf24' : '#94a3b8',
              }}
            >
              {phaseLabel}
            </span>
            <span
              className="font-semibold text-slate-300"
              style={{ fontSize: '0.9cqw' }}
            >
              {doorInfo.arrow} {doorInfo.text}
            </span>
          </div>

          <div
            className="line-clamp-1 font-extrabold tracking-tight text-white"
            style={{ fontSize: '1.85cqw', lineHeight: 1.08 }}
          >
            {targetName}
          </div>

          <div className="flex items-baseline justify-between">
            <span
              className="font-medium uppercase tracking-wide text-slate-400"
              style={{ fontSize: '0.88cqw' }}
            >
              {snapshot.phase === 'STOPPED_AT' ? 'Doors Open' : 'Arrives In'}
            </span>
            <span
              className="font-black tabular-nums leading-none"
              style={{
                fontSize: '2.05cqw',
                color:
                  snapshot.phase === 'STOPPED_AT' || etaValue <= 0
                    ? '#4ade80'
                    : snapshot.phase === 'INCOMING_AT'
                    ? '#fbbf24'
                    : '#ffffff',
              }}
            >
              {etaDisplay}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default OverheadStripLcd;

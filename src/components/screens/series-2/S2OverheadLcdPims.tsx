'use client';

import React, { useMemo } from 'react';
import type { LineId, S2OverheadLcdProps, StationMeta, StopData } from '@/lib/types';
import { LINE_BULLET_HEX, LineBullet } from '@/components/screens/shared';

function cleanStopName(name: string): string {
  return name.replace(/\s+Station$/i, '').trim();
}

function getOrderedStopsForTrip(
  stops: StopData[],
  lineId: LineId,
  direction: 'NB' | 'SB'
): StopData[] {
  return stops
    .filter((s) => s.sequences?.[lineId]?.[direction] !== undefined)
    .sort(
      (a, b) =>
        (a.sequences?.[lineId]?.[direction] ?? 0) -
        (b.sequences?.[lineId]?.[direction] ?? 0)
    );
}

interface StopNodeInfo {
  stop: StopData;
  displayName: string;
  stationCode?: string;
  isSharedSpine: boolean;
}

function buildStopNode(
  stop: StopData | undefined,
  stationMeta: Record<string, StationMeta>
): StopNodeInfo | null {
  if (!stop) return null;
  const meta = stationMeta[stop.id];
  const sharedLines = meta?.sharedLines;
  const isSharedSpine = Boolean(
    sharedLines && sharedLines.includes('1') && sharedLines.includes('2')
  );
  return {
    stop,
    displayName: cleanStopName(meta?.shortDisplayName || stop.name),
    stationCode: meta?.stationCode,
    isSharedSpine,
  };
}

function StationPill({
  node,
  lineId,
  variant,
  subtleCue,
}: {
  node: StopNodeInfo;
  lineId: LineId;
  variant: 'passed' | 'active' | 'upcoming';
  subtleCue?: boolean;
}) {
  const isActive = variant === 'active';
  const isPassed = variant === 'passed';
  const bulletSize = isActive ? '14cqh' : '11cqh';
  const linesToRender: LineId[] = node.isSharedSpine ? ['1', '2'] : [lineId];

  const borderColor = isActive
    ? '#111827'
    : isPassed
      ? 'rgba(31,41,55,0.42)'
      : '#1f2937';

  return (
    <div
      className="relative flex items-center justify-center rounded-full"
      style={{
        padding: isActive ? '2.1cqh 1.25cqw' : '1.6cqh 0.95cqw',
        gap: isActive ? '0.55cqw' : '0.4cqw',
        backgroundColor: isPassed ? 'rgba(229,238,248,0.86)' : '#eef5fc',
        border: `${isActive ? '1.1cqh' : '0.7cqh'} solid ${borderColor}`,
        boxShadow: subtleCue
          ? `0 0 0 1.4cqh ${lineId === '1' ? 'rgba(40,129,63,0.22)' : 'rgba(0,124,173,0.22)'}`
          : 'none',
        opacity: isPassed ? 0.5 : 1,
      }}
    >
      {linesToRender.map((id) => (
        <LineBullet key={id} lineId={id} size={bulletSize} />
      ))}
      {node.stationCode ? (
        <span
          className="font-semibold tabular-nums leading-none"
          style={{
            color: '#111827',
            fontSize: isActive ? '13.5cqh' : '10.6cqh',
            letterSpacing: '-0.02em',
            marginLeft: '0.15cqw',
          }}
        >
          {node.stationCode}
        </span>
      ) : null}
    </div>
  );
}

/**
 * Series 2 Siemens S700 PIMS ("jelly beans") stretched overhead LCD.
 * References: new-map-displays-spotted-on-the-1-line-v0-29a2z8egp8ff1.webp (1 Line),
 * stb-s700-pims-shared-spine-IMG_8108.jpeg (shared spine), wm-s700-259b-pims-2line.jpg (2 Line).
 *
 * UNVERIFIED: official font family, exact hex palette, approaching/door-open overlay cue,
 * and Connect-to badge behavior off shared spine.
 */
export function S2OverheadLcdPims({
  snapshot,
  stops,
  stationMeta,
  className = '',
}: S2OverheadLcdProps) {
  const lineHex = LINE_BULLET_HEX[snapshot.lineId];

  const { prevNode, activeNode, nextNode } = useMemo(() => {
    const ordered = getOrderedStopsForTrip(
      stops,
      snapshot.lineId,
      snapshot.direction
    );
    const activeStopId =
      snapshot.phase === 'STOPPED_AT'
        ? snapshot.currentStopId
        : snapshot.nextStopId || snapshot.currentStopId;

    let activeIdx = ordered.findIndex((s) => s.id === activeStopId);
    if (activeIdx === -1) {
      activeIdx = Math.max(
        0,
        Math.min(ordered.length - 1, snapshot.currentStopIndex)
      );
    }

    return {
      prevNode: buildStopNode(ordered[activeIdx - 1], stationMeta),
      activeNode: buildStopNode(ordered[activeIdx], stationMeta),
      nextNode: buildStopNode(ordered[activeIdx + 1], stationMeta),
    };
  }, [stops, snapshot.lineId, snapshot.direction, snapshot.phase, snapshot.currentStopId, snapshot.nextStopId, snapshot.currentStopIndex, stationMeta]);

  const headsign = cleanStopName(snapshot.headsign);
  // UNVERIFIED: exact approaching/door-open visual overlay not observed in static photos
  const showSubtleArrivalCue =
    snapshot.phase === 'INCOMING_AT' || snapshot.phase === 'STOPPED_AT';

  return (
    <div
      className={`flex h-full w-full flex-col overflow-hidden select-none font-sans ${className}`}
      style={{
        // UNVERIFIED: approximate sampled hex color
        backgroundColor: '#d7e6f5',
      }}
    >
      {/* Top dark charcoal header bar */}
      <div
        className="flex shrink-0 items-center justify-between"
        style={{
          height: '29%',
          padding: '0 2.6cqw',
          // UNVERIFIED: approximate sampled hex color
          backgroundColor: '#0e1116',
        }}
      >
        <div
          className="flex min-w-0 items-center"
          style={{ gap: '0.85cqw' }}
        >
          <LineBullet lineId={snapshot.lineId} size="14cqh" />
          <span
            className="truncate font-medium text-white leading-none"
            style={{ fontSize: '12.5cqh', letterSpacing: '-0.01em' }}
          >
            Line to {headsign}
          </span>
          {snapshot.servesAirport ? (
            <svg
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-label="Serves SeaTac Airport"
              className="shrink-0 text-white"
              style={{ width: '11cqh', height: '11cqh' }}
            >
              <path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5Z" />
            </svg>
          ) : null}
        </div>

        {/* UNVERIFIED: exact transfer prompt visibility rules off shared spine */}
        {snapshot.connectToLine ? (
          <div
            className="flex shrink-0 items-center"
            style={{ gap: '0.7cqw' }}
          >
            <span
              className="font-medium text-white leading-none"
              style={{ fontSize: '12cqh' }}
            >
              Connect to
            </span>
            <LineBullet lineId={snapshot.connectToLine} size="14cqh" />
          </div>
        ) : null}
      </div>

      {/* Lower pale blue-gray strip with line spine and 3 jelly-bean nodes */}
      <div
        className="relative flex flex-1 items-center overflow-hidden"
        style={{
          // UNVERIFIED: approximate sampled hex gradient
          background:
            'linear-gradient(180deg, #ddeaf7 0%, #d4e5f5 55%, #cddff2 100%)',
        }}
      >
        {/* Full-width horizontal line-color spine */}
        <div
          className="absolute inset-x-0"
          style={{
            top: '31%',
            height: '13%',
            transform: 'translateY(-50%)',
            backgroundColor: lineHex,
          }}
        />

        {/* White double chevron (>>) on spine between passed and active stop */}
        {prevNode && activeNode ? (
          <div
            className="pointer-events-none absolute flex items-center justify-center text-white/90"
            style={{
              left: '32.25%',
              top: '31%',
              transform: 'translate(-50%, -50%)',
              zIndex: 2,
            }}
            aria-hidden="true"
          >
            <svg
              viewBox="0 0 24 14"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ width: '2.4cqw', height: '5.5cqh' }}
            >
              <path d="M4 2l5 5-5 5" />
              <path d="M13 2l5 5-5 5" />
            </svg>
          </div>
        ) : null}

        {/* 3 windowed station node columns */}
        <div className="relative z-10 flex h-full w-full items-stretch">
          {/* Passed / previous station */}
          <div
            className="relative flex flex-col items-center"
            style={{ width: '31%' }}
          >
            {prevNode ? (
              <>
                <div
                  className="absolute flex items-center justify-center"
                  style={{ top: '31%', transform: 'translateY(-50%)' }}
                >
                  <StationPill
                    node={prevNode}
                    lineId={snapshot.lineId}
                    variant="passed"
                  />
                </div>
                <div
                  className="absolute w-full px-[0.8cqw] text-center font-medium leading-[1.08]"
                  style={{
                    top: '57%',
                    fontSize: prevNode.displayName.length > 16 ? '10.6cqh' : '12.5cqh',
                    color: 'rgba(17,24,39,0.42)',
                  }}
                >
                  {prevNode.displayName}
                </div>
              </>
            ) : null}
          </div>

          {/* Active / next station */}
          <div
            className="relative flex flex-col items-center"
            style={{ width: '36%' }}
          >
            {activeNode ? (
              <>
                <div
                  className="absolute flex items-center justify-center"
                  style={{ top: '31%', transform: 'translateY(-50%)' }}
                >
                  <StationPill
                    node={activeNode}
                    lineId={snapshot.lineId}
                    variant="active"
                    subtleCue={showSubtleArrivalCue}
                  />
                </div>
                <div
                  className="absolute w-full px-[0.8cqw] text-center font-bold leading-[1.06]"
                  style={{
                    top: '56%',
                    fontSize: activeNode.displayName.length > 16 ? '14cqh' : '17cqh',
                    color: '#0f172a',
                    letterSpacing: '-0.015em',
                  }}
                >
                  {activeNode.displayName}
                </div>
              </>
            ) : null}
          </div>

          {/* Upcoming station */}
          <div
            className="relative flex flex-col items-center"
            style={{ width: '33%' }}
          >
            {nextNode ? (
              <>
                <div
                  className="absolute flex items-center justify-center"
                  style={{ top: '31%', transform: 'translateY(-50%)' }}
                >
                  <StationPill
                    node={nextNode}
                    lineId={snapshot.lineId}
                    variant="upcoming"
                  />
                </div>
                <div
                  className="absolute w-full px-[0.8cqw] text-center font-medium leading-[1.08]"
                  style={{
                    top: '57%',
                    fontSize: nextNode.displayName.length > 16 ? '11.2cqh' : '13.5cqh',
                    color: '#1e293b',
                  }}
                >
                  {nextNode.displayName}
                </div>
              </>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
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

// Derived from the WB-invariant linear sRGB ratio between EXIT (#02cbd9) and 1 Line spine (#0bd5d0)
// measured in the same backlit frame of 9DIyS097BnQ (linear ratio [0.181, 0.898, 1.100]),
// applied to official Sound Transit Line Green #28813f -> #0d7b42 (H=149° S=81% L=27%, 5.34:1 vs white).
// UNVERIFIED: Televic-internal LCD stylesheet hexes are not published.
const PIMS_EXIT_HEX = '#0d7b42';

function StationPill({
  node,
  lineId,
  variant,
}: {
  node: StopNodeInfo;
  lineId: LineId;
  variant: 'passed' | 'active' | 'upcoming';
}) {
  const isActive = variant === 'active';
  const isPassed = variant === 'passed';
  const bulletSize = isActive ? '16cqh' : '12.5cqh';
  const linesToRender: LineId[] = node.isSharedSpine ? ['1', '2'] : [lineId];
  const lineHex = LINE_BULLET_HEX[lineId];

  // Video-verified (9DIyS097BnQ): capsule borders match the active line color
  // (faded when passed) rather than dark gray/black.
  const borderColor = isPassed
    ? lineId === '1'
      ? 'rgba(40,129,63,0.45)'
      : 'rgba(0,124,173,0.45)'
    : lineHex;

  return (
    <div
      className="relative flex items-center justify-center rounded-full"
      style={{
        padding: isActive ? '2.2cqh 1.05cqw' : '1.7cqh 0.8cqw',
        gap: isActive ? '0.45cqw' : '0.32cqw',
        backgroundColor: isPassed ? 'rgba(232,243,253,0.88)' : '#f0f7fe',
        border: `${isActive ? '1.2cqh' : '0.8cqh'} solid ${borderColor}`,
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
            color: isPassed ? 'rgba(15,23,42,0.55)' : '#111827',
            fontSize: isActive ? '15.5cqh' : '12cqh',
            letterSpacing: '-0.02em',
            marginLeft: '0.1cqw',
          }}
        >
          {node.stationCode}
        </span>
      ) : null}
    </div>
  );
}

/**
 * Series 2 Siemens S700 PIMS ("jelly beans") stretched overhead LCD (`16 / 3`, ~5.33:1).
 * References:
 * - new-map-displays-spotted-on-the-1-line-v0-29a2z8egp8ff1.webp (1 Line in-transit)
 * - stb-s700-pims-shared-spine-IMG_8108.jpeg (shared spine in-transit)
 * - wm-s700-259b-pims-2line.jpg (2 Line East in-transit)
 * - user-s700-pims-1line-uw.jpg (1 Line SB shared spine, UW active, no airplane icon)
 * - YouTube 9DIyS097BnQ (Dec 5, 2026, South Bay Transit Videos, 1080p60):
 *   - Slim dark header bar (~20% of LCD height); lower strip (~80%).
 *   - Full-height left teal `EXIT` overlay (`←` / `→`; `23%` of `16:3` ≈ `1.23:1`;
 *     video estimate `~20.2–20.5%`) on `INCOMING_AT` / `STOPPED_AT`; header text fades out,
 *     underlying 3-stop strip stays fixed.
 *   - Full-height right `Please Hold On` overlay (`23%` of `16:3` ≈ `1.23:1`;
 *     video estimate `~20.2–20.5%`) during `IN_TRANSIT_TO`; header text remains visible,
 *     underlying 3-stop strip stays fixed.
 *   - Line-colored capsule borders (`#28813f` 1L / `#007cad` 2L).
 *
 * Televic Rail LiveCoM Suite passenger information system.
 * UNVERIFIED: official Televic panel dimensions/resolution, onboard UI font family
 * (station signage uses Rotis Semi Serif; brand uses Akzidenz-Grotesk),
 * backlit `Please Hold On` yellow hex (white-balance-corrected from 9DIyS097BnQ @ 0:31),
 * exact `EXIT` / `Please Hold On` timing, and `Connect to` badge behavior off shared spine.
 */
function ExitArrowIcon({
  direction,
  width,
  height,
}: {
  direction: 'left' | 'right';
  width: string;
  height: string;
}) {
  return (
    <svg
      viewBox="0 0 36 26"
      fill="currentColor"
      aria-hidden="true"
      style={{ width, height }}
    >
      {direction === 'left' ? (
        <path d="M13.8 2.2a2.1 2.1 0 0 1 2.95 0 2.1 2.1 0 0 1 0 2.95L10.8 11H32a2 2 0 1 1 0 4H10.8l5.95 5.85a2.1 2.1 0 0 1-2.95 2.95l-9.5-9.5a2.1 2.1 0 0 1 0-2.95l9.5-9.15Z" />
      ) : (
        <path d="M22.2 2.2a2.1 2.1 0 0 0-2.95 0 2.1 2.1 0 0 0 0 2.95L25.2 11H4a2 2 0 1 0 0 4h21.2l-5.95 5.85a2.1 2.1 0 0 0 2.95 2.95l9.5-9.5a2.1 2.1 0 0 0 0-2.95l-9.5-9.15Z" />
      )}
    </svg>
  );
}

function HoldOnStrapIcon() {
  return (
    <svg
      viewBox="0 0 56 64"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ width: '56cqh', height: '64cqh' }}
    >
      {/* Vertical overhead strap anchored flush to the top edge (9DIyS097BnQ @ 0:31) */}
      <line x1="28" y1="0" x2="28" y2="14" strokeWidth="2.8" />
      {/* Tall triangular handhold */}
      <path d="M28 14 14 42h28L28 14Z" strokeWidth="2.8" />
      {/* Gripping hand curled around bottom bar with subtle knuckle gaps */}
      <path
        d="M21 41.5c0-2.4 1.6-3.8 3.6-3.8h6.8c2 0 3.6 1.4 3.6 3.8v6.2c0 4.2-3 7.3-7 7.3h-2l-1.5 9h-6l1.4-9.8C22 52.8 21 50.4 21 47.7v-6.2Z"
        fill="currentColor"
        stroke="none"
      />
      <rect x="23" y="39.5" width="1.7" height="4.8" rx="0.8" fill="#faea91" stroke="none" />
      <rect x="26.2" y="39.5" width="1.7" height="4.8" rx="0.8" fill="#faea91" stroke="none" />
      <rect x="29.4" y="39.5" width="1.7" height="4.8" rx="0.8" fill="#faea91" stroke="none" />
      <rect x="32.6" y="39.5" width="1.7" height="4.8" rx="0.8" fill="#faea91" stroke="none" />
    </svg>
  );
}

// UNVERIFIED: rider-observed timing (3s delay after door close / EXIT clears, 5s duration).
const HOLD_ON_DELAY_MS = 3_000;
const HOLD_ON_DURATION_MS = 5_000;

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
  const showExitPanel =
    (snapshot.phase === 'INCOMING_AT' || snapshot.phase === 'STOPPED_AT') &&
    snapshot.doorSide !== 'none';

  const isStoppedOrClosing =
    showExitPanel ||
    snapshot.phase === 'STOPPED_AT' ||
    snapshot.doorsOpen ||
    snapshot.doorState === 'closing';
  const isDoorClosedTransit =
    !isStoppedOrClosing &&
    snapshot.phase === 'IN_TRANSIT_TO' &&
    Boolean(prevNode && activeNode);

  const [holdOnState, setHoldOnState] = useState<{
    trainId: string;
    stopId: string;
    visible: boolean;
  }>({ trainId: '', stopId: '', visible: false });
  const prevWasStoppedOrExitRef = useRef<boolean>(false);
  const prevTrainIdRef = useRef<string>(snapshot.id);

  // Trigger `Please Hold On` 3s after doors close / EXIT clears, lasting 5s.
  // Exact Televic timing remains UNVERIFIED vs. vendor spec.
  useEffect(() => {
    if (prevTrainIdRef.current !== snapshot.id) {
      prevTrainIdRef.current = snapshot.id;
      prevWasStoppedOrExitRef.current = isStoppedOrClosing;
      const clearTimer = window.setTimeout(() => {
        setHoldOnState((prev) =>
          prev.visible ? { trainId: '', stopId: '', visible: false } : prev,
        );
      }, 0);
      return () => window.clearTimeout(clearTimer);
    }

    if (isStoppedOrClosing) {
      prevWasStoppedOrExitRef.current = true;
      const clearTimer = window.setTimeout(() => {
        setHoldOnState((prev) =>
          prev.visible ? { trainId: '', stopId: '', visible: false } : prev,
        );
      }, 0);
      return () => window.clearTimeout(clearTimer);
    }

    if (!isDoorClosedTransit || !prevWasStoppedOrExitRef.current) {
      return;
    }

    prevWasStoppedOrExitRef.current = false;
    const triggeredTrainId = snapshot.id;
    const triggeredStopId = snapshot.nextStopId;

    const showTimer = window.setTimeout(() => {
      setHoldOnState({
        trainId: triggeredTrainId,
        stopId: triggeredStopId,
        visible: true,
      });
    }, HOLD_ON_DELAY_MS);

    const hideTimer = window.setTimeout(() => {
      setHoldOnState((prev) =>
        prev.trainId === triggeredTrainId && prev.stopId === triggeredStopId
          ? { ...prev, visible: false }
          : prev,
      );
    }, HOLD_ON_DELAY_MS + HOLD_ON_DURATION_MS);

    return () => {
      window.clearTimeout(showTimer);
      window.clearTimeout(hideTimer);
    };
  }, [isDoorClosedTransit, isStoppedOrClosing, snapshot.id, snapshot.nextStopId]);

  const showHoldOnCard =
    isDoorClosedTransit &&
    holdOnState.visible &&
    holdOnState.trainId === snapshot.id &&
    holdOnState.stopId === snapshot.nextStopId;

  return (
    <div
      className={`relative flex h-full w-full flex-col overflow-hidden select-none font-sans ${className}`}
      style={{
        // Official Sound Transit Neutral Base (#f5f5f5)
        backgroundColor: '#f5f5f5',
      }}
    >
      {/* Top dark slate-charcoal header bar — black-point-calibrated from 9DIyS097BnQ (~#1f2833), slim ~20% height */}
      <div
        className="flex shrink-0 items-center justify-between"
        style={{
          height: '20%',
          padding: '0 2.2cqw',
          // UNVERIFIED: black-point-subtracted from 9DIyS097BnQ (header [37,62,95] vs bezel glare [28,30,44])
          backgroundColor: '#1f2833',
        }}
      >
        <div
          className="flex min-w-0 flex-1 items-center justify-between transition-opacity duration-150"
          style={{ opacity: showExitPanel ? 0 : 1 }}
        >
          <div
            className="flex min-w-0 items-center"
            style={{ gap: '0.65cqw' }}
          >
            <LineBullet lineId={snapshot.lineId} size="13cqh" />
            <span
              className="truncate font-medium text-white leading-none"
              style={{ fontSize: '12cqh', letterSpacing: '-0.01em' }}
            >
              Line to {headsign}
            </span>
            {snapshot.servesAirport ? (
              <svg
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-label="Serves SeaTac Airport"
                className="shrink-0 text-white"
                style={{ width: '10.5cqh', height: '10.5cqh' }}
              >
                <path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5Z" />
              </svg>
            ) : null}
          </div>

          {/* UNVERIFIED: exact transfer prompt visibility rules off shared spine */}
          {snapshot.connectToLine ? (
            <div
              className="flex shrink-0 items-center"
              style={{ gap: '0.6cqw' }}
            >
              <span
                className="font-medium text-white leading-none"
                style={{ fontSize: '11.5cqh' }}
              >
                Connect to
              </span>
              <LineBullet lineId={snapshot.connectToLine} size="13cqh" />
            </div>
          ) : null}
        </div>
      </div>

      {/* Lower pale blue-gray strip (~80% height) — fixed 3-node layout never shifts underneath overlays */}
      <div
        className="relative flex flex-1 items-center overflow-hidden"
        style={{
          // Official Sound Transit Neutral Base (#f5f5f5) with subtle screen shading
          background:
            'linear-gradient(180deg, #f8f9fa 0%, #f5f5f5 55%, #eceff2 100%)',
        }}
      >
        {/* Full-width horizontal line-color spine (~25% down strip, ~12% thick per 9DIyS097BnQ) */}
        <div
          className="absolute inset-x-0"
          style={{
            top: '25%',
            height: '12%',
            transform: 'translateY(-50%)',
            backgroundColor: lineHex,
          }}
        />

        {/* White double chevron (>>) on spine — fixed position visible right of EXIT overlay */}
        {prevNode && activeNode ? (
          <div
            className="pointer-events-none absolute flex items-center justify-center text-white/90"
            style={{
              left: '29%',
              top: '25%',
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
              style={{ width: '2cqw', height: '5.5cqh' }}
            >
              <path d="M4 2l5 5-5 5" />
              <path d="M13 2l5 5-5 5" />
            </svg>
          </div>
        ) : null}

        {/* Always-mounted symmetric 3-column strip (26% | 48% | 26%) -> centers 13% | 50% | 87% */}
        <div
          data-testid="pims-node-strip"
          className="relative z-10 flex h-full w-full items-stretch"
        >
          {/* Passed / previous station (center 13%; cleanly covered by left EXIT overlay) */}
          <div
            className="relative flex flex-col items-center"
            style={{ width: '26%' }}
          >
            {prevNode ? (
              <>
                <div
                  className="absolute flex items-center justify-center"
                  style={{ top: '25%', transform: 'translateY(-50%)' }}
                >
                  <StationPill
                    node={prevNode}
                    lineId={snapshot.lineId}
                    variant="passed"
                  />
                </div>
                <div
                  className="absolute w-full px-[0.6cqw] text-center font-medium leading-[1.08]"
                  style={{
                    top: '51%',
                    fontSize:
                      prevNode.displayName.length > 16 ? '11.5cqh' : '13.5cqh',
                    color: 'rgba(17,24,39,0.42)',
                  }}
                >
                  {prevNode.displayName}
                </div>
              </>
            ) : null}
          </div>

          {/* Active / next station (exact dead center 50%; always visible between both overlays) */}
          <div
            className="relative flex flex-col items-center"
            style={{ width: '48%' }}
          >
            {activeNode ? (
              <>
                <div
                  className="absolute flex items-center justify-center"
                  style={{ top: '25%', transform: 'translateY(-50%)' }}
                >
                  <StationPill
                    node={activeNode}
                    lineId={snapshot.lineId}
                    variant="active"
                  />
                </div>
                <div
                  className="absolute w-full px-[0.6cqw] text-center font-bold leading-[1.06]"
                  style={{
                    top: '50%',
                    fontSize:
                      activeNode.displayName.length > 16 ? '16cqh' : '19.5cqh',
                    color: '#0f172a',
                    letterSpacing: '-0.015em',
                  }}
                >
                  {activeNode.displayName}
                </div>
              </>
            ) : null}
          </div>

          {/* Upcoming station (center 87%; cleanly covered by right Please Hold On overlay) */}
          <div
            className="relative flex flex-col items-center"
            style={{ width: '26%' }}
          >
            {nextNode ? (
              <>
                <div
                  className="absolute flex items-center justify-center"
                  style={{ top: '25%', transform: 'translateY(-50%)' }}
                >
                  <StationPill
                    node={nextNode}
                    lineId={snapshot.lineId}
                    variant="upcoming"
                  />
                </div>
                <div
                  className="absolute w-full px-[0.6cqw] text-center font-medium leading-[1.08]"
                  style={{
                    top: '51%',
                    fontSize:
                      nextNode.displayName.length > 16 ? '12cqh' : '14.5cqh',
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

      {/* Left full-height teal EXIT overlay (23% of 16:3 = ~1.23:1; 9DIyS097BnQ) */}
      {showExitPanel ? (
        <div
          className="pointer-events-none absolute inset-y-0 left-0 z-20 flex flex-col items-center justify-center text-white"
          style={{
            width: '23%',
            padding: '10cqh 0 12cqh',
            // Derived from 9DIyS097BnQ linear RGB ratio (EXIT / 1L spine) applied to official #28813f
            backgroundColor: PIMS_EXIT_HEX,
            gap: '10cqh',
          }}
          aria-label={
            snapshot.doorSide === 'both'
              ? 'Exit both sides'
              : `Exit ${snapshot.doorSide}`
          }
        >
          <span
            className="font-extrabold uppercase leading-none"
            style={{
              fontSize: '31cqh',
              letterSpacing: '-0.03em',
              transform: 'scaleX(0.84)',
            }}
          >
            EXIT
          </span>
          <div
            className="flex items-center justify-center"
            style={{ gap: '0.8cqw' }}
          >
            {(snapshot.doorSide === 'left' || snapshot.doorSide === 'both') && (
              <ExitArrowIcon
                direction="left"
                width={snapshot.doorSide === 'both' ? '26cqh' : '38cqh'}
                height={snapshot.doorSide === 'both' ? '19cqh' : '28cqh'}
              />
            )}
            {(snapshot.doorSide === 'right' || snapshot.doorSide === 'both') && (
              <ExitArrowIcon
                direction="right"
                width={snapshot.doorSide === 'both' ? '26cqh' : '38cqh'}
                height={snapshot.doorSide === 'both' ? '19cqh' : '28cqh'}
              />
            )}
          </div>
        </div>
      ) : null}

      {/* Right full-height Please Hold On overlay (23% of 16:3 = ~1.23:1; 9DIyS097BnQ @ 0:31) */}
      {showHoldOnCard ? (
        <div
          className="pointer-events-none absolute inset-y-0 right-0 z-20 flex flex-col items-center justify-between text-[#333333]"
          style={{
            width: '23%',
            padding: '0 0 10cqh',
            // UNVERIFIED: linearized white-balance match from 9DIyS097BnQ @ 0:31 (#fff092/#ffec9c; appears pale lime under blue cabin LEDs)
            backgroundColor: '#faea91',
          }}
        >
          <HoldOnStrapIcon />
          <span
            className="text-center italic font-medium leading-none whitespace-nowrap"
            style={{
              fontSize: '14cqh',
              letterSpacing: '-0.02em',
            }}
          >
            Please Hold On
          </span>
        </div>
      ) : null}
    </div>
  );
}

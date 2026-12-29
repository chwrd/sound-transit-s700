'use client';

import React, { useId } from 'react';
import type { DoorIndicatorProps, DoorState } from '@/lib/types';

// Matches 3-bar E-Suite doorway indicator (1 horizontal overhead bar + 2 vertical jamb bars; Woojin IS America retrofit) per
// Sound Transit / Seattle Transit Blog (Nov 25, 2026), stb-esuite-IMG_5674-2.jpg / IMG_5675.jpg, wm-s1-refurb-01/02.jpg,
// and Bluesky video mesmith35673/3n35xiaxoks26 (30fps):
// - Closed/idle: solid blue (note: bsky 3n35xiaxoks26 shows 1.0 Hz hard-blink blue on active-side closed door)
// - Opening soon ("when the door will open soon"): hard-blinking blue at 1.0 Hz (0.50s ON / 0.50s OFF)
// - Fully open: solid green (note: bsky 3n35xiaxoks26 shows 1.0 Hz hard-blink green while open)
// UNVERIFIED: closing flash color/frequency not explicitly shown in Nov 2026 STB report or bsky clip (red is modeled by analogy with S700).

function resolveDoorState(
  explicitState: DoorState | undefined,
  snapshotState: DoorState | undefined,
  doorsOpen: boolean
): DoorState {
  if (explicitState) return explicitState;
  if (snapshotState) return snapshotState;
  return doorsOpen ? 'open' : 'closed';
}

export function S1ESuiteDoorIndicator({
  snapshot,
  doorState,
  className = '',
}: DoorIndicatorProps) {
  const filterId = useId();
  const effectiveState = resolveDoorState(
    doorState,
    snapshot.doorState,
    snapshot.doorsOpen
  );

  const isOpen = effectiveState === 'open';
  const isOpening = effectiveState === 'opening';
  const isClosing = effectiveState === 'closing';
  const isPulse = isOpening || isClosing;

  const coreColor = isOpen
    ? '#4ade80'
    : isClosing
      ? '#ef4444'
      : '#3b82f6';
  const glowColor = isOpen
    ? 'rgba(34, 197, 94, 0.72)'
    : isClosing
      ? 'rgba(239, 68, 68, 0.72)'
      : 'rgba(59, 130, 246, 0.72)';
  const softWash = isOpen
    ? 'rgba(34, 197, 94, 0.2)'
    : isClosing
      ? 'rgba(239, 68, 68, 0.16)'
      : 'rgba(59, 130, 246, 0.2)';

  const stateLabel = isOpen
    ? 'OPEN · GREEN'
    : isOpening
      ? 'OPENING · BLUE'
      : isClosing
        ? 'CLOSING'
        : 'CLOSED · BLUE';

  return (
    <div
      className={`relative flex h-full w-full items-center justify-center overflow-hidden bg-[#101318] select-none ${className}`}
      style={{ containerType: 'size' }}
      aria-label={`Series 1 Refurbish door indicator: ${stateLabel}`}
    >
      <svg
        viewBox="0 0 180 140"
        className="h-full w-full"
        preserveAspectRatio="xMidYMid meet"
        aria-hidden="true"
      >
        <defs>
          <filter id={filterId} x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="4.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Subtle wall & doorway frame */}
        <rect x="0" y="0" width="180" height="140" fill="#14181f" />
        <rect x="34" y="16" width="112" height="124" rx="2" fill="#e5e9ef" opacity="0.14" />
        <rect x="44" y="24" width="92" height="116" fill="#0d1117" />

        {/* Ambient LED light wash across doorway */}
        <rect x="44" y="24" width="92" height="116" fill={softWash} />

        {/* Closed / partially open double door leaves */}
        <g opacity={effectiveState === 'open' ? 0.18 : 0.72}>
          <rect
            x={effectiveState === 'open' ? 46 : 47}
            y="28"
            width={effectiveState === 'open' ? 12 : 42}
            height="112"
            fill="#2b3848"
            stroke="#1b2430"
            strokeWidth="1"
          />
          <rect
            x={effectiveState === 'open' ? 122 : 91}
            y="28"
            width={effectiveState === 'open' ? 12 : 42}
            height="112"
            fill="#2b3848"
            stroke="#1b2430"
            strokeWidth="1"
          />
          {effectiveState !== 'open' && (
            <>
              <rect x="55" y="42" width="26" height="58" rx="6" fill="#11161d" stroke="#1b2430" strokeWidth="2" />
              <rect x="99" y="42" width="26" height="58" rx="6" fill="#11161d" stroke="#1b2430" strokeWidth="2" />
            </>
          )}
        </g>

        {/* 3 E-Suite LED Light Bars: 1 horizontal overhead + 2 vertical jamb bars */}
        <g
          className={isPulse ? 'animate-led-blink-1hz' : ''}
          filter={`url(#${filterId})`}
        >
          {/* Top horizontal overhead LED bar */}
          <rect x="54" y="20" width="72" height="5" rx="2.5" fill={glowColor} />
          <rect x="55" y="21" width="70" height="3" rx="1.5" fill={coreColor} />

          {/* Left vertical jamb LED bar */}
          <rect x="38" y="34" width="5" height="90" rx="2.5" fill={glowColor} />
          <rect x="39" y="35" width="3" height="88" rx="1.5" fill={coreColor} />

          {/* Right vertical jamb LED bar */}
          <rect x="137" y="34" width="5" height="90" rx="2.5" fill={glowColor} />
          <rect x="138" y="35" width="3" height="88" rx="1.5" fill={coreColor} />
        </g>

        {/* Subtle overhead sensor bezel cue (per stb-esuite-IMG_5675.jpg) */}
        <rect x="78" y="5" width="24" height="9" rx="4" fill="#6b7280" opacity="0.55" />
        <rect x="83" y="7" width="14" height="5" rx="1.5" fill="#111318" />

        {/* Status label */}
        <text
          x="90"
          y="130"
          textAnchor="middle"
          fill="#d1d5db"
          fontSize="11"
          fontWeight="600"
          letterSpacing="0.08em"
          fontFamily="ui-sans-serif, system-ui, sans-serif"
        >
          {stateLabel}
        </text>
      </svg>
    </div>
  );
}

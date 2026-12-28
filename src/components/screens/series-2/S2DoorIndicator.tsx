'use client';

import React from 'react';
import type { DoorIndicatorProps } from '@/lib/types';

/**
 * Compact doorway schematic reflecting Siemens S700 vertical BLUE door-jamb
 * LED accent strips recessed inside left and right interior door frames.
 * References: wm-s700-symphony-2line.jpg, stb-2019-4-muAjCzF.jpg, wm-s70-interior-48099119191.jpg
 *
 * UNVERIFIED: exact color/flash transitions during door opening, open-hold,
 * and closing states were not directly observed in static S700 reference photos.
 */
export function S2DoorIndicator({
  snapshot,
  doorState,
  className = '',
}: DoorIndicatorProps) {
  const effectiveState =
    doorState ?? snapshot.doorState ?? (snapshot.doorsOpen ? 'open' : 'closed');
  const isOpen = effectiveState === 'open' || effectiveState === 'opening';
  const isClosing = effectiveState === 'closing';
  const doorSideLabel =
    snapshot.doorSide === 'none'
      ? 'Doors'
      : `${snapshot.doorSide.charAt(0).toUpperCase()}${snapshot.doorSide.slice(1)} Doors`;

  const stateLabel =
    effectiveState === 'open'
      ? 'Open'
      : effectiveState === 'opening'
        ? 'Opening'
        : effectiveState === 'closing'
          ? 'Closing'
          : 'Closed';

  // UNVERIFIED: static photos show blue jamb strips; subtle brightness/pulse used for transitions.
  const stripClass = isClosing
    ? 'animate-pulse bg-[#60a5fa]'
    : isOpen
      ? 'bg-[#3b82f6]'
      : 'bg-[#1d4ed8]/85';

  const stripGlow = isOpen
    ? '0 0 12px rgba(59,130,246,0.9), 0 0 24px rgba(59,130,246,0.45)'
    : isClosing
      ? '0 0 14px rgba(96,165,250,0.95)'
      : '0 0 8px rgba(37,99,235,0.55)';

  return (
    <div
      className={`flex h-full w-full items-center justify-center overflow-hidden bg-[#0c1118] text-slate-200 select-none ${className}`}
      style={{ padding: '8cqh 6cqw', gap: '6cqw' }}
    >
      {/* Doorway frame schematic with 2 vertical blue door-jamb LED strips */}
      <div
        className="relative flex h-full items-stretch justify-between rounded-[4px] border border-slate-700/80 bg-[#151c26]"
        style={{ width: '44%', minWidth: '58px', padding: '6cqh 4%' }}
        aria-label={`S700 blue door-jamb LED strips (${stateLabel})`}
      >
        {/* Left vertical blue jamb LED */}
        <div
          className={`h-full rounded-full transition-colors ${stripClass}`}
          style={{ width: '10%', minWidth: '4px', boxShadow: stripGlow }}
        />

        {/* Sliding door leaves */}
        <div className="relative mx-[6%] flex h-full flex-1 overflow-hidden rounded-[2px] bg-[#0a0e14]">
          <div
            className="h-full flex-1 border-r border-slate-600/60 bg-slate-800/80 transition-transform duration-300"
            style={{
              transform: isOpen ? 'translateX(-72%)' : 'translateX(0%)',
            }}
          />
          <div
            className="h-full flex-1 border-l border-slate-600/60 bg-slate-800/80 transition-transform duration-300"
            style={{
              transform: isOpen ? 'translateX(72%)' : 'translateX(0%)',
            }}
          />
        </div>

        {/* Right vertical blue jamb LED */}
        <div
          className={`h-full rounded-full transition-colors ${stripClass}`}
          style={{ width: '10%', minWidth: '4px', boxShadow: stripGlow }}
        />
      </div>

      {/* Compact status label */}
      <div className="flex min-w-0 flex-1 flex-col justify-center leading-tight">
        <span
          className="font-semibold text-white truncate"
          style={{ fontSize: '18cqh' }}
        >
          {doorSideLabel}
        </span>
        <span
          className="font-medium text-sky-300 truncate uppercase tracking-wide"
          style={{ fontSize: '13cqh', marginTop: '3cqh' }}
        >
          {stateLabel}
        </span>
        <span
          className="text-slate-400 truncate"
          style={{ fontSize: '10cqh', marginTop: '3cqh' }}
        >
          Blue jamb LEDs
        </span>
      </div>
    </div>
  );
}

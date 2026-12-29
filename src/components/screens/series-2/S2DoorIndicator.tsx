'use client';

import React from 'react';
import type { DoorIndicatorProps } from '@/lib/types';

/**
 * Compact doorway schematic reflecting Siemens S700 vertical door-jamb
 * LED status strips recessed inside left and right interior door frames.
 * Real-world sequence verified via Seattle Transit Blog + YouTube REl1eCp7q0E
 * (29.77fps) & XJN98J3QLtQ (60fps, Car 222):
 * - Closed/idle: solid blue
 * - Opening: hard-blinking green (~2.0 Hz, ~0.25s ON / ~0.25s OFF)
 * - Fully open: solid green
 * - Closing: hard-blinking red (~2.0 Hz, ~0.25s ON / ~0.25s OFF; 0.47s period)
 */
export function S2DoorIndicator({
  snapshot,
  doorState,
  className = '',
}: DoorIndicatorProps) {
  const effectiveState =
    doorState ?? snapshot.doorState ?? (snapshot.doorsOpen ? 'open' : 'closed');
  const isOpen = effectiveState === 'open';
  const isOpening = effectiveState === 'opening';
  const isClosing = effectiveState === 'closing';
  const doorOpenGeometry = isOpen || isOpening;
  const doorSideLabel =
    snapshot.doorSide === 'none'
      ? 'Doors'
      : `${snapshot.doorSide.charAt(0).toUpperCase()}${snapshot.doorSide.slice(1)} Doors`;

  const stateLabel = isOpen
    ? 'Open'
    : isOpening
      ? 'Opening'
      : isClosing
        ? 'Closing'
        : 'Closed';

  const stripClass = isClosing
    ? 'animate-led-blink-2hz bg-[#ef4444]'
    : isOpening
      ? 'animate-led-blink-2hz bg-[#22c55e]'
      : isOpen
        ? 'bg-[#22c55e]'
        : 'bg-[#2563eb]';

  const stripGlow = isClosing
    ? '0 0 14px rgba(239,68,68,0.95), 0 0 26px rgba(239,68,68,0.5)'
    : isOpening || isOpen
      ? '0 0 14px rgba(34,197,94,0.95), 0 0 26px rgba(34,197,94,0.45)'
      : '0 0 10px rgba(37,99,235,0.75)';

  const stateTextClass = isClosing
    ? 'text-rose-400'
    : isOpening || isOpen
      ? 'text-emerald-400'
      : 'text-sky-300';

  const subLabel = isClosing
    ? 'Flashing red LEDs'
    : isOpening
      ? 'Flashing green LEDs'
      : isOpen
        ? 'Solid green LEDs'
        : 'Solid blue LEDs';

  return (
    <div
      className={`flex h-full w-full items-center justify-center overflow-hidden bg-[#0c1118] text-slate-200 select-none ${className}`}
      style={{ padding: '8cqh 6cqw', gap: '6cqw' }}
    >
      {/* Doorway frame schematic with 2 vertical status LED jamb strips */}
      <div
        className="relative flex h-full items-stretch justify-between rounded-[4px] border border-slate-700/80 bg-[#151c26]"
        style={{ width: '44%', minWidth: '58px', padding: '6cqh 4%' }}
        aria-label={`S700 door-jamb LED strips (${stateLabel}: ${subLabel})`}
      >
        {/* Left vertical jamb LED */}
        <div
          className={`h-full rounded-full transition-colors ${stripClass}`}
          style={{ width: '10%', minWidth: '4px', boxShadow: stripGlow }}
        />

        {/* Sliding door leaves */}
        <div className="relative mx-[6%] flex h-full flex-1 overflow-hidden rounded-[2px] bg-[#0a0e14]">
          <div
            className="h-full flex-1 border-r border-slate-600/60 bg-slate-800/80 transition-transform duration-300"
            style={{
              transform: doorOpenGeometry ? 'translateX(-72%)' : 'translateX(0%)',
            }}
          />
          <div
            className="h-full flex-1 border-l border-slate-600/60 bg-slate-800/80 transition-transform duration-300"
            style={{
              transform: doorOpenGeometry ? 'translateX(72%)' : 'translateX(0%)',
            }}
          />
        </div>

        {/* Right vertical jamb LED */}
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
          className={`font-medium truncate uppercase tracking-wide ${stateTextClass}`}
          style={{ fontSize: '13cqh', marginTop: '3cqh' }}
        >
          {stateLabel}
        </span>
        <span
          className="text-slate-400 truncate"
          style={{ fontSize: '10cqh', marginTop: '3cqh' }}
        >
          {subLabel}
        </span>
      </div>
    </div>
  );
}

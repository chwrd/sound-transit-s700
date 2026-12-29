'use client';

import React, { useCallback, useMemo } from 'react';
import type { BaseLedScreenProps } from '@/lib/types';
import {
  AMBER_LED_PALETTE,
  GLYPH_HEIGHT,
  LedMatrixCanvas,
  drawScrollingTextToBuffer,
} from '@/components/screens/shared';

function cleanStopName(name: string): string {
  return name.replace(/\s+Station$/i, '').trim();
}

/**
 * Series 2 Siemens S700 center-section side-wall amber dot-matrix LED.
 * Mounted flush above side windows (NOT a ceiling-hung interior LED strip).
 * References: led-interior-middle.jpg, wm-s700-middle-seating-48099119456.jpg
 *
 * UNVERIFIED: exact W×H LED diode pixel grid count.
 */
export function S2InteriorSideLed({
  snapshot,
  bloom = true,
  className = '',
}: BaseLedScreenProps) {
  const { primaryText, secondaryText } = useMemo(() => {
    const targetId =
      snapshot.phase === 'STOPPED_AT'
        ? snapshot.currentStopId
        : snapshot.nextStopId || snapshot.currentStopId;

    const etaMatch = snapshot.etas.find((e) => e.stopId === targetId);
    const rawName =
      etaMatch?.shortDisplayName ||
      etaMatch?.stopName ||
      snapshot.headsign;

    const clean = cleanStopName(rawName).toUpperCase();
    const doorMsg =
      snapshot.doorSide === 'left'
        ? 'DOORS OPEN LEFT'
        : snapshot.doorSide === 'right'
          ? 'DOORS OPEN RIGHT'
          : snapshot.doorSide === 'both'
            ? 'DOORS OPEN BOTH SIDES'
            : clean;

    const isDeparting =
      snapshot.phase === 'IN_TRANSIT_TO' && snapshot.progressToNextStop < 0.25;
    if (snapshot.phase === 'STOPPED_AT') {
      return { primaryText: clean, secondaryText: doorMsg };
    }
    if (snapshot.phase === 'INCOMING_AT') {
      return { primaryText: `ARRIVING: ${clean}`, secondaryText: doorMsg };
    }
    return {
      primaryText: `NEXT: ${clean}`,
      // Rider-verified (r/soundtransit) paired with automated departing PA announcement.
      // UNVERIFIED: exact display duration / scroll cadence.
      secondaryText: isDeparting ? 'TRAIN IS DEPARTING, PLEASE HOLD ON' : clean,
    };
  }, [snapshot.phase, snapshot.progressToNextStop, snapshot.currentStopId, snapshot.nextStopId, snapshot.etas, snapshot.headsign, snapshot.doorSide]);

  // UNVERIFIED: approximate visual grid dimensions (96x11) and exact alternation cadence
  const renderFrame = useCallback(
    (buffer: Uint32Array, cols: number, rows: number, tick: number) => {
      const y = Math.floor((rows - GLYPH_HEIGHT) / 2);
      const showSecondary = Math.floor(tick / 48) % 2 === 1;
      const text = showSecondary ? secondaryText : primaryText;
      drawScrollingTextToBuffer(
        buffer,
        cols,
        rows,
        text,
        y,
        AMBER_LED_PALETTE.primaryPacked,
        2,
        cols - 2,
        tick,
        1,
        20
      );
    },
    [primaryText, secondaryText]
  );

  const isDepartingHoldOn =
    secondaryText === 'TRAIN IS DEPARTING, PLEASE HOLD ON';

  return (
    <div className={`h-full w-full overflow-hidden bg-[#07080a] ${className}`}>
      <LedMatrixCanvas
        cols={96}
        rows={11}
        bloom={bloom}
        renderFrame={renderFrame}
        ticksPerSecond={12}
        ariaLabel={
          isDepartingHoldOn
            ? `Interior side-wall LED showing ${primaryText} · ${secondaryText}`
            : `Interior side-wall LED showing ${primaryText}`
        }
      />
    </div>
  );
}

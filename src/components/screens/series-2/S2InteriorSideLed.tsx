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
  const stopText = useMemo(() => {
    const targetId =
      snapshot.phase === 'STOPPED_AT'
        ? snapshot.currentStopId
        : snapshot.nextStopId || snapshot.currentStopId;

    const etaMatch = snapshot.etas.find((e) => e.stopId === targetId);
    const rawName =
      etaMatch?.shortDisplayName ||
      etaMatch?.stopName ||
      snapshot.headsign;

    return cleanStopName(rawName).toUpperCase();
  }, [snapshot.phase, snapshot.currentStopId, snapshot.nextStopId, snapshot.etas, snapshot.headsign]);

  // UNVERIFIED: approximate visual grid dimensions (96x11)
  const renderFrame = useCallback(
    (buffer: Uint32Array, cols: number, rows: number, tick: number) => {
      const y = Math.floor((rows - GLYPH_HEIGHT) / 2);
      drawScrollingTextToBuffer(
        buffer,
        cols,
        rows,
        stopText,
        y,
        AMBER_LED_PALETTE.primaryPacked,
        2,
        cols - 2,
        tick,
        1,
        20
      );
    },
    [stopText]
  );

  return (
    <div className={`h-full w-full overflow-hidden bg-[#07080a] ${className}`}>
      <LedMatrixCanvas
        cols={96}
        rows={11}
        bloom={bloom}
        renderFrame={renderFrame}
        ticksPerSecond={12}
        ariaLabel={`Interior side-wall LED showing ${stopText}`}
      />
    </div>
  );
}

'use client';

import React, { useCallback, useMemo } from 'react';
import type { BaseLedScreenProps } from '@/lib/types';
import {
  AMBER_LED_PALETTE,
  GLYPH_HEIGHT,
  LedMatrixCanvas,
  drawLineSquareToBuffer,
  drawScrollingTextToBuffer,
} from '@/components/screens/shared';

function cleanHeadsign(headsign: string): string {
  return headsign.replace(/\s+Station$/i, '').trim().toUpperCase();
}

/**
 * Series 2 Siemens S700 exterior side destination LED.
 *
 * UNVERIFIED: no crisp close-up photo saved; exact cycling/scrolling format,
 * whether a colored line block is shown on the S2 side sign, and exact W×H
 * LED pixel grid count are unconfirmed.
 */
export function S2SideLedSign({
  snapshot,
  bloom = true,
  className = '',
}: BaseLedScreenProps) {
  const destination = useMemo(
    () => cleanHeadsign(snapshot.headsign),
    [snapshot.headsign]
  );

  // UNVERIFIED: approximate visual grid dimensions (96x14) and line-square format
  const renderFrame = useCallback(
    (buffer: Uint32Array, cols: number, rows: number, tick: number) => {
      const squareSize = 12;
      const squareY = Math.floor((rows - squareSize) / 2);
      drawLineSquareToBuffer(
        buffer,
        cols,
        rows,
        snapshot.lineId,
        1,
        squareY,
        squareSize,
        squareSize
      );

      const textY = Math.floor((rows - GLYPH_HEIGHT) / 2);
      drawScrollingTextToBuffer(
        buffer,
        cols,
        rows,
        destination,
        textY,
        AMBER_LED_PALETTE.primaryPacked,
        squareSize + 4,
        cols - 2,
        tick,
        1,
        22
      );
    },
    [snapshot.lineId, destination]
  );

  return (
    <div className={`h-full w-full overflow-hidden bg-[#07080a] ${className}`}>
      <LedMatrixCanvas
        cols={96}
        rows={14}
        bloom={bloom}
        renderFrame={renderFrame}
        ticksPerSecond={12}
        ariaLabel={`Side exterior LED: ${snapshot.lineId} Line ${destination}`}
      />
    </div>
  );
}

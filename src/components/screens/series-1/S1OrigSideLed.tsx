'use client';

import React, { useCallback } from 'react';
import type { BaseLedScreenProps } from '@/lib/types';
import {
  AMBER_LED_PALETTE,
  GLYPH_HEIGHT,
  LedMatrixCanvas,
  drawScrollingTextToBuffer,
  normalizeLedText,
} from '../shared';

// UNVERIFIED: exact exterior side LED WxH pixel grid and cycling cadence not confirmed from close-up photo.
const COLS = 96;
const ROWS = 14;
const CYCLE_TICKS = 48;

export function S1OrigSideLed({
  snapshot,
  bloom = true,
  className = '',
}: BaseLedScreenProps) {
  const headsign = normalizeLedText(
    snapshot.headsign || `${snapshot.lineId} LINE`
  ).trim();
  const message = `${snapshot.lineId} LINE  ${headsign}`;

  const renderFrame = useCallback(
    (buffer: Uint32Array, cols: number, rows: number, tick: number) => {
      const y = Math.floor((rows - GLYPH_HEIGHT) / 2);
      const showCombined = Math.floor(tick / CYCLE_TICKS) % 2 === 1;
      const text = showCombined ? `${snapshot.lineId} LINE` : headsign;

      // Monochrome amber exterior side LED (no colored line bullet).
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
    [headsign, snapshot.lineId]
  );

  return (
    <div className={`h-full w-full bg-[#07080a] ${className}`}>
      <LedMatrixCanvas
        cols={COLS}
        rows={ROWS}
        bloom={bloom}
        renderFrame={renderFrame}
        ticksPerSecond={12}
        ariaLabel={`Series 1 Original side LED sign: ${message}`}
      />
    </div>
  );
}

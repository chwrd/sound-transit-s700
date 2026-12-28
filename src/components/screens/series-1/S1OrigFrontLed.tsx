'use client';

import React, { useCallback } from 'react';
import type { BaseLedScreenProps } from '@/lib/types';
import {
  AMBER_LED_PALETTE,
  GLYPH_HEIGHT,
  LedMatrixCanvas,
  drawScrollingTextToBuffer,
  drawTextToBuffer,
  measureLedText,
  normalizeLedText,
} from '../shared';

// UNVERIFIED: exact LED WxH pixel grid, font family, and official amber hex not confirmed.
const COLS = 104;
const ROWS = 14;
const ALTERNATE_TICKS = 48; // ~4s per phase at 12 ticks/s

export function S1OrigFrontLed({
  snapshot,
  bloom = true,
  className = '',
}: BaseLedScreenProps) {
  const headsign = normalizeLedText(
    snapshot.headsign || `${snapshot.lineId} LINE`
  ).trim();
  const lineLabel = `${snapshot.lineId} LINE`;

  const renderFrame = useCallback(
    (buffer: Uint32Array, cols: number, rows: number, tick: number) => {
      const y = Math.floor((rows - GLYPH_HEIGHT) / 2);
      const amber = AMBER_LED_PALETTE.primaryPacked;

      // Monochrome amber full-width display: NO colored bullet and NO vertical marker bars.
      // Alternates between scrolling destination (Jul 2025 photo) and "<LINE> LINE" (Nov 2026 photo).
      const headWidth = measureLedText(headsign, 1);
      if (headWidth > cols) {
        drawScrollingTextToBuffer(
          buffer,
          cols,
          rows,
          headsign,
          y,
          amber,
          2,
          cols - 2,
          tick,
          1,
          20
        );
        return;
      }

      const showLine =
        Math.floor(tick / ALTERNATE_TICKS) % 2 === 1 && headsign !== lineLabel;
      const text = showLine ? lineLabel : headsign;
      const textWidth = measureLedText(text, 1);
      const x = Math.max(0, Math.floor((cols - textWidth) / 2));
      drawTextToBuffer(buffer, cols, rows, text, x, y, amber, 1, 0, cols);
    },
    [headsign, lineLabel]
  );

  return (
    <div className={`h-full w-full bg-[#07080a] ${className}`}>
      <LedMatrixCanvas
        cols={COLS}
        rows={ROWS}
        bloom={bloom}
        renderFrame={renderFrame}
        ticksPerSecond={12}
        ariaLabel={`Series 1 Original front LED sign: ${headsign}`}
      />
    </div>
  );
}

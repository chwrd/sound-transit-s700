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

// Amber palette aligned with Sound Transit Line Yellow (#f5a623; physical diode color may vary).
// UNVERIFIED: exact LED WxH pixel grid and font family not published.
// Verified marquee format (YouTube lExtwx9Nxig, Cars 122A & 131B; e8mfhubD9VQ, Cars 108B & 112A):
// single continuous scrolling amber string "<FULL_HEADSIGN>   <LINE> LINE".
const COLS = 104;
const ROWS = 14;

export function S1OrigFrontLed({
  snapshot,
  bloom = true,
  className = '',
}: BaseLedScreenProps) {
  const headsign = normalizeLedText(
    snapshot.headsign || `${snapshot.lineId} LINE`
  ).trim();
  const lineLabel = `${snapshot.lineId} LINE`;
  const marqueeText =
    headsign !== lineLabel ? `${headsign}   ${lineLabel}` : headsign;

  const renderFrame = useCallback(
    (buffer: Uint32Array, cols: number, rows: number, tick: number) => {
      const y = Math.floor((rows - GLYPH_HEIGHT) / 2);
      const amber = AMBER_LED_PALETTE.primaryPacked;

      // Monochrome amber full-width display: NO colored bullet and NO vertical marker bars.
      const textWidth = measureLedText(marqueeText, 1);
      if (textWidth > cols - 2 || headsign !== lineLabel) {
        drawScrollingTextToBuffer(
          buffer,
          cols,
          rows,
          marqueeText,
          y,
          amber,
          2,
          cols - 2,
          tick,
          1,
          18
        );
        return;
      }

      const x = Math.max(0, Math.floor((cols - textWidth) / 2));
      drawTextToBuffer(buffer, cols, rows, marqueeText, x, y, amber, 1, 0, cols);
    },
    [headsign, lineLabel, marqueeText]
  );

  return (
    <div className={`h-full w-full bg-[#07080a] ${className}`}>
      <LedMatrixCanvas
        cols={COLS}
        rows={ROWS}
        bloom={bloom}
        renderFrame={renderFrame}
        ticksPerSecond={12}
        ariaLabel={`Series 1 Original front LED sign: ${marqueeText}`}
      />
    </div>
  );
}

'use client';

import React, { useCallback } from 'react';
import type { BaseLedScreenProps } from '@/lib/types';
import {
  AMBER_LED_PALETTE,
  GLYPH_HEIGHT,
  LedMatrixCanvas,
  drawLineBulletToBuffer,
  drawScrollingTextToBuffer,
  normalizeLedText,
} from '../shared';

// UNVERIFIED: visually ~16 diode rows tall in wm-s1-refurb-03.jpg; exact vendor datasheet total WxH grid not confirmed.
const COLS = 104;
const ROWS = 16;

function formatSideDestination(raw: string): string {
  return normalizeLedText(
    raw
      .replace(/^Downtown\s+/i, 'DTWN ')
      .replace(/^Lynnwood\s+City\s+Center$/i, 'LYNNWOOD')
      .replace(/^Federal\s+Way\s+Downtown$/i, 'FEDERAL WAY')
      .replace(/^International\s+District\/Chinatown/i, 'ID/CHINATOWN')
      .replace(/^Int'l\s+Dist\/Chinatown/i, 'ID/CHINATOWN')
  ).trim();
}

export function S1ESuiteSideLed({
  snapshot,
  bloom = true,
  className = '',
}: BaseLedScreenProps) {
  const destination = formatSideDestination(
    snapshot.headsign || 'SOUND TRANSIT'
  );

  const renderFrame = useCallback(
    (buffer: Uint32Array, cols: number, rows: number, tick: number) => {
      // Full-height circular RGB line bullet on the left matching wm-s1-refurb-03.jpg.
      drawLineBulletToBuffer(buffer, cols, rows, snapshot.lineId, 8, 7.5, 7.4);

      const textY = Math.floor((rows - GLYPH_HEIGHT) / 2);
      drawScrollingTextToBuffer(
        buffer,
        cols,
        rows,
        destination,
        textY,
        AMBER_LED_PALETTE.primaryPacked,
        18,
        cols - 2,
        tick,
        1,
        20
      );
    },
    [destination, snapshot.lineId]
  );

  return (
    <div className={`h-full w-full bg-[#07080a] ${className}`}>
      <LedMatrixCanvas
        cols={COLS}
        rows={ROWS}
        bloom={bloom}
        renderFrame={renderFrame}
        ticksPerSecond={12}
        ariaLabel={`Series 1 Refurbish exterior side LED sign: ${snapshot.lineId} Line ${destination}`}
      />
    </div>
  );
}

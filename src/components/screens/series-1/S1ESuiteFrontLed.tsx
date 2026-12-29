'use client';

import React, { useCallback } from 'react';
import type { BaseLedScreenProps } from '@/lib/types';
import {
  AMBER_LED_PALETTE,
  GLYPH_HEIGHT,
  LedMatrixCanvas,
  RED_LED_PALETTE,
  drawLineBulletToBuffer,
  drawScrollingTextToBuffer,
  normalizeLedText,
} from '../shared';

// Amber palette aligned with Sound Transit Line Yellow (#f5a623; physical diode color may vary).
// UNVERIFIED: exact LED WxH pixel grid and font family not published (Woojin IS America E-Suite retrofit).
// Matches Nov 2026 E-Suite front retrofit in stb-esuite-IMG_5670.jpg, st-blog-Image-41-1line.jpg, wm-s1-refurb-01.jpg.
const COLS = 112;
const ROWS = 16;

function formatESuiteHeadsign(raw: string): string {
  return normalizeLedText(
    raw
      .replace(/^Downtown\s+/i, 'DTWN ')
      .replace(/^Lynnwood\s+City\s+Center$/i, 'LYNNWOOD')
      .replace(/^Federal\s+Way\s+Downtown$/i, 'FEDERAL WAY')
      .replace(/^International\s+District\/Chinatown/i, 'ID/CHINATOWN')
      .replace(/^Int'l\s+Dist\/Chinatown/i, 'ID/CHINATOWN')
  ).trim();
}

function drawCornerDot(
  buffer: Uint32Array,
  cols: number,
  x: number,
  y: number,
  color: number
): void {
  for (let dy = 0; dy < 3; dy += 1) {
    const rowOffset = (y + dy) * cols;
    for (let dx = 0; dx < 2; dx += 1) {
      buffer[rowOffset + x + dx] = color;
    }
  }
}

export function S1ESuiteFrontLed({
  snapshot,
  bloom = true,
  className = '',
}: BaseLedScreenProps) {
  const destination = formatESuiteHeadsign(
    snapshot.headsign || 'SOUND TRANSIT'
  );
  const isLeading = snapshot.isLeadingCab !== false;

  const renderFrame = useCallback(
    (buffer: Uint32Array, cols: number, rows: number, tick: number) => {
      const markerColor = isLeading
        ? AMBER_LED_PALETTE.primaryPacked
        : RED_LED_PALETTE.primaryPacked;

      // Small dot-matrix corner marker dots (NOT tall S700 vertical marker bars).
      drawCornerDot(buffer, cols, 1, 6, markerColor);
      drawCornerDot(buffer, cols, cols - 3, 6, markerColor);

      // Circular RGB colored line-number bullet (green "1" / blue "2").
      const bulletCenterX = 12;
      const bulletCenterY = 7.5;
      drawLineBulletToBuffer(
        buffer,
        cols,
        rows,
        snapshot.lineId,
        bulletCenterX,
        bulletCenterY,
        7.0
      );

      // Uppercase amber dot-matrix destination text.
      const textY = Math.floor((rows - GLYPH_HEIGHT) / 2);
      drawScrollingTextToBuffer(
        buffer,
        cols,
        rows,
        destination,
        textY,
        AMBER_LED_PALETTE.primaryPacked,
        22,
        cols - 5,
        tick,
        1,
        20
      );
    },
    [destination, isLeading, snapshot.lineId]
  );

  return (
    <div className={`h-full w-full bg-[#07080a] ${className}`}>
      <LedMatrixCanvas
        cols={COLS}
        rows={ROWS}
        bloom={bloom}
        renderFrame={renderFrame}
        ticksPerSecond={12}
        ariaLabel={`Series 1 Refurbish front LED sign: ${snapshot.lineId} Line ${destination}`}
      />
    </div>
  );
}

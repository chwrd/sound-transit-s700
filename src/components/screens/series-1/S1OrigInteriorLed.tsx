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

// Amber palette aligned with Sound Transit Line Yellow (#f5a623; physical diode color may vary).
// UNVERIFIED: exact above-window LED WxH pixel grid not published.
// Observed displaying "SOUND TRANSIT" in wm-s1-interior-cab-door-5534256558.jpg and
// continuous scrolling "NEXT STOP ..." in YouTube e8mfhubD9VQ (Car 108A, Jan 2026).
const COLS = 112;
const ROWS = 14;

export function S1OrigInteriorLed({
  snapshot,
  bloom = true,
  className = '',
}: BaseLedScreenProps) {
  const nextStop =
    snapshot.etas[0]?.shortDisplayName ??
    snapshot.etas[0]?.stopName ??
    snapshot.headsign;

  let displayText = 'SOUND TRANSIT';
  if (snapshot.phase === 'STOPPED_AT') {
    displayText = nextStop ? `NOW: ${nextStop}` : 'SOUND TRANSIT';
  } else if (snapshot.phase === 'INCOMING_AT') {
    displayText = nextStop ? `ARRIVING: ${nextStop}` : 'SOUND TRANSIT';
  } else if (nextStop) {
    displayText = `NEXT STOP: ${nextStop}`;
  }

  const normalized = normalizeLedText(displayText).trim();

  const renderFrame = useCallback(
    (buffer: Uint32Array, cols: number, rows: number, tick: number) => {
      const y = Math.floor((rows - GLYPH_HEIGHT) / 2);
      drawScrollingTextToBuffer(
        buffer,
        cols,
        rows,
        normalized,
        y,
        AMBER_LED_PALETTE.primaryPacked,
        2,
        cols - 2,
        tick,
        1,
        24
      );
    },
    [normalized]
  );

  return (
    <div className={`h-full w-full bg-[#07080a] ${className}`}>
      <LedMatrixCanvas
        cols={COLS}
        rows={ROWS}
        bloom={bloom}
        renderFrame={renderFrame}
        ticksPerSecond={12}
        ariaLabel={`Series 1 Original interior side-wall LED: ${normalized}`}
      />
    </div>
  );
}

'use client';

import React, { useCallback } from 'react';
import type { BaseLedScreenProps } from '@/lib/types';
import {
  AMBER_LED_PALETTE,
  GLYPH_HEIGHT,
  LedMatrixCanvas,
  drawTextToBuffer,
  measureLedText,
} from '../shared';

// Amber palette aligned with Sound Transit Line Yellow (#f5a623; physical diode color may vary).
// UNVERIFIED: exact LED WxH pixel grid not published.
// Matches 2-digit windshield run number observed in wm-s1-wilburton-2line-jul2025.jpg (e.g. "32").
const COLS = 16;
const ROWS = 11;

function formatTwoDigitRun(raw?: string): string {
  const digits = (raw ?? '').replace(/\D/g, '');
  if (!digits) return '32';
  return digits.slice(-2).padStart(2, '0');
}

export function S1OrigRunNumberLed({
  snapshot,
  bloom = true,
  className = '',
}: BaseLedScreenProps) {
  const runCode = formatTwoDigitRun(snapshot.runNumber);

  const renderFrame = useCallback(
    (buffer: Uint32Array, cols: number, rows: number) => {
      const y = Math.floor((rows - GLYPH_HEIGHT) / 2);
      const width = measureLedText(runCode, 1);
      const x = Math.max(0, Math.floor((cols - width) / 2));
      drawTextToBuffer(
        buffer,
        cols,
        rows,
        runCode,
        x,
        y,
        AMBER_LED_PALETTE.primaryPacked,
        1,
        0,
        cols
      );
    },
    [runCode]
  );

  return (
    <div className={`h-full w-full bg-[#07080a] ${className}`}>
      <LedMatrixCanvas
        cols={COLS}
        rows={ROWS}
        bloom={bloom}
        renderFrame={renderFrame}
        animated={false}
        ariaLabel={`Series 1 Original windshield run number: ${runCode}`}
      />
    </div>
  );
}

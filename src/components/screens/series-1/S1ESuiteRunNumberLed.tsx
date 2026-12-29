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
// UNVERIFIED: exact LED WxH pixel grid not published (Woojin IS America E-Suite retrofit).
// Matches 3-digit windshield run number observed in stb-esuite-IMG_5670.jpg ("053") and wm-s1-refurb-01.jpg ("054").
const COLS = 23;
const ROWS = 11;

function formatThreeDigitRun(raw?: string): string {
  const digits = (raw ?? '').replace(/\D/g, '');
  if (!digits) return '054';
  return digits.slice(-3).padStart(3, '0');
}

export function S1ESuiteRunNumberLed({
  snapshot,
  bloom = true,
  className = '',
}: BaseLedScreenProps) {
  const runCode = formatThreeDigitRun(snapshot.runNumber);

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
        ariaLabel={`Series 1 Refurbish windshield run number: ${runCode}`}
      />
    </div>
  );
}

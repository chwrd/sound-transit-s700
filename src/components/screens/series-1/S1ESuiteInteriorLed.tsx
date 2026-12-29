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

// UNVERIFIED: exact above-window LED WxH pixel grid and font name not confirmed.
// Matches mixed-case / title-case amber dot-matrix station text in wm-s1-refurb-02.jpg ("Downtown Redmond").
const COLS = 112;
const ROWS = 16;

function toTitleCaseFallback(raw: string): string {
  if (/[a-z]/.test(raw)) return raw;
  return raw
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function S1ESuiteInteriorLed({
  snapshot,
  bloom = true,
  className = '',
}: BaseLedScreenProps) {
  const targetStopId =
    snapshot.phase === 'STOPPED_AT'
      ? snapshot.currentStopId
      : snapshot.nextStopId || snapshot.currentStopId;
  const targetEta =
    snapshot.etas.find((e) => e.stopId === targetStopId) ?? snapshot.etas[0];
  const stopName =
    targetEta?.shortDisplayName ?? targetEta?.stopName ?? snapshot.headsign;

  const cleanStop = normalizeLedText(
    toTitleCaseFallback(stopName || 'Sound Transit'),
    true
  ).trim();
  const displayText =
    snapshot.phase === 'INCOMING_AT'
      ? `Now arriving: ${cleanStop}`
      : snapshot.phase === 'IN_TRANSIT_TO'
        ? `Next stop: ${cleanStop}`
        : cleanStop;

  const renderFrame = useCallback(
    (buffer: Uint32Array, cols: number, rows: number, tick: number) => {
      const y = Math.floor((rows - GLYPH_HEIGHT) / 2);
      drawScrollingTextToBuffer(
        buffer,
        cols,
        rows,
        displayText,
        y,
        AMBER_LED_PALETTE.primaryPacked,
        3,
        cols - 3,
        tick,
        1,
        24,
        true
      );
    },
    [displayText]
  );

  return (
    <div className={`h-full w-full bg-[#07080a] ${className}`}>
      <LedMatrixCanvas
        cols={COLS}
        rows={ROWS}
        bloom={bloom}
        renderFrame={renderFrame}
        ticksPerSecond={12}
        ariaLabel={`Series 1 Refurbish interior wall LED: ${displayText}`}
      />
    </div>
  );
}

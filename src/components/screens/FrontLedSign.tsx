'use client';

import React, { useCallback } from 'react';
import type { FrontLedSignProps } from '@/lib/types';
import { LedMatrixCanvas, getLedPalette } from './LedMatrixCanvas';
import {
  drawLineBulletToBuffer,
  drawScrollingTextToBuffer,
  drawTextToBuffer,
  measureLedText,
  wrapLedText,
} from './ledFont';

export interface FrontLedSignComponentProps extends FrontLedSignProps {
  bloom?: boolean;
}

const COLS = 144;
const ROWS = 24;
const TEXT_MIN_X = 25;
const TEXT_MAX_X = COLS - 2;
const TEXT_WIDTH = TEXT_MAX_X - TEXT_MIN_X;

export function FrontLedSign({
  snapshot,
  colorMode,
  bloom = true,
  className = '',
}: FrontLedSignComponentProps) {
  const palette = getLedPalette(colorMode);
  const headsign = (snapshot.headsign || `${snapshot.lineId} LINE`).toUpperCase();
  const dirLabel = snapshot.direction === 'NB' ? 'NB' : 'SB';
  const lineHint = `${snapshot.lineId} LINE ${dirLabel}`;

  const renderFrame = useCallback(
    (buffer: Uint32Array, cols: number, rows: number, tick: number) => {
      // Circular Sound Transit line bullet on left side
      drawLineBulletToBuffer(buffer, cols, rows, snapshot.lineId, 11.5, 11.5, 9.6);

      const wrapped = wrapLedText(headsign, TEXT_WIDTH, 2, 1);

      if (wrapped.length >= 2) {
        // Two-line destination headsign (e.g., LYNNWOOD / CITY CENTER)
        const line1 = wrapped[0];
        const line2 = wrapped[1];
        const w1 = measureLedText(line1, 1);
        const w2 = measureLedText(line2, 1);

        if (w1 <= TEXT_WIDTH) {
          const x1 = TEXT_MIN_X + Math.floor((TEXT_WIDTH - w1) / 2);
          drawTextToBuffer(buffer, cols, rows, line1, x1, 4, palette.brightPacked, 1, TEXT_MIN_X, TEXT_MAX_X);
        } else {
          drawScrollingTextToBuffer(
            buffer,
            cols,
            rows,
            line1,
            4,
            palette.brightPacked,
            TEXT_MIN_X,
            TEXT_MAX_X,
            tick,
            1
          );
        }

        if (w2 <= TEXT_WIDTH) {
          const x2 = TEXT_MIN_X + Math.floor((TEXT_WIDTH - w2) / 2);
          drawTextToBuffer(buffer, cols, rows, line2, x2, 13, palette.primaryPacked, 1, TEXT_MIN_X, TEXT_MAX_X);
        } else {
          drawScrollingTextToBuffer(
            buffer,
            cols,
            rows,
            line2,
            13,
            palette.primaryPacked,
            TEXT_MIN_X,
            TEXT_MAX_X,
            tick,
            1
          );
        }
      } else {
        // Single-line headsign with subtle route/direction header above
        const hintW = measureLedText(lineHint, 1);
        const hintX = TEXT_MIN_X + Math.floor((TEXT_WIDTH - hintW) / 2);
        drawTextToBuffer(buffer, cols, rows, lineHint, hintX, 4, palette.dimPacked, 1, TEXT_MIN_X, TEXT_MAX_X);

        drawScrollingTextToBuffer(
          buffer,
          cols,
          rows,
          headsign,
          13,
          palette.brightPacked,
          TEXT_MIN_X,
          TEXT_MAX_X,
          tick,
          1
        );
      }
    },
    [snapshot.lineId, headsign, lineHint, palette]
  );

  return (
    <LedMatrixCanvas
      cols={COLS}
      rows={ROWS}
      colorMode={colorMode}
      bloom={bloom}
      renderFrame={renderFrame}
      ticksPerSecond={14}
      className={className}
      ariaLabel={`Front LED sign: ${snapshot.lineId} Line to ${snapshot.headsign}`}
    />
  );
}

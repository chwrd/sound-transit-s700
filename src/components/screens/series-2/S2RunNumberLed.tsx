'use client';

import React, { useCallback, useMemo } from 'react';
import type { BaseLedScreenProps } from '@/lib/types';
import {
  AMBER_LED_PALETTE,
  GLYPH_HEIGHT,
  LedMatrixCanvas,
  drawTextToBuffer,
  measureLedText,
} from '@/components/screens/shared';

/**
 * Series 2 Siemens S700 lower-right windshield 3-digit amber run-number LED.
 * References: wm-s700-wilburton-2line-jul2025.jpg (036),
 * stb-s700-237b-front-2line-IMG_8107.jpeg (034)
 *
 * UNVERIFIED: exact W×H LED pixel grid count.
 */
export function S2RunNumberLed({
  snapshot,
  bloom = true,
  className = '',
}: BaseLedScreenProps) {
  const digits = useMemo(() => {
    const raw = (snapshot.runNumber ?? '').replace(/\D/g, '');
    if (!raw) return '000';
    return raw.slice(-3).padStart(3, '0');
  }, [snapshot.runNumber]);

  // UNVERIFIED: approximate visual grid dimensions (21x11)
  const renderFrame = useCallback(
    (buffer: Uint32Array, cols: number, rows: number) => {
      const textWidth = measureLedText(digits, 1);
      const x = Math.floor((cols - textWidth) / 2);
      const y = Math.floor((rows - GLYPH_HEIGHT) / 2);
      drawTextToBuffer(
        buffer,
        cols,
        rows,
        digits,
        x,
        y,
        AMBER_LED_PALETTE.primaryPacked,
        1
      );
    },
    [digits]
  );

  return (
    <div className={`h-full w-full overflow-hidden bg-[#07080a] ${className}`}>
      <LedMatrixCanvas
        cols={21}
        rows={11}
        bloom={bloom}
        renderFrame={renderFrame}
        animated={false}
        ariaLabel={`Run number LED showing ${digits}`}
      />
    </div>
  );
}

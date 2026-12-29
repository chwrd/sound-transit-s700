'use client';

import React, { useCallback, useMemo } from 'react';
import type { BaseLedScreenProps } from '@/lib/types';
import {
  AMBER_LED_PALETTE,
  GLYPH_HEIGHT,
  LedMatrixCanvas,
  RED_LED_PALETTE,
  drawLineSquareToBuffer,
  drawScrollingTextToBuffer,
} from '@/components/screens/shared';

function cleanHeadsign(headsign: string): string {
  const base = headsign.replace(/\s+Station$/i, '').trim();
  const upper = base.toUpperCase();
  if (upper === 'FEDERAL WAY DOWNTOWN') return 'FEDERAL WAY';
  if (upper === 'DOWNTOWN REDMOND') return 'DTWN REDMOND';
  if (upper === 'LYNNWOOD CITY CENTER') return 'LYNNWOOD';
  if (upper === 'INTERNATIONAL DISTRICT/CHINATOWN') return 'ID/CHINATOWN';
  return upper;
}

/**
 * Series 2 Siemens S700 front/rear exterior brow LED with vertical marker bars.
 * References: sound-transit-siemens-s700-roosevelt-station-seattle-wa-12-v0-5e9wvjihllbg1.webp (1 Line),
 * wm-s700-wilburton-2line-jul2025.jpg, stb-s700-237b-front-2line-IMG_8107.jpeg,
 * wm-s700-symphony-2line.jpg, wm-s70-front-48099119661.jpg
 *
 * UNVERIFIED: exact W×H LED pixel grid count.
 */
export function S2FrontLedSign({
  snapshot,
  bloom = true,
  className = '',
}: BaseLedScreenProps) {
  const isLeading = snapshot.isLeadingCab !== false;
  const markerColor = isLeading
    ? AMBER_LED_PALETTE.primary
    : RED_LED_PALETTE.primary;
  const markerGlow = isLeading
    ? '0 0 10px rgba(245,166,35,0.75), 0 0 22px rgba(245,166,35,0.35)'
    : '0 0 10px rgba(239,68,68,0.8), 0 0 22px rgba(239,68,68,0.38)';

  const destination = useMemo(
    () => cleanHeadsign(snapshot.headsign),
    [snapshot.headsign]
  );

  // UNVERIFIED: approximate visual grid dimensions (112x16)
  const renderFrame = useCallback(
    (buffer: Uint32Array, cols: number, rows: number, tick: number) => {
      const squareSize = 14;
      const squareY = Math.floor((rows - squareSize) / 2);
      drawLineSquareToBuffer(
        buffer,
        cols,
        rows,
        snapshot.lineId,
        1,
        squareY,
        squareSize,
        squareSize
      );

      const textY = Math.floor((rows - GLYPH_HEIGHT) / 2);
      drawScrollingTextToBuffer(
        buffer,
        cols,
        rows,
        destination,
        textY,
        AMBER_LED_PALETTE.primaryPacked,
        squareSize + 4,
        cols - 2,
        tick,
        1,
        24
      );
    },
    [snapshot.lineId, destination]
  );

  return (
    <div
      className={`flex h-full w-full items-stretch justify-between overflow-hidden bg-[#07080a] ${className}`}
      style={{ padding: '6cqh 2.2cqw', gap: '2.4cqw' }}
    >
      {/* Left vertical marker bar */}
      <div
        aria-label={isLeading ? 'Leading cab amber marker light' : 'Rear cab red marker light'}
        className="shrink-0 rounded-[2px]"
        style={{
          width: '3.2cqw',
          backgroundColor: markerColor,
          boxShadow: bloom ? markerGlow : 'none',
        }}
      />

      {/* Main dot-matrix destination panel */}
      <div className="min-w-0 flex-1 overflow-hidden">
        <LedMatrixCanvas
          cols={112}
          rows={16}
          bloom={bloom}
          renderFrame={renderFrame}
          ticksPerSecond={13}
          ariaLabel={`Front LED sign: ${snapshot.lineId} Line ${destination}`}
        />
      </div>

      {/* Right vertical marker bar */}
      <div
        aria-hidden="true"
        className="shrink-0 rounded-[2px]"
        style={{
          width: '3.2cqw',
          backgroundColor: markerColor,
          boxShadow: bloom ? markerGlow : 'none',
        }}
      />
    </div>
  );
}

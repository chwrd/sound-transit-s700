'use client';

import React, { useCallback } from 'react';
import type { SideLedSignProps, TrainSnapshot } from '@/lib/types';
import { LedMatrixCanvas, getLedPalette } from './LedMatrixCanvas';
import { drawLineBulletToBuffer, drawScrollingTextToBuffer } from './ledFont';

export interface SideLedSignComponentProps extends SideLedSignProps {
  bloom?: boolean;
}

const COLS = 192;
const ROWS = 16;
const TEXT_MIN_X = 18;
const TEXT_MAX_X = COLS - 2;

function resolveStationLabel(snapshot: TrainSnapshot, stopId: string): string {
  const match = snapshot.etas.find((entry) => entry.stopId === stopId);
  if (match) {
    return (match.shortDisplayName || match.stopName).toUpperCase();
  }
  return stopId.replace(/^40_/, 'STA ').toUpperCase();
}

export function SideLedSign({
  snapshot,
  colorMode,
  bloom = true,
  className = '',
}: SideLedSignComponentProps) {
  const palette = getLedPalette(colorMode);
  const headsign = (snapshot.headsign || `${snapshot.lineId} LINE`).toUpperCase();

  let subText: string;
  if (snapshot.phase === 'STOPPED_AT') {
    subText = `AT: ${resolveStationLabel(snapshot, snapshot.currentStopId)}`;
  } else if (snapshot.phase === 'INCOMING_AT') {
    subText = `ARRIVING: ${resolveStationLabel(snapshot, snapshot.nextStopId)}`;
  } else {
    subText = `NEXT: ${resolveStationLabel(snapshot, snapshot.nextStopId)}`;
  }

  const renderFrame = useCallback(
    (buffer: Uint32Array, cols: number, rows: number, tick: number) => {
      // Circular Sound Transit line bullet on left edge
      drawLineBulletToBuffer(buffer, cols, rows, snapshot.lineId, 7.5, 7.5, 6.9);

      // Top row: Destination headsign
      drawScrollingTextToBuffer(
        buffer,
        cols,
        rows,
        headsign,
        1,
        palette.brightPacked,
        TEXT_MIN_X,
        TEXT_MAX_X,
        tick,
        1
      );

      // Bottom row: Phase-aware next/current station
      drawScrollingTextToBuffer(
        buffer,
        cols,
        rows,
        subText,
        9,
        palette.primaryPacked,
        TEXT_MIN_X,
        TEXT_MAX_X,
        tick,
        1
      );
    },
    [snapshot.lineId, headsign, subText, palette]
  );

  return (
    <LedMatrixCanvas
      cols={COLS}
      rows={ROWS}
      colorMode={colorMode}
      bloom={bloom}
      renderFrame={renderFrame}
      ticksPerSecond={15}
      className={className}
      ariaLabel={`Side LED sign: ${snapshot.lineId} Line ${headsign} - ${subText}`}
    />
  );
}

'use client';

import React, { useCallback } from 'react';
import type { InteriorLedStripProps, TrainSnapshot } from '@/lib/types';
import { LedMatrixCanvas, getLedPalette } from './LedMatrixCanvas';
import {
  ALERT_COLORS,
  drawLineBulletToBuffer,
  drawScrollingTextToBuffer,
  hexToPackedRgb,
} from './ledFont';

export interface InteriorLedStripComponentProps extends InteriorLedStripProps {
  bloom?: boolean;
}

const COLS = 256;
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

function getDoorMessage(snapshot: TrainSnapshot): string {
  if (snapshot.doorSide === 'left') return '◂ DOORS OPEN LEFT';
  if (snapshot.doorSide === 'right') return 'DOORS OPEN RIGHT ▸';
  if (snapshot.doorSide === 'both') return '◂ DOORS OPEN BOTH SIDES ▸';
  return `${snapshot.lineId} LINE TO ${snapshot.headsign.toUpperCase()}`;
}

export function InteriorLedStrip({
  snapshot,
  colorMode,
  bloom = true,
  className = '',
}: InteriorLedStripComponentProps) {
  const palette = getLedPalette(colorMode);

  let topMessage: string;
  if (snapshot.phase === 'STOPPED_AT') {
    topMessage = `THIS STATION IS ${resolveStationLabel(snapshot, snapshot.currentStopId)}`;
  } else if (snapshot.phase === 'INCOMING_AT') {
    topMessage = `NOW APPROACHING ${resolveStationLabel(snapshot, snapshot.nextStopId)}`;
  } else {
    topMessage = `NEXT STATION: ${resolveStationLabel(snapshot, snapshot.nextStopId)}`;
  }

  const activeAlert = snapshot.alerts[0] ?? null;
  const bottomMessage = activeAlert
    ? `ALERT: ${activeAlert.header.toUpperCase()}`
    : getDoorMessage(snapshot);

  const alertPacked = activeAlert
    ? hexToPackedRgb(ALERT_COLORS[activeAlert.severity])
    : null;

  const isDoorHighlight =
    !activeAlert &&
    snapshot.doorSide !== 'none' &&
    (snapshot.doorsOpen || snapshot.phase === 'INCOMING_AT' || snapshot.phase === 'STOPPED_AT');

  const renderFrame = useCallback(
    (buffer: Uint32Array, cols: number, rows: number, tick: number) => {
      // Circular Sound Transit line bullet on left edge
      drawLineBulletToBuffer(buffer, cols, rows, snapshot.lineId, 7.5, 7.5, 6.9);

      // Top row: Phase-aware station announcement
      drawScrollingTextToBuffer(
        buffer,
        cols,
        rows,
        topMessage,
        1,
        palette.brightPacked,
        TEXT_MIN_X,
        TEXT_MAX_X,
        tick,
        1
      );

      // Bottom row: Alert banner OR door-side announcement OR line destination
      const bottomColor = alertPacked
        ? alertPacked
        : isDoorHighlight
          ? palette.brightPacked
          : palette.primaryPacked;

      // Subtle pulse on alert or open-door emphasis (every ~12 ticks)
      const hideForBlink = Boolean(alertPacked) && tick % 24 >= 20;
      if (!hideForBlink) {
        drawScrollingTextToBuffer(
          buffer,
          cols,
          rows,
          bottomMessage,
          9,
          bottomColor,
          TEXT_MIN_X,
          TEXT_MAX_X,
          tick,
          1
        );
      }
    },
    [snapshot.lineId, topMessage, bottomMessage, alertPacked, isDoorHighlight, palette]
  );

  return (
    <LedMatrixCanvas
      cols={COLS}
      rows={ROWS}
      colorMode={colorMode}
      bloom={bloom}
      renderFrame={renderFrame}
      ticksPerSecond={16}
      className={className}
      ariaLabel={`Interior LED strip: ${topMessage}. ${bottomMessage}`}
    />
  );
}

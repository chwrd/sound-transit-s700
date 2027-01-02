'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { BaseLedScreenProps } from '@/lib/types';
import {
  S2_LED_CELL_DIAMETER_RATIO,
  S2_LED_COLORS,
  S2_LED_COLS,
  S2_LED_ROWS,
  formatS2InteriorStationName,
} from './s2InteriorLedFont';
import {
  S2_LED_BUFFER_SIZE,
  createInitialS2LedState,
  getS2LedTextForState,
  reconcileS2LedInput,
  renderS2LedFrame,
  type S2LedInput,
  type S2LedMachineState,
  advanceS2LedState,
} from './s2InteriorLedController';

// Offscreen rendering scale (exact 7:1 -> 1120x160).
const CELL_PITCH = 10;
const CANVAS_WIDTH = S2_LED_COLS * CELL_PITCH;
const CANVAS_HEIGHT = S2_LED_ROWS * CELL_PITCH;
const LENS_RADIUS = CELL_PITCH * (S2_LED_CELL_DIAMETER_RATIO / 2); // 0.30 * pitch
const HIGHLIGHT_RADIUS = LENS_RADIUS * 0.45;
const HALO_RADIUS = CELL_PITCH * S2_LED_COLORS.bloomRadiusCells;

function buildInputFromSnapshot(snapshot: BaseLedScreenProps['snapshot']): S2LedInput {
  const targetId =
    snapshot.phase === 'STOPPED_AT'
      ? snapshot.currentStopId
      : snapshot.nextStopId || snapshot.currentStopId;

  const etaMatch = snapshot.etas.find((e) => e.stopId === targetId);
  const rawStationName =
    etaMatch?.stopName ||
    etaMatch?.shortDisplayName ||
    snapshot.headsign;

  return {
    trainId: snapshot.id,
    phase: snapshot.phase,
    lineId: snapshot.lineId,
    stopId: targetId,
    stopIndex: snapshot.currentStopIndex,
    stationName: rawStationName,
    terminusName: snapshot.headsign,
    isSimulated: snapshot.isSimulated,
  };
}

/**
 * Series 2 Siemens S700 center-section side-wall amber dot-matrix LED (`112 x 16`, `7:1`).
 * Implements Sound Transit Link S700 Interior LED Display Specification v3.0:
 * - Verified `112x16` seamless monochrome 1-bit amber LED matrix, circular diffused lenses (~0.60 fill).
 * - Verified fixed `r12` baseline, 36 glyph bitmaps + space, `16.0 ms/px` (62.5 px/s) scroll speed.
 * - Verified event-driven state machine (static centered station name -> "Now entering:" ->
 *   "{LINE} to:" -> "Train is departing. Please hold on.") with HARD_CUT static->scroll and
 *   FINISH_THEN_PAUSE on scroll transitions.
 * - UNVERIFIED: calibrated surface hex palette (#FF9E1B, #C8C6BE, #3A3A38, #26282A) and
 *   synthesized glyphs/abbreviations outside the verified recording set.
 */
export function S2InteriorSideLed({
  snapshot,
  bloom = true,
  className = '',
}: BaseLedScreenProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const machineRef = useRef<S2LedMachineState | null>(null);
  const inputRef = useRef<S2LedInput | null>(null);
  const timestampRef = useRef<string>(snapshot.timestamp);

  const input = useMemo(() => buildInputFromSnapshot(snapshot), [snapshot]);

  // Initial deterministic aria label (no SSR Date.now() / Math.random()).
  const stationDisplay = useMemo(
    () => formatS2InteriorStationName(input.stationName),
    [input.stationName],
  );
  const derivedLabel =
    snapshot.phase === 'IN_TRANSIT_TO'
      ? `Interior side-wall LED showing ${stationDisplay}`
      : `Interior side-wall LED showing Now entering: ${stationDisplay}`;
  const labelKey = `${input.trainId}|${input.phase}|${input.stopId}`;
  const [liveLabelState, setLiveLabelState] = useState<{
    key: string;
    label: string;
  } | null>(null);
  const lastLabelRef = useRef<string>(derivedLabel);
  const activeLabelKeyRef = useRef<string>(labelKey);

  // Reconcile snapshot changes into the running state machine immediately.
  useEffect(() => {
    inputRef.current = input;
    timestampRef.current = snapshot.timestamp;
    activeLabelKeyRef.current = labelKey;
    if (!machineRef.current) {
      machineRef.current = createInitialS2LedState(input);
    } else {
      machineRef.current = reconcileS2LedInput(machineRef.current, input);
    }
  }, [input, snapshot.timestamp, labelKey]);

  // Dedicated 112x16 canvas renderer with daytime diffused pale unlit lenses.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    // Pre-render matte dark matrix face + pale circular unlit diffused LED lenses.
    const faceCanvas = document.createElement('canvas');
    faceCanvas.width = CANVAS_WIDTH;
    faceCanvas.height = CANVAS_HEIGHT;
    const fCtx = faceCanvas.getContext('2d', { alpha: false });
    if (fCtx) {
      fCtx.fillStyle = S2_LED_COLORS.matrixFace;
      fCtx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

      fCtx.fillStyle = S2_LED_COLORS.unlitLens;
      fCtx.beginPath();
      for (let row = 0; row < S2_LED_ROWS; row += 1) {
        const cy = row * CELL_PITCH + CELL_PITCH * 0.5;
        for (let col = 0; col < S2_LED_COLS; col += 1) {
          const cx = col * CELL_PITCH + CELL_PITCH * 0.5;
          fCtx.moveTo(cx + LENS_RADIUS, cy);
          fCtx.arc(cx, cy, LENS_RADIUS, 0, Math.PI * 2);
        }
      }
      fCtx.fill();
    }

    // Pre-render one radial amber bloom halo sprite for fast 60 Hz blitting.
    const haloSize = Math.ceil(HALO_RADIUS * 2);
    const haloCanvas = document.createElement('canvas');
    haloCanvas.width = haloSize;
    haloCanvas.height = haloSize;
    const hCtx = haloCanvas.getContext('2d');
    if (hCtx && bloom) {
      const center = haloSize / 2;
      const grad = hCtx.createRadialGradient(
        center,
        center,
        LENS_RADIUS * 0.4,
        center,
        center,
        HALO_RADIUS,
      );
      grad.addColorStop(0, 'rgba(255, 158, 27, 0.34)');
      grad.addColorStop(1, 'rgba(255, 158, 27, 0)');
      hCtx.fillStyle = grad;
      hCtx.fillRect(0, 0, haloSize, haloSize);
    }

    const framebuffer = new Uint8Array(S2_LED_BUFFER_SIZE);

    if (!machineRef.current && inputRef.current) {
      machineRef.current = createInitialS2LedState(inputRef.current);
    }

    const drawBuffer = (machine: S2LedMachineState) => {
      renderS2LedFrame(framebuffer, machine);
      ctx.drawImage(faceCanvas, 0, 0);

      let hasLit = false;
      for (let i = 0; i < framebuffer.length; i += 1) {
        if (framebuffer[i]) {
          hasLit = true;
          break;
        }
      }
      if (!hasLit) return;

      // Soft emulator-only amber bloom spilling onto adjacent pale unlit lenses.
      if (bloom) {
        const halfHalo = haloSize / 2;
        for (let row = 0; row < S2_LED_ROWS; row += 1) {
          const rowOffset = row * S2_LED_COLS;
          const cy = row * CELL_PITCH + CELL_PITCH * 0.5;
          for (let col = 0; col < S2_LED_COLS; col += 1) {
            if (!framebuffer[rowOffset + col]) continue;
            const cx = col * CELL_PITCH + CELL_PITCH * 0.5;
            ctx.drawImage(haloCanvas, cx - halfHalo, cy - halfHalo);
          }
        }
      }

      // Solid 1-bit lit amber circular lenses (no grayscale, no fade).
      ctx.fillStyle = S2_LED_COLORS.lit;
      ctx.beginPath();
      for (let row = 0; row < S2_LED_ROWS; row += 1) {
        const rowOffset = row * S2_LED_COLS;
        const cy = row * CELL_PITCH + CELL_PITCH * 0.5;
        for (let col = 0; col < S2_LED_COLS; col += 1) {
          if (!framebuffer[rowOffset + col]) continue;
          const cx = col * CELL_PITCH + CELL_PITCH * 0.5;
          ctx.moveTo(cx + LENS_RADIUS, cy);
          ctx.arc(cx, cy, LENS_RADIUS, 0, Math.PI * 2);
        }
      }
      ctx.fill();

      // Subtle inner diffused lens highlight.
      ctx.fillStyle = 'rgba(255, 228, 163, 0.55)';
      ctx.beginPath();
      for (let row = 0; row < S2_LED_ROWS; row += 1) {
        const rowOffset = row * S2_LED_COLS;
        const cy = row * CELL_PITCH + CELL_PITCH * 0.5 - 0.35;
        for (let col = 0; col < S2_LED_COLS; col += 1) {
          if (!framebuffer[rowOffset + col]) continue;
          const cx = col * CELL_PITCH + CELL_PITCH * 0.5 - 0.3;
          ctx.moveTo(cx + HIGHLIGHT_RADIUS, cy);
          ctx.arc(cx, cy, HIGHLIGHT_RADIUS, 0, Math.PI * 2);
        }
      }
      ctx.fill();
    };

    const updateAria = (machine: S2LedMachineState) => {
      const text = machine.forceBlank || machine.inInterPassBlank
        ? ''
        : getS2LedTextForState(machine);
      const nextLabel = text
        ? `Interior side-wall LED showing ${text}`
        : 'Interior side-wall LED blank';
      if (nextLabel !== lastLabelRef.current) {
        lastLabelRef.current = nextLabel;
        setLiveLabelState({ key: activeLabelKeyRef.current, label: nextLabel });
      }
    };

    // Draw initial frame synchronously
    if (machineRef.current) {
      drawBuffer(machineRef.current);
      updateAria(machineRef.current);
    }

    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dtMs = Math.min(250, Math.max(0, now - lastTime));
      lastTime = now;

      if (machineRef.current) {
        const curInput = inputRef.current;
        if (curInput && !curInput.isSimulated) {
          const parsedTs = Date.parse(timestampRef.current);
          if (Number.isFinite(parsedTs)) {
            const feedAgeMs = Math.max(0, Date.now() - parsedTs);
            if (feedAgeMs > 90_000) {
              machineRef.current = reconcileS2LedInput(machineRef.current, {
                ...curInput,
                feedAgeMs,
              });
            }
          }
        }
        machineRef.current = advanceS2LedState(machineRef.current, dtMs);
        drawBuffer(machineRef.current);
        updateAria(machineRef.current);
      }

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [bloom]);

  const ariaLabel =
    liveLabelState && liveLabelState.key === labelKey
      ? liveLabelState.label
      : derivedLabel;

  return (
    <div
      className={`relative flex h-full w-full items-center justify-center overflow-hidden ${className}`}
      style={{
        backgroundColor: S2_LED_COLORS.bezel,
        boxShadow: 'inset 0 0 0 2px #141517, inset 0 2px 6px rgba(0, 0, 0, 0.75)',
      }}
    >
      <canvas
        ref={canvasRef}
        width={CANVAS_WIDTH}
        height={CANVAS_HEIGHT}
        role="img"
        aria-label={ariaLabel}
        className="h-full w-full object-contain"
      />
    </div>
  );
}

'use client';

import React, { useEffect, useRef } from 'react';
import { LED_LIT_MASK } from './ledFont';

export interface LedColorPalette {
  primary: string;
  bright: string;
  dim: string;
  primaryPacked: number;
  brightPacked: number;
  dimPacked: number;
}

export const AMBER_LED_PALETTE: LedColorPalette = {
  primary: '#f5a623', // Aligned with Sound Transit official Line Yellow
  bright: '#ffd166',
  dim: '#c97810',
  primaryPacked: LED_LIT_MASK | 0xf5a623,
  brightPacked: LED_LIT_MASK | 0xffd166,
  dimPacked: LED_LIT_MASK | 0xc97810,
};

export const RED_LED_PALETTE: LedColorPalette = {
  primary: '#ef4444',
  bright: '#f87171',
  dim: '#991b1b',
  primaryPacked: LED_LIT_MASK | 0xef4444,
  brightPacked: LED_LIT_MASK | 0xf87171,
  dimPacked: LED_LIT_MASK | 0x991b1b,
};

export interface LedMatrixCanvasProps {
  cols: number;
  rows: number;
  bloom?: boolean;
  /** Draws into the reusable Uint32Array buffer (0 = unlit, LED_LIT_MASK | 0xRRGGBB = lit). */
  renderFrame: (buffer: Uint32Array, cols: number, rows: number, tick: number) => void;
  /** Scroll ticks per second (integer column stepping happens in renderFrame). */
  ticksPerSecond?: number;
  animated?: boolean;
  className?: string;
  ariaLabel?: string;
}

const CELL_PITCH = 8;
const SOCKET_RADIUS = 2.6;
const LIT_RADIUS = 2.65;
const HALO_RADIUS = 4.1;
const SPECULAR_RADIUS = 1.05;

function packedToRgbString(packed: number, alpha = 1): string {
  const r = (packed >> 16) & 0xff;
  const g = (packed >> 8) & 0xff;
  const b = packed & 0xff;
  if (alpha < 1) {
    return `rgba(${r},${g},${b},${alpha})`;
  }
  return `rgb(${r},${g},${b})`;
}

export function LedMatrixCanvas({
  cols,
  rows,
  bloom = true,
  renderFrame,
  ticksPerSecond = 14,
  animated = true,
  className = '',
  ariaLabel = 'LED dot-matrix display',
}: LedMatrixCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderFrameRef = useRef(renderFrame);
  const redrawRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    renderFrameRef.current = renderFrame;
    redrawRef.current?.();
  }, [renderFrame]);

  const width = cols * CELL_PITCH;
  const height = rows * CELL_PITCH;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    // Pre-render recessed dark circular LED sockets once per geometry change.
    const socketCanvas = document.createElement('canvas');
    socketCanvas.width = width;
    socketCanvas.height = height;
    const sCtx = socketCanvas.getContext('2d', { alpha: false });
    if (sCtx) {
      sCtx.fillStyle = '#07080a';
      sCtx.fillRect(0, 0, width, height);

      sCtx.fillStyle = '#0c0e12';
      for (let row = 0; row < rows; row += 1) {
        sCtx.fillRect(0, row * CELL_PITCH, width, CELL_PITCH - 1);
      }

      sCtx.fillStyle = '#171a20';
      for (let row = 0; row < rows; row += 1) {
        const cy = row * CELL_PITCH + CELL_PITCH * 0.5;
        for (let col = 0; col < cols; col += 1) {
          const cx = col * CELL_PITCH + CELL_PITCH * 0.5;
          sCtx.beginPath();
          sCtx.arc(cx, cy, SOCKET_RADIUS, 0, Math.PI * 2);
          sCtx.fill();
        }
      }

      sCtx.fillStyle = '#1f232b';
      for (let row = 0; row < rows; row += 1) {
        const cy = row * CELL_PITCH + CELL_PITCH * 0.5 - 0.35;
        for (let col = 0; col < cols; col += 1) {
          const cx = col * CELL_PITCH + CELL_PITCH * 0.5 - 0.25;
          sCtx.beginPath();
          sCtx.arc(cx, cy, 0.9, 0, Math.PI * 2);
          sCtx.fill();
        }
      }
    }

    const buffer = new Uint32Array(cols * rows);
    const haloBuckets = new Map<number, number[]>();
    const coreBuckets = new Map<number, number[]>();
    let lastDrawnTick = -1;
    let rafId = 0;
    const startTime = performance.now();

    const drawMatrix = (tick: number) => {
      buffer.fill(0);
      renderFrameRef.current(buffer, cols, rows, tick);

      ctx.drawImage(socketCanvas, 0, 0);

      haloBuckets.clear();
      coreBuckets.clear();

      for (let row = 0; row < rows; row += 1) {
        const rowOffset = row * cols;
        for (let col = 0; col < cols; col += 1) {
          const value = buffer[rowOffset + col];
          if ((value & LED_LIT_MASK) === 0) continue;
          const rgb = value & 0xffffff;
          let list = coreBuckets.get(rgb);
          if (!list) {
            list = [];
            coreBuckets.set(rgb, list);
            if (bloom) haloBuckets.set(rgb, list);
          }
          list.push(col, row);
        }
      }

      if (bloom && haloBuckets.size > 0) {
        haloBuckets.forEach((coords, rgb) => {
          ctx.fillStyle = packedToRgbString(rgb, 0.22);
          ctx.beginPath();
          for (let i = 0; i < coords.length; i += 2) {
            const cx = coords[i] * CELL_PITCH + CELL_PITCH * 0.5;
            const cy = coords[i + 1] * CELL_PITCH + CELL_PITCH * 0.5;
            ctx.moveTo(cx + HALO_RADIUS, cy);
            ctx.arc(cx, cy, HALO_RADIUS, 0, Math.PI * 2);
          }
          ctx.fill();
        });
      }

      coreBuckets.forEach((coords, rgb) => {
        ctx.fillStyle = packedToRgbString(rgb, 1);
        ctx.beginPath();
        for (let i = 0; i < coords.length; i += 2) {
          const cx = coords[i] * CELL_PITCH + CELL_PITCH * 0.5;
          const cy = coords[i + 1] * CELL_PITCH + CELL_PITCH * 0.5;
          ctx.moveTo(cx + LIT_RADIUS, cy);
          ctx.arc(cx, cy, LIT_RADIUS, 0, Math.PI * 2);
        }
        ctx.fill();
      });

      if (coreBuckets.size > 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.beginPath();
        coreBuckets.forEach((coords) => {
          for (let i = 0; i < coords.length; i += 2) {
            const cx = coords[i] * CELL_PITCH + CELL_PITCH * 0.5 - 0.35;
            const cy = coords[i + 1] * CELL_PITCH + CELL_PITCH * 0.5 - 0.35;
            ctx.moveTo(cx + SPECULAR_RADIUS, cy);
            ctx.arc(cx, cy, SPECULAR_RADIUS, 0, Math.PI * 2);
          }
        });
        ctx.fill();
      }
    };

    // Initial deterministic frame (tick 0) avoids SSR/hydration mismatch.
    drawMatrix(0);
    lastDrawnTick = 0;
    redrawRef.current = () => {
      drawMatrix(Math.max(0, lastDrawnTick));
    };

    if (!animated) {
      return () => {
        redrawRef.current = null;
      };
    }

    const step = (now: number) => {
      const elapsedSec = (now - startTime) / 1000;
      const tick = Math.floor(elapsedSec * ticksPerSecond);
      if (tick !== lastDrawnTick) {
        drawMatrix(tick);
        lastDrawnTick = tick;
      }
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      redrawRef.current = null;
      window.cancelAnimationFrame(rafId);
    };
  }, [cols, rows, width, height, bloom, ticksPerSecond, animated]);

  return (
    <div
      className={`relative flex h-full w-full items-center justify-center overflow-hidden bg-[#07080a] ${className}`}
    >
      <canvas
        ref={canvasRef}
        width={width}
        height={height}
        role="img"
        aria-label={ariaLabel}
        style={{ imageRendering: 'pixelated' }}
        className="h-full w-full object-contain"
      />
    </div>
  );
}

'use client';

import React, { useEffect, useRef } from 'react';
import type { LedColorMode } from '@/lib/types';
import { LED_LIT_MASK } from './ledFont';

export interface LedColorPalette {
  primary: string;
  bright: string;
  dim: string;
  primaryPacked: number;
  brightPacked: number;
  dimPacked: number;
}

export function getLedPalette(colorMode: LedColorMode): LedColorPalette {
  if (colorMode === 'white') {
    return {
      primary: '#edf3fa',
      bright: '#ffffff',
      dim: '#9fb2c7',
      primaryPacked: LED_LIT_MASK | 0xedf3fa,
      brightPacked: LED_LIT_MASK | 0xffffff,
      dimPacked: LED_LIT_MASK | 0x9fb2c7,
    };
  }
  return {
    primary: '#ffaa1d',
    bright: '#ffd166',
    dim: '#c97810',
    primaryPacked: LED_LIT_MASK | 0xffaa1d,
    brightPacked: LED_LIT_MASK | 0xffd166,
    dimPacked: LED_LIT_MASK | 0xc97810,
  };
}

export interface LedMatrixCanvasProps {
  cols: number;
  rows: number;
  colorMode: LedColorMode;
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
  colorMode,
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

    // Pre-render the dark LED louver background and dim unlit circular sockets once.
    const socketCanvas = document.createElement('canvas');
    socketCanvas.width = width;
    socketCanvas.height = height;
    const sCtx = socketCanvas.getContext('2d', { alpha: false });
    if (sCtx) {
      sCtx.fillStyle = '#07080a';
      sCtx.fillRect(0, 0, width, height);

      // Subtle dark horizontal PCB bezel lines between LED rows
      sCtx.fillStyle = '#0c0e12';
      for (let row = 0; row < rows; row += 1) {
        sCtx.fillRect(0, row * CELL_PITCH, width, CELL_PITCH - 1);
      }

      // Recessed circular unlit LED diodes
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

      // Subtle inner unlit lens highlight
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

      // Pass 1: subtle LED bloom halo (batched per color for performance)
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

      // Pass 2: crisp lit circular diodes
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

      // Pass 3: subtle hot specular center on lit diodes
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

    // Draw initial deterministic frame (tick 0) immediately.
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
  }, [cols, rows, width, height, bloom, colorMode, ticksPerSecond, animated]);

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

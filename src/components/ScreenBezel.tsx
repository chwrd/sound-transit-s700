'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';

export interface ScreenBezelProps {
  label: string;
  subtitle?: string;
  aspectRatio: string;
  children: React.ReactNode;
  className?: string;
  expandable?: boolean;
}

function parseAspectRatio(ratioStr: string): number {
  const parts = ratioStr.split('/').map((s) => parseFloat(s.trim()));
  if (parts.length === 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1]) && parts[1] > 0) {
    return parts[0] / parts[1];
  }
  const single = parseFloat(ratioStr);
  if (Number.isFinite(single) && single > 0) return single;
  return 16 / 9;
}

function useFittedSize(ratio: number, ref: React.RefObject<HTMLDivElement | null>) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const compute = () => {
      const rect = el.getBoundingClientRect();
      const availW = Math.max(0, rect.width);
      const availH = Math.max(0, rect.height);
      if (availW <= 0 || availH <= 0) return;

      let w = availW;
      let h = w / ratio;
      if (h > availH) {
        h = availH;
        w = h * ratio;
      }
      setSize({ width: Math.floor(w), height: Math.floor(h) });
    };

    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ratio, ref]);

  return size;
}

export function ScreenBezel({
  label,
  subtitle,
  aspectRatio,
  children,
  className = '',
  expandable = true,
}: ScreenBezelProps) {
  const [expanded, setExpanded] = useState(false);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const modalStageRef = useRef<HTMLDivElement | null>(null);

  const ratio = useMemo(() => parseAspectRatio(aspectRatio), [aspectRatio]);
  const fitted = useFittedSize(ratio, stageRef);
  const modalFitted = useFittedSize(ratio, modalStageRef);

  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expanded]);

  return (
    <>
      <div
        className={`group relative flex h-full w-full min-h-0 min-w-0 flex-col rounded-lg border border-slate-700/70 bg-gradient-to-b from-[#171c26] via-[#0d1118] to-[#080b10] p-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_10px_28px_rgba(0,0,0,0.55)] ${
          expandable ? 'cursor-pointer transition-colors hover:border-slate-500/80' : ''
        } ${className}`}
        onClick={expandable ? () => setExpanded(true) : undefined}
        role={expandable ? 'button' : undefined}
        tabIndex={expandable ? 0 : undefined}
        onKeyDown={
          expandable
            ? (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setExpanded(true);
                }
              }
            : undefined
        }
        aria-label={expandable ? `Expand ${label}` : label}
      >
        {/* Top corner label bar */}
        <div className="mb-1.5 flex shrink-0 items-center justify-between gap-2 px-0.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="inline-flex items-center rounded border border-slate-700/80 bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-200">
              {label}
            </span>
            {subtitle && (
              <span className="truncate font-mono text-[10px] text-slate-400">
                {subtitle}
              </span>
            )}
          </div>
          {expandable && (
            <span className="flex shrink-0 items-center gap-1 rounded border border-transparent px-1 py-0.5 text-[10px] text-slate-500 transition-colors group-hover:border-slate-700 group-hover:bg-slate-900/80 group-hover:text-slate-300">
              <svg
                className="h-3 w-3"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                aria-hidden="true"
              >
                <path d="M9.5 2.5H13.5V6.5M6.5 13.5H2.5V9.5M13.5 2.5L9 7M2.5 13.5L7 9" />
              </svg>
              <span className="hidden xl:inline">Inspect</span>
            </span>
          )}
        </div>

        {/* Screen viewport fitting container */}
        <div
          ref={stageRef}
          className="relative flex flex-1 min-h-0 min-w-0 items-center justify-center overflow-hidden rounded-[4px] bg-[#04060a] p-1 shadow-[inset_0_2px_10px_rgba(0,0,0,0.9)] ring-1 ring-white/5"
        >
          <div
            className="relative overflow-hidden rounded-[2px] bg-black [container-type:size]"
            style={
              fitted
                ? { width: `${fitted.width}px`, height: `${fitted.height}px` }
                : { aspectRatio, width: '100%', maxHeight: '100%' }
            }
          >
            {children}
            {/* Subtle anti-reflective glass sheen */}
            <div
              className="pointer-events-none absolute inset-0 bg-[linear-gradient(135deg,rgba(255,255,255,0.04)_0%,rgba(255,255,255,0)_42%,rgba(255,255,255,0.015)_100%)]"
              aria-hidden="true"
            />
          </div>
        </div>
      </div>

      {/* Lightbox modal */}
      {expanded && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-black/90 p-6 backdrop-blur-sm"
          onClick={() => setExpanded(false)}
          role="dialog"
          aria-modal="true"
          aria-label={`${label} expanded view`}
        >
          <div
            className="mb-4 flex shrink-0 items-center justify-between"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5">
              <span className="rounded border border-slate-600 bg-slate-900 px-2 py-0.5 text-xs font-semibold uppercase tracking-wider text-slate-100">
                {label}
              </span>
              {subtitle && (
                <span className="font-mono text-xs text-slate-400">{subtitle}</span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setExpanded(false)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900/90 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-500 hover:bg-slate-800"
            >
              <span>Close</span>
              <kbd className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                ESC
              </kbd>
            </button>
          </div>

          <div
            ref={modalStageRef}
            className="flex flex-1 min-h-0 min-w-0 items-center justify-center rounded-xl border border-slate-700/80 bg-[#0b0f17] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="relative overflow-hidden rounded bg-black shadow-[0_0_60px_rgba(0,0,0,0.85)] ring-1 ring-white/10 [container-type:size]"
              style={
                modalFitted
                  ? {
                      width: `${modalFitted.width}px`,
                      height: `${modalFitted.height}px`,
                    }
                  : { aspectRatio, width: '100%', maxHeight: '100%' }
              }
            >
              {children}
              <div
                className="pointer-events-none absolute inset-0 bg-[linear-gradient(135deg,rgba(255,255,255,0.035)_0%,rgba(255,255,255,0)_45%)]"
                aria-hidden="true"
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}

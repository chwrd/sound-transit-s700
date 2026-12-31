'use client';

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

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

function useFittedSize(
  ratio: number,
  ref: React.RefObject<HTMLDivElement | null>,
  active = true,
) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);

  useIsomorphicLayoutEffect(() => {
    if (!active) return;
    const el = ref.current;
    if (!el) return;

    const compute = () => {
      const rect = el.getBoundingClientRect();
      const cs = window.getComputedStyle(el);
      const padX =
        (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
      const padY =
        (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
      const availW = Math.max(0, rect.width - padX);
      const availH = Math.max(0, rect.height - padY);
      if (availW <= 0 || availH <= 0) return;

      let w = availW;
      let h = w / ratio;
      if (h > availH) {
        h = availH;
        w = h * ratio;
      }
      const next = { width: Math.floor(w), height: Math.floor(h) };
      setSize((prev) =>
        prev && prev.width === next.width && prev.height === next.height
          ? prev
          : next,
      );
    };

    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ratio, ref, active]);

  return active ? size : null;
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
  const fitted = useFittedSize(ratio, stageRef, true);
  const modalFitted = useFittedSize(ratio, modalStageRef, expanded);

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
        className={`group relative flex h-full w-full min-h-0 min-w-0 flex-col rounded-xl border border-white/[0.09] bg-gradient-to-b from-[#1a202a] via-[#10141c] to-[#0a0d13] p-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),inset_0_-1px_0_rgba(0,0,0,0.6),0_14px_34px_-12px_rgba(0,0,0,0.78)] sm:p-2.5 ${
          expandable
            ? 'cursor-pointer transition-all duration-200 hover:border-white/[0.2] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.12),inset_0_-1px_0_rgba(0,0,0,0.6),0_18px_40px_-10px_rgba(0,0,0,0.85)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70'
            : ''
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
        {/* Subtle industrial corner fasteners */}
        <span className="bezel-screw pointer-events-none absolute top-1.5 left-1.5 h-1.5 w-1.5 rounded-full opacity-40" aria-hidden="true" />
        <span className="bezel-screw pointer-events-none absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full opacity-40" aria-hidden="true" />
        <span className="bezel-screw pointer-events-none absolute bottom-1.5 left-1.5 h-1.5 w-1.5 rounded-full opacity-40" aria-hidden="true" />
        <span className="bezel-screw pointer-events-none absolute bottom-1.5 right-1.5 h-1.5 w-1.5 rounded-full opacity-40" aria-hidden="true" />

        {/* Top corner label bar */}
        <div className="mb-1 flex shrink-0 items-center justify-between gap-1.5 px-1 sm:mb-1.5 sm:gap-2 sm:px-1.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="inline-flex min-w-0 items-center gap-1.5 rounded-[5px] border border-white/[0.08] bg-black/60 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.08em] text-slate-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] sm:px-2 sm:text-[10px] sm:tracking-[0.09em]">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400/80 shadow-[0_0_5px_rgba(52,211,153,0.65)]" aria-hidden="true" />
              <span className="truncate">{label}</span>
            </span>
            {subtitle && (
              <span className="hidden truncate rounded px-1 font-mono text-[10px] tracking-tight text-slate-400 sm:inline">
                {subtitle}
              </span>
            )}
          </div>
          {expandable && (
            <span className="flex shrink-0 items-center gap-1 rounded-[5px] border border-transparent px-1.5 py-0.5 text-[10px] font-medium text-slate-500 transition-all duration-150 group-hover:border-white/[0.12] group-hover:bg-white/[0.06] group-hover:text-slate-200">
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
          className="relative flex flex-1 min-h-0 min-w-0 items-center justify-center overflow-hidden rounded-[6px] bg-[#030508] p-1 shadow-[inset_0_2px_12px_rgba(0,0,0,0.95)] ring-1 ring-white/[0.06]"
        >
          <div
            className="relative overflow-hidden rounded-[3px] bg-black [container-type:size]"
            style={
              fitted
                ? { width: `${fitted.width}px`, height: `${fitted.height}px` }
                : { width: 0, height: 0, opacity: 0 }
            }
          >
            {children}
            {/* Subtle anti-reflective glass sheen */}
            <div
              className="pointer-events-none absolute inset-0 bg-[linear-gradient(135deg,rgba(255,255,255,0.045)_0%,rgba(255,255,255,0)_40%,rgba(255,255,255,0.015)_100%)]"
              aria-hidden="true"
            />
          </div>
        </div>
      </div>

      {/* Lightbox modal */}
      {expanded && (
        <div
          className="animate-modal-in fixed inset-0 z-50 flex flex-col bg-[#04060a]/92 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:p-6"
          onClick={() => setExpanded(false)}
          role="dialog"
          aria-modal="true"
          aria-label={`${label} expanded view`}
        >
          <div
            className="mb-2.5 flex shrink-0 items-center justify-between gap-2 sm:mb-4 sm:gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
              <span className="inline-flex min-w-0 items-center gap-2 rounded-md border border-white/[0.12] bg-[#10151f] px-2 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-100 shadow sm:px-2.5 sm:text-xs">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.8)]" aria-hidden="true" />
                <span className="truncate">{label}</span>
              </span>
              {subtitle && (
                <span className="hidden truncate font-mono text-xs text-slate-400 sm:inline">{subtitle}</span>
              )}
              <span className="hidden rounded border border-white/[0.08] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-slate-500 sm:inline">
                {aspectRatio}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setExpanded(false)}
              className="inline-flex shrink-0 items-center gap-2 rounded-md border border-white/[0.12] bg-[#10151f] px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-white/[0.24] hover:bg-[#182030] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70 sm:py-1.5"
            >
              <span>Close</span>
              <kbd className="hidden rounded border border-white/[0.1] bg-black/50 px-1.5 py-0.5 font-mono text-[10px] text-slate-400 sm:inline">
                ESC
              </kbd>
            </button>
          </div>

          <div
            ref={modalStageRef}
            className="animate-modal-in studio-canvas flex flex-1 min-h-0 min-w-0 items-center justify-center overflow-hidden rounded-2xl border border-white/[0.1] p-2.5 shadow-[0_24px_80px_rgba(0,0,0,0.85)] sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="relative overflow-hidden rounded-[4px] bg-black shadow-[0_0_70px_rgba(0,0,0,0.9),0_0_0_1px_rgba(255,255,255,0.12)] [container-type:size]"
              style={
                modalFitted
                  ? {
                      width: `${modalFitted.width}px`,
                      height: `${modalFitted.height}px`,
                    }
                  : { width: 0, height: 0, opacity: 0 }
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

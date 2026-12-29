'use client';

import React, { useMemo } from 'react';
import type { S1OverheadLcdProps } from '@/lib/types';
import { LINE_BULLET_HEX } from '../shared';

// Woojin IS America E-Suite retrofit LCD.
// UNVERIFIED: official LCD resolution and onboard UI font family not published (station wayfinding uses Rotis Semi Serif).
// Route bar uses official Sound Transit Line Green (#28813f) / Line Blue (#007cad).
// Behavior verified (Seattle Transit Blog, Nov 25, 2026): the right-hand gray panel updates
// to show the exit side when the train approaches a station.
// UNVERIFIED: exact graphic/wording of the populated exit-side arrow inside the gray box.

interface StripStop {
  id: string;
  label: string;
  status: 'passed' | 'active' | 'upcoming';
}

function splitLabelLines(label: string): string[] {
  const trimmed = label.trim();
  if (trimmed.length <= 14) return [trimmed];
  const slashIdx = trimmed.indexOf('/');
  if (slashIdx > 0 && slashIdx < trimmed.length - 1) {
    return [trimmed.slice(0, slashIdx + 1).trim(), trimmed.slice(slashIdx + 1).trim()];
  }
  const mid = Math.floor(trimmed.length / 2);
  let splitAt = trimmed.lastIndexOf(' ', mid);
  if (splitAt <= 0) splitAt = trimmed.indexOf(' ', mid);
  if (splitAt > 0) {
    return [trimmed.slice(0, splitAt).trim(), trimmed.slice(splitAt + 1).trim()];
  }
  return [trimmed];
}

export function S1ESuiteOverheadLcd({
  snapshot,
  stops,
  stationMeta,
  className = '',
}: S1OverheadLcdProps) {
  const stripStops = useMemo<StripStop[]>(() => {
    const byId = new Map(stops.map((s) => [s.id, s]));
    const ordered = stops
      .map((s) => ({
        stop: s,
        seq: s.sequences[snapshot.lineId]?.[snapshot.direction],
      }))
      .filter((item): item is { stop: typeof stops[number]; seq: number } =>
        typeof item.seq === 'number'
      )
      .sort((a, b) => a.seq - b.seq)
      .map((item) => item.stop);

    const activeStopId =
      snapshot.phase === 'STOPPED_AT'
        ? snapshot.currentStopId
        : snapshot.nextStopId;

    const getLabel = (stopId: string) =>
      stationMeta[stopId]?.shortDisplayName ??
      byId.get(stopId)?.name ??
      stopId;

    if (ordered.length > 0) {
      let activeIdx = ordered.findIndex((s) => s.id === activeStopId);
      if (activeIdx === -1) {
        activeIdx = Math.min(
          Math.max(0, snapshot.currentStopIndex),
          ordered.length - 1
        );
      }

      // Match stb-esuite-IMG_5671-2.jpg windowing: 1 passed stop (if available) + active + upcoming stops.
      const windowStart = Math.max(0, Math.min(activeIdx - 1, ordered.length - 4));
      const slice = ordered.slice(windowStart, windowStart + 4);
      return slice.map((stop, idx) => {
        const globalIdx = windowStart + idx;
        const status: StripStop['status'] =
          globalIdx < activeIdx
            ? 'passed'
            : globalIdx === activeIdx
              ? 'active'
              : 'upcoming';
        return {
          id: stop.id,
          label: getLabel(stop.id),
          status,
        };
      });
    }

    // Fallback to snapshot ETAs when ordered sequence metadata is unavailable.
    return snapshot.etas.slice(0, 4).map((eta, idx) => ({
      id: eta.stopId,
      label: eta.shortDisplayName ?? eta.stopName,
      status: idx === 0 ? 'active' : 'upcoming',
    }));
  }, [
    snapshot.currentStopId,
    snapshot.currentStopIndex,
    snapshot.direction,
    snapshot.etas,
    snapshot.lineId,
    snapshot.nextStopId,
    snapshot.phase,
    stationMeta,
    stops,
  ]);

  const barColor = LINE_BULLET_HEX[snapshot.lineId];

  return (
    <div
      className={`relative flex h-full w-full flex-col overflow-hidden bg-[#0e1013] select-none ${className}`}
      style={{ containerType: 'size' }}
      aria-label={`Series 1 Refurbish overhead 4-stop LCD (${snapshot.lineId} Line)`}
    >
      {/* Stretched LCD glass viewport inside thin housing rim */}
      <div className="relative flex h-full w-full overflow-hidden bg-[#f8fafc]">
        {/* Left ~70%: white 4-stop route strip */}
        <div className="relative flex h-full w-[70%] shrink-0 items-center bg-[#fbfcfd]">
          {/* Horizontal route bar */}
          <div
            className="absolute right-0 left-0 -translate-y-1/2"
            style={{
              top: '36%',
              height: '9cqh',
              backgroundColor: barColor,
            }}
          />

          {/* 4 station circles */}
          <div className="relative z-10 grid h-full w-full grid-cols-4 px-[3cqw]">
            {stripStops.map((stop) => {
              const isPassed = stop.status === 'passed';
              const isActive = stop.status === 'active';
              const lines = splitLabelLines(stop.label);

              return (
                <div
                  key={stop.id}
                  className="relative flex h-full flex-col items-center"
                >
                  {/* Circle centered on the horizontal route bar (top: 36%) */}
                  <div
                    className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white"
                    style={{
                      top: '36%',
                      width: isActive ? '22.5cqh' : '19cqh',
                      height: isActive ? '22.5cqh' : '19cqh',
                      borderWidth: isActive ? '4.3cqh' : '2.6cqh',
                      borderStyle: 'solid',
                      borderColor: isPassed
                        ? '#d7dce2'
                        : isActive
                          ? '#757d86'
                          : '#868e96',
                    }}
                  />

                  {/* Station label */}
                  <div
                    className="absolute right-[0.6cqw] left-[0.6cqw] flex flex-col items-center text-center font-sans leading-[1.16] tracking-[-0.015em]"
                    style={{
                      top: '57%',
                      fontSize: '11.5cqh',
                      fontWeight: isActive ? 500 : 400,
                      color: isPassed ? '#c4cbd2' : '#262b31',
                    }}
                  >
                    {lines.map((line, lineIdx) => (
                      <span key={lineIdx} className="max-w-full truncate">
                        {line}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right ~30%: solid light-gray panel — updates to show exit side approaching/stopped */}
        <div
          className="flex h-full w-[30%] shrink-0 items-center justify-center px-[2cqw]"
          style={{
            background:
              'linear-gradient(135deg, #dfe4ea 0%, #d5dbe2 55%, #ccd3db 100%)',
          }}
        >
          {(snapshot.phase === 'INCOMING_AT' || snapshot.phase === 'STOPPED_AT') &&
          snapshot.doorSide !== 'none' ? (
            <div className="flex flex-col items-center justify-center text-center text-[#1f2937]">
              <div className="flex items-center justify-center" style={{ gap: '1.2cqw' }}>
                {(snapshot.doorSide === 'left' || snapshot.doorSide === 'both') && (
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    style={{ width: '24cqh', height: '24cqh' }}
                    aria-hidden="true"
                  >
                    <path d="M19 12H5" />
                    <path d="M11 6l-6 6 6 6" />
                  </svg>
                )}
                {(snapshot.doorSide === 'right' || snapshot.doorSide === 'both') && (
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    style={{ width: '24cqh', height: '24cqh' }}
                    aria-hidden="true"
                  >
                    <path d="M5 12h14" />
                    <path d="M13 6l6 6-6 6" />
                  </svg>
                )}
              </div>
              <span
                className="font-semibold uppercase tracking-wide leading-none"
                style={{ fontSize: '12cqh', marginTop: '4cqh' }}
              >
                {snapshot.doorSide === 'both'
                  ? 'Exit both sides'
                  : `Exit ${snapshot.doorSide}`}
              </span>
            </div>
          ) : null}
        </div>

        {/* Subtle dome security camera silhouette cue centered beneath bottom edge */}
        <svg
          viewBox="0 0 80 18"
          className="pointer-events-none absolute bottom-0 left-1/2 z-20 -translate-x-1/2"
          style={{ width: '9cqw', height: '14cqh' }}
          aria-hidden="true"
        >
          <rect x="12" y="10" width="56" height="8" rx="3" fill="#0d0f12" />
          <path d="M22 10 Q40 -4 58 10 Z" fill="#171a1f" />
          <ellipse cx="40" cy="8" rx="7" ry="4" fill="#050608" />
          <ellipse cx="38" cy="7" rx="2.2" ry="1.1" fill="#3a424d" opacity="0.7" />
        </svg>
      </div>
    </div>
  );
}

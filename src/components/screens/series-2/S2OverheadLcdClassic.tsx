'use client';

import React, { useMemo } from 'react';
import type { LineId, S2OverheadLcdProps, StopData } from '@/lib/types';
import { LINE_BULLET_HEX } from '@/components/screens/shared';

function cleanStopName(name: string): string {
  return name.replace(/\s+Station$/i, '').trim();
}

function getOrderedStopsForTrip(
  stops: StopData[],
  lineId: LineId,
  direction: 'NB' | 'SB'
): StopData[] {
  return stops
    .filter((s) => s.sequences?.[lineId]?.[direction] !== undefined)
    .sort(
      (a, b) =>
        (a.sequences?.[lineId]?.[direction] ?? 0) -
        (b.sequences?.[lineId]?.[direction] ?? 0)
    );
}

/**
 * Series 2 Siemens S700 classic delivered 4-stop stretched overhead LCD.
 * References: masstransit-siemens-pis-st.png, stb-2019-4-muAjCzF.jpg, wm-s70-interior-48099119191.jpg
 *
 * Note: Delivered 2019 photos showed pre-rebrand red/orange line spine before
 * numeric 1/2 Line rebranding; this mockup uses current line color.
 * UNVERIFIED: official font family and exact sampled background/gray hex values.
 */
export function S2OverheadLcdClassic({
  snapshot,
  stops,
  stationMeta,
  className = '',
}: S2OverheadLcdProps) {
  const lineHex = LINE_BULLET_HEX[snapshot.lineId];

  const { windowStops, nextStopLabel } = useMemo(() => {
    const ordered = getOrderedStopsForTrip(
      stops,
      snapshot.lineId,
      snapshot.direction
    );
    const anchorStopId =
      snapshot.phase === 'STOPPED_AT'
        ? snapshot.currentStopId
        : snapshot.nextStopId || snapshot.currentStopId;

    let startIdx = ordered.findIndex((s) => s.id === anchorStopId);
    if (startIdx === -1) {
      startIdx = Math.max(
        0,
        Math.min(ordered.length - 1, snapshot.currentStopIndex)
      );
    }

    const slice = ordered.slice(startIdx, startIdx + 4).map((stop) => {
      const meta = stationMeta[stop.id];
      return {
        id: stop.id,
        label: cleanStopName(meta?.shortDisplayName || stop.name).toUpperCase(),
      };
    });

    const nextStop =
      ordered.find((s) => s.id === snapshot.nextStopId) ?? ordered[startIdx];
    const nextMeta = nextStop ? stationMeta[nextStop.id] : undefined;
    const nextLabel = nextStop
      ? cleanStopName(nextMeta?.shortDisplayName || nextStop.name).toUpperCase()
      : '';

    return { windowStops: slice, nextStopLabel: nextLabel };
  }, [stops, snapshot.lineId, snapshot.direction, snapshot.phase, snapshot.currentStopId, snapshot.nextStopId, snapshot.currentStopIndex, stationMeta]);

  const headsignUpper = cleanStopName(snapshot.headsign).toUpperCase();

  return (
    <div
      className={`flex h-full w-full overflow-hidden select-none font-sans ${className}`}
      style={{
        // UNVERIFIED: approximate sampled hex color
        backgroundColor: '#f4f7fa',
      }}
    >
      {/* Left ~76%: horizontal route spine with 4 stops */}
      <div className="relative flex h-full items-center" style={{ width: '76%' }}>
        {/* Horizontal colored spine running from active circle to right edge */}
        <div
          className="absolute"
          style={{
            left: '14%',
            right: 0,
            top: '46%',
            height: '8.5%',
            transform: 'translateY(-50%)',
            backgroundColor: lineHex,
          }}
        />

        <div className="relative z-10 flex h-full w-full items-stretch px-[4cqw]">
          {[0, 1, 2, 3].map((slotIdx) => {
            const stop = windowStops[slotIdx];
            const isActive = slotIdx === 0;
            return (
              <div
                key={stop ? stop.id : `empty-${slotIdx}`}
                className="relative flex flex-1 flex-col items-center"
              >
                {stop ? (
                  <>
                    {/* Circle node */}
                    <div
                      className="absolute rounded-full bg-[#f4f7fa]"
                      style={{
                        top: '46%',
                        transform: 'translateY(-50%)',
                        width: isActive ? '26cqh' : '11cqh',
                        height: isActive ? '26cqh' : '11cqh',
                        border: isActive
                          ? '4.6cqh solid #b8c7d6'
                          : '2.4cqh solid #b8c7d6',
                      }}
                    />

                    {/* Uppercase condensed station label below node */}
                    <div
                      className="absolute w-full px-[0.4cqw] text-center font-bold uppercase tracking-tight leading-none truncate"
                      style={{
                        top: '70%',
                        fontSize: isActive ? '9.5cqh' : '8.2cqh',
                        color: '#1e293b',
                      }}
                    >
                      {stop.label}
                    </div>
                  </>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>

      {/* Right ~24%: light-gray panel with italic condensed sentence */}
      <div
        className="flex h-full items-center justify-center"
        style={{
          width: '24%',
          padding: '0 2.2cqw',
          // UNVERIFIED: approximate sampled hex color
          backgroundColor: '#c9d7e4',
        }}
      >
        <p
          className="text-center italic font-medium leading-[1.2] text-[#273647]"
          style={{
            fontSize: '10.8cqh',
            letterSpacing: '-0.015em',
          }}
        >
          This is the train to {headsignUpper}. Next stop {nextStopLabel}.
        </p>
      </div>
    </div>
  );
}

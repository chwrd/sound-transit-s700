'use client';

import React, { useMemo, useState } from 'react';
import type { AppMode, LineId, StopData, TrainSnapshot } from '@/lib/types';
import {
  GTFS_LOOKUP,
  LineDot,
  ROUTES,
  STATION_META,
  STOPS,
  STOPS_BY_ID,
  phaseBadgeStyle,
} from './shared';

type InspectorTab = 'stops' | 'fleet' | 'lookup' | 'raw';
type StopFilter = 'all' | '1' | '2' | 'shared';

export interface GtfsExplorerTabsProps {
  snapshot: TrainSnapshot;
  liveTrains: TrainSnapshot[];
  mode: AppMode;
  lineId: LineId;
  loading: boolean;
  error: string | null;
  totalAliases: number;
  sharedCount: number;
  onSelectLiveTrain: (trainId: string) => void;
  onSwitchToLive: () => void;
}

export function GtfsExplorerTabs({
  snapshot,
  liveTrains,
  mode,
  lineId,
  loading,
  error,
  totalAliases,
  sharedCount,
  onSelectLiveTrain,
  onSwitchToLive,
}: GtfsExplorerTabsProps) {
  const [activeTab, setActiveTab] = useState<InspectorTab>('stops');
  const [stopFilter, setStopFilter] = useState<StopFilter>('all');
  const [stopSearch, setStopSearch] = useState('');
  const [lookupSearch, setLookupSearch] = useState('');
  const [copiedJson, setCopiedJson] = useState(false);

  const aliasesByParent = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const [child, parent] of Object.entries(GTFS_LOOKUP.childStopToParent)) {
      const list = map.get(parent) ?? [];
      list.push(child);
      map.set(parent, list);
    }
    return map;
  }, []);

  const filteredStops = useMemo(() => {
    const q = stopSearch.trim().toLowerCase();
    let ordered: StopData[];

    if (stopFilter === '1' || stopFilter === '2') {
      const routeIds = ROUTES[stopFilter].stopIds.SB;
      ordered = routeIds.map((id) => STOPS_BY_ID[id]).filter(Boolean);
    } else if (stopFilter === 'shared') {
      ordered = ROUTES['1'].stopIds.SB
        .map((id) => STOPS_BY_ID[id])
        .filter((s): s is StopData => Boolean(s && s.lineIds.length > 1));
    } else {
      ordered = STOPS;
    }

    if (!q) return ordered;
    return ordered.filter((stop) => {
      const meta = STATION_META[stop.id];
      const aliases = aliasesByParent.get(stop.id) ?? [];
      return (
        stop.name.toLowerCase().includes(q) ||
        stop.id.toLowerCase().includes(q) ||
        (meta?.stationCode ?? '').toLowerCase().includes(q) ||
        (meta?.shortDisplayName ?? '').toLowerCase().includes(q) ||
        aliases.some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [stopFilter, stopSearch, aliasesByParent]);

  const filteredLookupEntries = useMemo(() => {
    const entries = Object.entries(GTFS_LOOKUP.childStopToParent);
    const q = lookupSearch.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(([child, parent]) => {
      const parentName = STOPS_BY_ID[parent]?.name ?? '';
      return (
        child.toLowerCase().includes(q) ||
        parent.toLowerCase().includes(q) ||
        parentName.toLowerCase().includes(q)
      );
    });
  }, [lookupSearch]);

  const rawJson = useMemo(() => JSON.stringify(snapshot, null, 2), [snapshot]);

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(rawJson);
      setCopiedJson(true);
      window.setTimeout(() => setCopiedJson(false), 1800);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  };

  return (
    <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0c1118] shadow-[0_14px_40px_-24px_rgba(0,0,0,0.9)]">
      {/* Tab Bar */}
      <div className="flex flex-col gap-2.5 border-b border-white/[0.07] px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-4 sm:py-3">
        <div
          className="no-scrollbar flex max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-white/[0.08] bg-[#06090e] p-0.5 sm:flex-wrap"
          role="tablist"
          aria-label="GTFS data explorer tabs"
        >
          {(
            [
              { id: 'stops', label: `Stops (${STOPS.length})` },
              {
                id: 'fleet',
                label:
                  mode === 'live'
                    ? `Live Fleet (${liveTrains.length})`
                    : 'Live Fleet',
              },
              { id: 'lookup', label: `Stop Aliases (${totalAliases})` },
              { id: 'raw', label: 'Raw JSON' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`shrink-0 whitespace-nowrap rounded-md px-2.5 py-1.5 text-[11.5px] font-medium transition-all sm:py-1 ${
                  active
                    ? 'bg-white/[0.12] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                    : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {activeTab === 'stops' && (
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="no-scrollbar flex w-full items-center overflow-x-auto rounded-md border border-white/[0.08] bg-[#06090e] p-0.5 sm:w-auto">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: '1', label: '1 Line' },
                  { id: '2', label: '2 Line' },
                  { id: 'shared', label: `Shared (${sharedCount})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStopFilter(f.id)}
                  className={`shrink-0 flex-1 whitespace-nowrap rounded px-2 py-1 text-[11px] font-medium transition-colors sm:flex-none sm:py-0.5 ${
                    stopFilter === f.id
                      ? 'bg-white/[0.12] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <input
              type="search"
              value={stopSearch}
              onChange={(e) => setStopSearch(e.target.value)}
              placeholder="Search station, ID, code…"
              className="h-8 w-full rounded-md border border-white/[0.1] bg-[#06090e] px-2.5 text-[12px] text-slate-100 placeholder:text-slate-500 focus:border-sky-500/60 focus:outline-none focus:ring-2 focus:ring-sky-500/20 sm:h-7 sm:w-48 sm:text-[11.5px]"
            />
          </div>
        )}

        {activeTab === 'lookup' && (
          <input
            type="search"
            value={lookupSearch}
            onChange={(e) => setLookupSearch(e.target.value)}
            placeholder="Filter child ID or parent…"
            className="h-8 w-full rounded-md border border-white/[0.1] bg-[#06090e] px-2.5 text-[12px] text-slate-100 placeholder:text-slate-500 focus:border-sky-500/60 focus:outline-none focus:ring-2 focus:ring-sky-500/20 sm:h-7 sm:w-56 sm:text-[11.5px]"
          />
        )}

        {activeTab === 'raw' && (
          <button
            type="button"
            onClick={handleCopyJson}
            className="inline-flex h-7 items-center gap-1.5 rounded-md border border-white/[0.12] bg-[#06090e] px-2.5 font-mono text-[11px] text-slate-200 transition-colors hover:border-white/[0.25] hover:text-white"
          >
            {copiedJson ? 'Copied!' : 'Copy JSON'}
          </button>
        )}
      </div>

      {/* Tab Panel: Stops Table */}
      {activeTab === 'stops' && (
        <div className="drawer-scroll max-h-[420px] overflow-auto">
          <table className="w-full border-collapse text-left text-[12px]">
            <thead className="sticky top-0 z-10 border-b border-white/[0.08] bg-[#090d14]/95 font-mono text-[10px] uppercase tracking-[0.12em] text-slate-400 backdrop-blur">
              <tr>
                <th className="px-4 py-2.5">Code</th>
                <th className="px-4 py-2.5">Station</th>
                <th className="px-4 py-2.5">Parent ID</th>
                <th className="px-4 py-2.5">Lines</th>
                <th className="px-4 py-2.5">Coordinates</th>
                <th className="px-4 py-2.5">Doors (NB/SB)</th>
                <th className="px-4 py-2.5">Child Aliases</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {filteredStops.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-8 text-center text-xs text-slate-500"
                  >
                    No stations match &ldquo;{stopSearch}&rdquo;.
                  </td>
                </tr>
              ) : (
                filteredStops.map((stop) => {
                  const meta = STATION_META[stop.id];
                  const aliases = aliasesByParent.get(stop.id) ?? [];
                  const isCurrent = stop.id === snapshot.currentStopId;
                  const isNext =
                    stop.id === snapshot.nextStopId &&
                    stop.id !== snapshot.currentStopId;
                  return (
                    <tr
                      key={stop.id}
                      className={`transition-colors ${
                        isCurrent
                          ? 'bg-emerald-500/[0.08]'
                          : isNext
                            ? 'bg-sky-500/[0.06]'
                            : 'hover:bg-white/[0.025]'
                      }`}
                    >
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] font-semibold text-slate-200 tabular-nums">
                        {meta?.stationCode ?? '—'}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-slate-100">
                            {stop.name}
                          </span>
                          {isCurrent && (
                            <span className="rounded border border-emerald-500/35 bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-emerald-200">
                              CURRENT
                            </span>
                          )}
                          {isNext && (
                            <span className="rounded border border-sky-500/35 bg-sky-500/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-sky-200">
                              NEXT
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] text-slate-300">
                        {stop.id}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5">
                        <div className="flex items-center gap-1">
                          {stop.lineIds.map((lid) => (
                            <LineDot key={lid} lineId={lid} />
                          ))}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] text-slate-400 tabular-nums">
                        {stop.lat.toFixed(5)}, {stop.lon.toFixed(5)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] uppercase text-slate-400">
                        {meta
                          ? `${meta.doorSide.NB[0]} / ${meta.doorSide.SB[0]}`
                          : '—'}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="font-mono text-[10.5px] text-slate-300 tabular-nums">
                            {aliases.length}
                          </span>
                          {aliases.slice(0, 3).map((alias) => (
                            <span
                              key={alias}
                              className="rounded border border-white/[0.06] bg-white/[0.03] px-1 py-0.5 font-mono text-[9.5px] text-slate-400"
                            >
                              {alias}
                            </span>
                          ))}
                          {aliases.length > 3 && (
                            <span className="font-mono text-[9.5px] text-slate-500">
                              +{aliases.length - 3}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab Panel: Active Live Fleet */}
      {activeTab === 'fleet' && (
        <div className="drawer-scroll max-h-[420px] overflow-auto">
          {mode !== 'live' ? (
            <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
              <p className="text-sm font-medium text-slate-200">
                Currently in Simulated Mode
              </p>
              <p className="max-w-md text-xs text-slate-400">
                Switch to Live mode to browse all active Sound Transit 1 &amp; 2
                Line trains directly from{' '}
                <span className="font-mono">vehicle_positions.pb</span>.
              </p>
              <button
                type="button"
                onClick={onSwitchToLive}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-3 text-xs font-medium text-emerald-100 hover:bg-emerald-500/25"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Enable Live Mode
              </button>
            </div>
          ) : liveTrains.length === 0 ? (
            <p className="px-4 py-10 text-center text-xs text-slate-500">
              {loading
                ? 'Fetching live trains from Sound Transit…'
                : error ?? `No active live trains reported on the ${lineId} Line.`}
            </p>
          ) : (
            <table className="w-full border-collapse text-left text-[12px]">
              <thead className="sticky top-0 z-10 border-b border-white/[0.08] bg-[#090d14]/95 font-mono text-[10px] uppercase tracking-[0.12em] text-slate-400 backdrop-blur">
                <tr>
                  <th className="px-4 py-2.5">Car / Run</th>
                  <th className="px-4 py-2.5">Direction</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Current → Next</th>
                  <th className="px-4 py-2.5">Speed</th>
                  <th className="px-4 py-2.5">Cars</th>
                  <th className="px-4 py-2.5">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {liveTrains.map((train) => {
                  const selected = train.id === snapshot.id;
                  const ps = phaseBadgeStyle(train.phase);
                  return (
                    <tr
                      key={train.id}
                      className={`transition-colors ${
                        selected ? 'bg-sky-500/[0.08]' : 'hover:bg-white/[0.025]'
                      }`}
                    >
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11.5px] font-medium text-slate-100 tabular-nums">
                        {train.carNumber ?? train.vehicleId ?? train.id}
                        {train.runNumber && (
                          <span className="ml-1.5 text-[10px] text-amber-300">
                            #{train.runNumber}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-slate-200">
                        <span className="font-mono text-[10.5px] text-slate-400">
                          {train.direction}
                        </span>{' '}
                        → {train.headsign}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-semibold ${ps.classes}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${ps.dot}`} />
                          {ps.label}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-slate-300">
                        {STATION_META[train.currentStopId]?.shortDisplayName ??
                          train.currentStopId}{' '}
                        <span className="text-slate-500">→</span>{' '}
                        {STATION_META[train.nextStopId]?.shortDisplayName ??
                          train.nextStopId}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] text-slate-300 tabular-nums">
                        {train.speedMph !== undefined
                          ? `${train.speedSource === 'estimated' ? '~' : ''}${train.speedMph} mph`
                          : '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] text-slate-400 tabular-nums">
                        {train.consistCars ?? '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5">
                        <button
                          type="button"
                          onClick={() => onSelectLiveTrain(train.id)}
                          className={`rounded border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                            selected
                              ? 'border-sky-400/50 bg-sky-500/20 text-sky-100'
                              : 'border-white/[0.1] bg-white/[0.03] text-slate-300 hover:border-white/[0.2] hover:text-white'
                          }`}
                        >
                          {selected ? 'Selected' : 'Inspect'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Tab Panel: Child Stop Alias Lookup */}
      {activeTab === 'lookup' && (
        <div className="space-y-4 p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {(['1', '2'] as const).map((lid) => (
              <div
                key={lid}
                className="flex items-center justify-between rounded-lg border border-white/[0.07] bg-[#080c12] px-3 py-2.5"
              >
                <div className="flex items-center gap-2">
                  <LineDot lineId={lid} />
                  <span className="text-xs font-medium text-slate-200">
                    routeDirectionMap[{lid}]
                  </span>
                </div>
                <span className="font-mono text-[11px] text-slate-300">
                  0 → {GTFS_LOOKUP.routeDirectionMap[lid]['0']} · 1 →{' '}
                  {GTFS_LOOKUP.routeDirectionMap[lid]['1']}
                </span>
              </div>
            ))}
            <div className="flex items-center justify-between rounded-lg border border-white/[0.07] bg-[#080c12] px-3 py-2.5">
              <span className="text-xs font-medium text-slate-200">
                Showing aliases
              </span>
              <span className="font-mono text-[11px] text-slate-300 tabular-nums">
                {Math.min(80, filteredLookupEntries.length)} /{' '}
                {filteredLookupEntries.length}
              </span>
            </div>
          </div>

          <div className="drawer-scroll max-h-[300px] overflow-y-auto rounded-lg border border-white/[0.06] bg-[#06090e]">
            <div className="grid grid-cols-1 divide-y divide-white/[0.04] sm:grid-cols-2 lg:grid-cols-3">
              {filteredLookupEntries.slice(0, 80).map(([child, parent]) => (
                <div
                  key={child}
                  className="flex items-center justify-between gap-2 px-3 py-2 text-[11px]"
                >
                  <span className="truncate font-mono text-slate-300">{child}</span>
                  <span className="shrink-0 font-mono text-slate-500">→</span>
                  <span className="shrink-0 font-mono font-semibold text-sky-300">
                    {parent}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-right text-[10.5px] text-slate-500">
                    {STATION_META[parent]?.shortDisplayName ??
                      STOPS_BY_ID[parent]?.name ??
                      ''}
                  </span>
                </div>
              ))}
            </div>
            {filteredLookupEntries.length > 80 && (
              <p className="border-t border-white/[0.06] px-3 py-2 text-center font-mono text-[10px] text-slate-500">
                Showing first 80 of {filteredLookupEntries.length} matches — narrow
                search to filter further.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Tab Panel: Raw Snapshot JSON */}
      {activeTab === 'raw' && (
        <div className="drawer-scroll max-h-[420px] overflow-auto bg-[#06090e] p-3 sm:p-4">
          <pre className="font-mono text-[10.5px] leading-relaxed text-slate-300 sm:text-[11.5px]">
            <code>{rawJson}</code>
          </pre>
        </div>
      )}
    </div>
  );
}

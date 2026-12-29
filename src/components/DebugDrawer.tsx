'use client';

import React from 'react';
import type { UseSimulatedTrainResult } from '@/hooks/useSimulatedTrain';
import type { AlertSeverity, DoorSide, DoorState, VehiclePhase } from '@/lib/types';

export interface DebugDrawerProps {
  sim: UseSimulatedTrainResult;
  onClose: () => void;
}

const SPEEDS = [0.5, 1, 2, 5, 10] as const;

const PHASE_OPTIONS: Array<{ value: 'auto' | VehiclePhase; label: string }> = [
  { value: 'auto', label: 'Auto' },
  { value: 'IN_TRANSIT_TO', label: 'Transit' },
  { value: 'INCOMING_AT', label: 'Arriving' },
  { value: 'STOPPED_AT', label: 'Stopped' },
];

const DOOR_SIDES: Array<{ value: 'auto' | DoorSide; label: string }> = [
  { value: 'auto', label: 'Auto' },
  { value: 'left', label: 'Left' },
  { value: 'right', label: 'Right' },
  { value: 'both', label: 'Both' },
  { value: 'none', label: 'None' },
];

const DOOR_STATES: Array<{ value: 'auto' | DoorState; label: string }> = [
  { value: 'auto', label: 'Auto' },
  { value: 'closed', label: 'Closed' },
  { value: 'opening', label: 'Opening' },
  { value: 'open', label: 'Open' },
  { value: 'closing', label: 'Closing' },
];

const ALERT_SEVERITIES: Array<{ value: AlertSeverity; label: string }> = [
  { value: 'info', label: 'Info' },
  { value: 'warning', label: 'Warning' },
  { value: 'emergency', label: 'Emergency' },
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2.5 rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5">
      <h3 className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
        <span>{title}</span>
      </h3>
      {children}
    </section>
  );
}

function SegButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-[5px] border px-1 py-1.5 text-[10.5px] font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 sm:px-1.5 sm:py-1 sm:text-[11px] ${
        active
          ? 'border-sky-400/50 bg-sky-500/20 text-sky-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
          : 'border-white/[0.06] bg-[#070a10] text-slate-400 hover:border-white/[0.14] hover:text-slate-200'
      }`}
    >
      {children}
    </button>
  );
}

export function DebugDrawer({ sim, onClose }: DebugDrawerProps) {
  const { trainView } = sim;
  const isSeries2 = trainView.series === 'series2';
  const isS1Original = trainView.series === 'series1' && trainView.variant === 'original';
  const hasDoorIndicators = isSeries2 || (trainView.series === 'series1' && trainView.variant === 'esuite');
  const currentStop = sim.routeStops[sim.currentStopIndex];

  const viewBadgeLabel =
    trainView.series === 'series2'
      ? `S700 · ${trainView.variant === 'pims' ? 'PIMS' : 'Classic'}`
      : `S1 · ${trainView.variant === 'esuite' ? 'Refurbish' : 'Original'}`;

  const phaseLabel =
    sim.snapshot.phase === 'IN_TRANSIT_TO'
      ? 'Transit'
      : sim.snapshot.phase === 'INCOMING_AT'
        ? 'Arriving'
        : 'Stopped';

  return (
    <aside
      className="animate-drawer-in absolute top-0 right-0 bottom-0 z-30 flex w-[min(100vw,320px)] flex-col border-l border-white/[0.08] bg-[#0b0f16]/95 pb-[env(safe-area-inset-bottom)] shadow-[-12px_0_32px_rgba(0,0,0,0.55)] backdrop-blur-md max-lg:fixed max-lg:pt-[env(safe-area-inset-top)] lg:w-[320px] lg:pb-0"
      aria-label="Simulation controls"
    >
      {/* Drawer Header */}
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-white/[0.08] px-3">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.75)]" />
          <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-100">
            Debug
          </span>
          <span className="rounded border border-white/[0.08] bg-[#06090e] px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-slate-400">
            {viewBadgeLabel}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={sim.reset}
            className="rounded px-2 py-1 text-[10px] font-medium text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60"
          >
            Reset
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60"
            aria-label="Close debug drawer"
          >
            <svg className="h-3.5 w-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.75">
              <path d="M4 4l8 8M12 4l-8 8" />
            </svg>
          </button>
        </div>
      </div>

      {/* Compact telemetry strip */}
      <div className="grid shrink-0 grid-cols-3 divide-x divide-white/[0.06] border-b border-white/[0.06] bg-[#070a0f]/80 text-center font-mono text-[10px]">
        <div className="px-2 py-1.5">
          <span className="block text-[9px] uppercase tracking-wider text-slate-500">Phase</span>
          <span className="font-semibold text-slate-200">{phaseLabel}</span>
        </div>
        <div className="px-2 py-1.5">
          <span className="block text-[9px] uppercase tracking-wider text-slate-500">Run</span>
          <span className="font-semibold text-amber-300">{sim.snapshot.runNumber ?? '---'}</span>
        </div>
        <div className="px-2 py-1.5">
          <span className="block text-[9px] uppercase tracking-wider text-slate-500">Door</span>
          <span className="font-semibold uppercase text-slate-200">{sim.snapshot.doorState ?? 'closed'}</span>
        </div>
      </div>

      {/* Scrollable controls body */}
      <div className="drawer-scroll flex-1 min-h-0 overflow-y-auto space-y-2.5 p-2.5">
        {/* Playback */}
        <Section title="Playback">
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={sim.togglePaused}
              className={`rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 ${
                sim.paused
                  ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                  : 'border-amber-500/50 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
              }`}
            >
              {sim.paused ? 'Resume' : 'Pause'}
            </button>
            <button
              type="button"
              onClick={sim.stepPhase}
              className="rounded-md border border-white/[0.08] bg-[#070a10] px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-white/[0.18] hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60"
            >
              Step Phase
            </button>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Speed</span>
              <span className="font-mono font-medium text-slate-200">{sim.speedMultiplier}x</span>
            </div>
            <div className="grid grid-cols-5 gap-1">
              {SPEEDS.map((s) => (
                <SegButton
                  key={s}
                  active={sim.speedMultiplier === s}
                  onClick={() => sim.setSpeedMultiplier(s)}
                >
                  {s}x
                </SegButton>
              ))}
            </div>
          </div>
        </Section>

        {/* Station & Direction */}
        <Section title="Route Position">
          <div className="space-y-1">
            <label htmlFor="debug-train-select" className="block text-[10px] text-slate-500">
              Active Train ({sim.availableTrains.length} on {sim.lineId} Line)
            </label>
            <select
              id="debug-train-select"
              value={sim.selectedTrainId}
              onChange={(e) => sim.setSelectedTrainId(e.target.value)}
              className="st-select h-7 w-full rounded-md border border-white/[0.1] bg-[#06090e] pl-2 text-[11px] font-medium text-slate-200 outline-none transition-colors hover:border-white/[0.2] focus:border-sky-500/60 focus:ring-2 focus:ring-sky-500/20"
            >
              {sim.availableTrains.map((t) => (
                <option key={t.id} value={t.id} className="bg-[#0b0f16] text-slate-100">
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="truncate font-semibold text-slate-100">
              {currentStop?.name ?? sim.snapshot.currentStopId}
            </span>
            <button
              type="button"
              onClick={sim.toggleDirection}
              className="shrink-0 rounded-[5px] border border-white/[0.1] bg-[#070a10] px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-200 transition-colors hover:border-white/[0.22] hover:bg-white/[0.05]"
            >
              {sim.snapshot.direction} ⇄
            </button>
          </div>
          <input
            type="range"
            min={0}
            max={Math.max(0, sim.totalStops - 1)}
            value={sim.currentStopIndex}
            onChange={(e) => sim.scrubToStopIndex(Number(e.target.value))}
            className="st-slider"
            style={{ '--slider-accent': '#38bdf8' } as React.CSSProperties}
          />
          <div className="flex justify-between font-mono text-[10px] text-slate-500">
            <span>Stop {sim.currentStopIndex + 1} / {sim.totalStops}</span>
            <span className="truncate pl-2 text-slate-400">{sim.snapshot.headsign}</span>
          </div>
        </Section>

        {/* Phase Override */}
        <Section title="Phase Override">
          <div className="grid grid-cols-4 gap-1">
            {PHASE_OPTIONS.map((opt) => (
              <SegButton
                key={opt.value}
                active={sim.phaseOverride === opt.value}
                onClick={() => sim.setPhaseOverride(opt.value)}
              >
                {opt.label}
              </SegButton>
            ))}
          </div>
        </Section>

        {/* Delay Offset */}
        <Section title="Schedule / Delay Offset">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Shift ETAs</span>
            <span className="font-mono font-medium text-amber-300">
              {sim.delayOffsetMinutes > 0 ? `+${sim.delayOffsetMinutes}` : sim.delayOffsetMinutes} min
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={20}
            step={1}
            value={sim.delayOffsetMinutes}
            onChange={(e) => sim.setDelayOffsetMinutes(Number(e.target.value))}
            className="st-slider"
            style={{ '--slider-accent': '#f59e0b' } as React.CSSProperties}
          />
        </Section>

        {/* Fleet Hardware (scoped to active view) */}
        <Section title="Fleet Hardware">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="run-number-input"
              className="text-[11px] text-slate-300"
            >
              Run #{' '}
              <span className="font-mono text-[10px] text-slate-500">
                ({isS1Original ? '2-digit' : '3-digit'})
              </span>
            </label>
            <input
              id="run-number-input"
              type="text"
              inputMode="numeric"
              maxLength={isS1Original ? 2 : 3}
              value={sim.runNumberOverride}
              onChange={(e) =>
                sim.setRunNumberOverride(e.target.value.replace(/[^\d]/g, ''))
              }
              placeholder={isS1Original ? '32' : '034'}
              className="w-20 rounded-md border border-white/[0.1] bg-[#06090e] px-2 py-1 text-right font-mono text-xs font-medium text-amber-300 placeholder:text-slate-600 outline-none focus:border-amber-500/70 focus:ring-2 focus:ring-amber-500/20"
            />
          </div>

          {/* Leading/Trailing Cab Markers: Series 2 S700 & Series 1 E-Suite */}
          {hasDoorIndicators && (
            <div className="space-y-1 pt-0.5">
              <span className="block text-[10px] text-slate-500">
                Cab Marker Bars
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                <SegButton
                  active={sim.isLeadingCab}
                  onClick={() => sim.setIsLeadingCab(true)}
                >
                  Leading (Amber)
                </SegButton>
                <SegButton
                  active={!sim.isLeadingCab}
                  onClick={() => sim.setIsLeadingCab(false)}
                >
                  Trailing (Red)
                </SegButton>
              </div>
            </div>
          )}

          {/* LED Bloom toggle (all views) */}
          <label className="mt-1 flex cursor-pointer items-center justify-between rounded-md border border-white/[0.06] bg-[#070a10] px-2.5 py-1.5 text-[11px] text-slate-300 transition-colors hover:border-white/[0.12]">
            <span>LED Diode Bloom</span>
            <input
              type="checkbox"
              checked={sim.bloom}
              onChange={(e) => sim.setBloom(e.target.checked)}
              className="h-3.5 w-3.5 accent-amber-400"
            />
          </label>
        </Section>

        {/* Doors — omitted for Series 1 Original (no door LED strips) */}
        {hasDoorIndicators && (
          <Section title="Door LEDs">
            <div className="space-y-1">
              <span className="block text-[10px] text-slate-500">Door State</span>
              <div className="grid grid-cols-5 gap-1">
                {DOOR_STATES.map((opt) => (
                  <SegButton
                    key={opt.value}
                    active={sim.doorStateOverride === opt.value}
                    onClick={() => sim.setDoorStateOverride(opt.value)}
                  >
                    {opt.label}
                  </SegButton>
                ))}
              </div>
            </div>
            <div className="space-y-1 pt-0.5">
              <span className="block text-[10px] text-slate-500">Platform Side</span>
              <div className="grid grid-cols-5 gap-1">
                {DOOR_SIDES.map((opt) => (
                  <SegButton
                    key={opt.value}
                    active={sim.doorSideOverride === opt.value}
                    onClick={() => sim.setDoorSideOverride(opt.value)}
                  >
                    {opt.label}
                  </SegButton>
                ))}
              </div>
            </div>
          </Section>
        )}

        {/* Service Alert Injector (especially for Platform PIMS board) */}
        {sim.showPlatform && (
          <Section title="Platform Alerts">
            <label className="flex cursor-pointer items-center justify-between rounded-md border border-white/[0.06] bg-[#070a10] px-2.5 py-1.5 text-[11px] text-slate-300 transition-colors hover:border-white/[0.12]">
              <span>Show Alert Banner</span>
              <input
                type="checkbox"
                checked={sim.alertEnabled}
                onChange={(e) => sim.setAlertEnabled(e.target.checked)}
                className="h-3.5 w-3.5 accent-amber-400"
              />
            </label>

            {sim.alertEnabled && (
              <>
                <div className="grid grid-cols-3 gap-1">
                  {ALERT_SEVERITIES.map((opt) => (
                    <SegButton
                      key={opt.value}
                      active={sim.alertSeverity === opt.value}
                      onClick={() => sim.setAlertSeverity(opt.value)}
                    >
                      {opt.label}
                    </SegButton>
                  ))}
                </div>
                <textarea
                  rows={2}
                  value={sim.alertText}
                  onChange={(e) => sim.setAlertText(e.target.value)}
                  placeholder="Optional custom alert message..."
                  className="w-full resize-none rounded-md border border-white/[0.1] bg-[#06090e] px-2 py-1.5 text-[11px] text-slate-200 placeholder:text-slate-600 outline-none focus:border-sky-500/60 focus:ring-2 focus:ring-sky-500/20"
                />
              </>
            )}
          </Section>
        )}
      </div>
    </aside>
  );
}

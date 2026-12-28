'use client';

import React from 'react';
import type { AlertPresetId, UseSimulatedTrainResult } from '@/hooks/useSimulatedTrain';
import type { DoorSide, LcdSlide, VehiclePhase } from '@/lib/types';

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

const DOOR_STATES: Array<{ value: 'auto' | 'open' | 'closed'; label: string }> = [
  { value: 'auto', label: 'Auto' },
  { value: 'open', label: 'Open' },
  { value: 'closed', label: 'Closed' },
];

const ALERT_PRESETS: Array<{ value: AlertPresetId; label: string }> = [
  { value: 'none', label: 'None' },
  { value: 'delay', label: 'Delay' },
  { value: 'elevator', label: 'Elevator' },
  { value: 'single-track', label: '1-Track' },
  { value: 'event', label: 'Event' },
];

const SLIDE_OPTIONS: Array<{ value: LcdSlide | null; label: string }> = [
  { value: null, label: 'Auto' },
  { value: 'alerts', label: 'Alerts' },
  { value: 'etas', label: 'ETAs' },
  { value: 'transfers', label: 'Transfers' },
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2 border-b border-slate-800/80 pb-3 last:border-b-0 last:pb-0">
      <h3 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
        {title}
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
      className={`rounded border px-2 py-1 text-[11px] font-medium transition-colors ${
        active
          ? 'border-sky-500/70 bg-sky-500/20 text-sky-200'
          : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
      }`}
    >
      {children}
    </button>
  );
}

export function DebugDrawer({ sim, onClose }: DebugDrawerProps) {
  const currentStop = sim.routeStops[sim.currentStopIndex];

  return (
    <aside
      className="flex h-full w-[320px] shrink-0 flex-col border-l border-slate-800 bg-[#0b1018]"
      aria-label="Simulation controls"
    >
      {/* Drawer Header */}
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-slate-800 px-3">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-amber-400" />
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-200">
            Sim Inspector
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={sim.resetDefaults}
            className="rounded px-2 py-0.5 text-[10px] font-medium text-slate-400 hover:bg-slate-800 hover:text-slate-200"
          >
            Reset
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            aria-label="Close inspector"
          >
            <svg className="h-3.5 w-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.75">
              <path d="M4 4l8 8M12 4l-8 8" />
            </svg>
          </button>
        </div>
      </div>

      {/* Scrollable controls body */}
      <div className="drawer-scroll flex-1 min-h-0 overflow-y-auto space-y-3.5 p-3">
        {/* Playback */}
        <Section title="Playback">
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={sim.togglePaused}
              className={`rounded border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                sim.paused
                  ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                  : 'border-amber-500/60 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
              }`}
            >
              {sim.paused ? 'Resume' : 'Pause'}
            </button>
            <button
              type="button"
              onClick={sim.stepPhase}
              className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-500 hover:bg-slate-800"
            >
              Step Phase
            </button>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Speed</span>
              <span className="font-mono text-slate-200">{sim.speedMultiplier}x</span>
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
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="truncate font-medium text-slate-200">
              {currentStop?.name ?? sim.snapshot.currentStopId}
            </span>
            <button
              type="button"
              onClick={sim.toggleDirection}
              className="shrink-0 rounded border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-200 hover:border-slate-500"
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
            className="w-full accent-sky-500"
          />
          <div className="flex justify-between font-mono text-[10px] text-slate-500">
            <span>Stop {sim.currentStopIndex + 1} / {sim.totalStops}</span>
            <span className="truncate pl-2">{sim.snapshot.headsign}</span>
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
            <span className="font-mono text-slate-200">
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
            className="w-full accent-amber-500"
          />
        </Section>

        {/* Door Overrides */}
        <Section title="Doors">
          <div className="space-y-1.5">
            <span className="block text-[10px] text-slate-500">Side</span>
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
          <div className="space-y-1.5 pt-1">
            <span className="block text-[10px] text-slate-500">Door State</span>
            <div className="grid grid-cols-3 gap-1">
              {DOOR_STATES.map((opt) => (
                <SegButton
                  key={opt.value}
                  active={sim.doorsOpenOverride === opt.value}
                  onClick={() => sim.setDoorsOpenOverride(opt.value)}
                >
                  {opt.label}
                </SegButton>
              ))}
            </div>
          </div>
        </Section>

        {/* Service Alert Injector */}
        <Section title="Service Alerts">
          <div className="grid grid-cols-3 gap-1">
            {ALERT_PRESETS.map((opt) => (
              <SegButton
                key={opt.value}
                active={sim.alertPreset === opt.value}
                onClick={() => {
                  sim.setAlertPreset(opt.value);
                  sim.setForceAlertBanner(opt.value !== 'none');
                }}
              >
                {opt.label}
              </SegButton>
            ))}
          </div>
        </Section>

        {/* LCD Right Slide Lock */}
        <Section title="Overhead Info LCD (Right)">
          <div className="grid grid-cols-4 gap-1">
            {SLIDE_OPTIONS.map((opt) => (
              <SegButton
                key={opt.label}
                active={sim.lockedSlide === opt.value}
                onClick={() => sim.setLockedSlide(opt.value)}
              >
                {opt.label}
              </SegButton>
            ))}
          </div>
        </Section>

        {/* LED Hardware */}
        <Section title="LED Matrix Appearance">
          <div className="grid grid-cols-2 gap-1.5">
            <SegButton
              active={sim.ledColorMode === 'amber'}
              onClick={() => sim.setLedColorMode('amber')}
            >
              Amber LED
            </SegButton>
            <SegButton
              active={sim.ledColorMode === 'white'}
              onClick={() => sim.setLedColorMode('white')}
            >
              White LED
            </SegButton>
          </div>
          <label className="mt-2 flex cursor-pointer items-center justify-between rounded border border-slate-800 bg-slate-900/60 px-2.5 py-1.5 text-[11px] text-slate-300">
            <span>Diode Bloom Effect</span>
            <input
              type="checkbox"
              checked={sim.bloom}
              onChange={(e) => sim.setBloom(e.target.checked)}
              className="h-3.5 w-3.5 accent-amber-400"
            />
          </label>
        </Section>
      </div>
    </aside>
  );
}

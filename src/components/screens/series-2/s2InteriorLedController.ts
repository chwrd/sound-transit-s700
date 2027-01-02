import type { LineId, VehiclePhase } from '@/lib/types';
import {
  S2_LED_COLS,
  S2_LED_ROWS,
  S2_LED_TICK_MS,
  S2_LED_TIMING,
  drawS2LedStaticCentered,
  drawS2LedTextToBuffer,
  formatS2InteriorStationName,
  getS2ScrollMetrics,
  measureS2LedText,
} from './s2InteriorLedFont';

export type S2LedState =
  | 'IN_TRANSIT'
  | 'DWELL_ENTER'
  | 'PAUSE_1'
  | 'DWELL_ROUTE'
  | 'PAUSE_2'
  | 'DEPARTING'
  | 'PAUSE_3';

export interface S2LedInput {
  trainId: string;
  phase: VehiclePhase;
  lineId: LineId;
  stopId: string;
  stopIndex: number;
  stationName: string;
  terminusName: string;
  isSimulated: boolean;
  /** Optional epoch ms for stale live-feed handling (never pass during SSR). */
  feedAgeMs?: number;
}

export interface S2LedMachineState {
  state: S2LedState;
  trainId: string;
  lastPhase: VehiclePhase;
  lastStopId: string;
  lastStopIndex: number;
  stationDisplay: string;
  terminusDisplay: string;
  lineId: LineId;
  /** Next station display queued behind DEPARTING -> PAUSE_3 -> IN_TRANSIT. */
  nextStationDisplay: string;
  /** Elapsed ms inside the current state (or current scroll pass). */
  stateElapsedMs: number;
  /** Elapsed ms inside the current scroll pass (for scrolling states). */
  passElapsedMs: number;
  /** Completed passes in current scrolling state. */
  passesCompleted: number;
  /** Target pass count before advancing (null = loop indefinitely). */
  targetPasses: number | null;
  /** Whether a scrolling state is currently in its inter-pass blank gap. */
  inInterPassBlank: boolean;
  /** Queued transition executed once the active scroll pass clears x=0. */
  pendingState: S2LedState | null;
  /** Whether current scroll started via HARD_CUT (tick 1 at x=111 on frame 0). */
  hardCutFirstTick: boolean;
  /** Optional blank override for stale live feed > 300s. */
  forceBlank: boolean;
}

export const S2_DEPARTING_MESSAGE = 'Train is departing. Please hold on.';

export function getS2LedTextForState(machine: S2LedMachineState): string {
  switch (machine.state) {
    case 'IN_TRANSIT':
      return machine.stationDisplay;
    case 'DWELL_ENTER':
      return `Now entering: ${machine.stationDisplay}`;
    case 'DWELL_ROUTE':
      return `${machine.lineId} Line to: ${machine.terminusDisplay}`;
    case 'DEPARTING':
      return S2_DEPARTING_MESSAGE;
    case 'PAUSE_1':
    case 'PAUSE_2':
    case 'PAUSE_3':
      return '';
  }
}

export function getS2LedSlotPeriodMs(state: S2LedState): number {
  switch (state) {
    case 'DWELL_ENTER':
      return S2_LED_TIMING.dwellEnterSlotMs;
    case 'DWELL_ROUTE':
      return S2_LED_TIMING.dwellRouteSlotMs;
    case 'DEPARTING':
      return S2_LED_TIMING.departingSlotMs;
    default:
      return 0;
  }
}

function getPauseDurationMs(state: S2LedState): number {
  switch (state) {
    case 'PAUSE_1':
      return S2_LED_TIMING.pause1Ms;
    case 'PAUSE_2':
      return S2_LED_TIMING.pause2Ms;
    case 'PAUSE_3':
      return S2_LED_TIMING.pause3Ms;
    default:
      return 0;
  }
}

function getNextStateAfterPause(state: S2LedState): S2LedState | null {
  switch (state) {
    case 'PAUSE_1':
      return 'DWELL_ROUTE';
    case 'PAUSE_3':
      return 'IN_TRANSIT';
    case 'PAUSE_2':
    default:
      return null;
  }
}

function enterState(
  machine: S2LedMachineState,
  nextState: S2LedState,
  options: {
    targetPasses?: number | null;
    hardCut?: boolean;
    pendingState?: S2LedState | null;
  } = {},
): S2LedMachineState {
  const stationDisplay =
    nextState === 'IN_TRANSIT' ? machine.nextStationDisplay : machine.stationDisplay;
  return {
    ...machine,
    state: nextState,
    stationDisplay,
    stateElapsedMs: 0,
    passElapsedMs: options.hardCut ? S2_LED_TICK_MS : 0,
    passesCompleted: 0,
    targetPasses: options.targetPasses ?? null,
    inInterPassBlank: false,
    pendingState: options.pendingState ?? null,
    hardCutFirstTick: Boolean(options.hardCut),
  };
}

export function createInitialS2LedState(input: S2LedInput): S2LedMachineState {
  const stationDisplay = formatS2InteriorStationName(input.stationName);
  const terminusDisplay = formatS2InteriorStationName(input.terminusName);

  const initialState: S2LedState =
    input.phase === 'IN_TRANSIT_TO' ? 'IN_TRANSIT' : 'DWELL_ENTER';
  const targetPasses =
    input.phase === 'STOPPED_AT'
      ? S2_LED_TIMING.dwellEnterStoppedPasses
      : input.phase === 'INCOMING_AT'
        ? S2_LED_TIMING.dwellEnterDefaultPasses
        : null;

  return {
    state: initialState,
    trainId: input.trainId,
    lastPhase: input.phase,
    lastStopId: input.stopId,
    lastStopIndex: input.stopIndex,
    stationDisplay,
    terminusDisplay,
    lineId: input.lineId,
    nextStationDisplay: stationDisplay,
    stateElapsedMs: 0,
    passElapsedMs: 0,
    passesCompleted: 0,
    targetPasses,
    inInterPassBlank: false,
    pendingState: null,
    hardCutFirstTick: false,
    forceBlank: false,
  };
}

/**
 * Reconciles external train snapshot updates into the event-driven LED state machine.
 * Enforces:
 * - HARD_CUT on static IN_TRANSIT -> DWELL_ENTER (zero blank gap, starts at x=111)
 * - FINISH_THEN_PAUSE on scroll -> different scroll or scroll -> static
 * - Skipped INCOMING_AT (IN_TRANSIT_TO -> STOPPED_AT): 2 passes DWELL_ENTER -> PAUSE_1 -> DWELL_ROUTE
 * - Single-stop jump (>= 2 stops) or train ID change: immediate reset to IN_TRANSIT/current state
 * - Live stale feed (> 90s hold static, > 300s blank)
 */
export function reconcileS2LedInput(
  machine: S2LedMachineState,
  input: S2LedInput,
): S2LedMachineState {
  // Train changed -> immediate clean reset
  if (input.trainId !== machine.trainId) {
    return createInitialS2LedState(input);
  }

  // Live stale feed rules (Section 7.5)
  if (!input.isSimulated && typeof input.feedAgeMs === 'number') {
    if (input.feedAgeMs > S2_LED_TIMING.staleBlankMs) {
      return machine.forceBlank ? machine : { ...machine, forceBlank: true };
    }
    if (input.feedAgeMs > S2_LED_TIMING.staleFreezeMs) {
      const stationDisplay = formatS2InteriorStationName(input.stationName);
      if (
        machine.state === 'IN_TRANSIT' &&
        !machine.forceBlank &&
        machine.lastPhase === 'IN_TRANSIT_TO' &&
        machine.stationDisplay === stationDisplay
      ) {
        return machine;
      }
      const reset = createInitialS2LedState({ ...input, phase: 'IN_TRANSIT_TO' });
      return {
        ...reset,
        stationDisplay,
        nextStationDisplay: stationDisplay,
        forceBlank: false,
      };
    }
  }

  const base: S2LedMachineState = machine.forceBlank
    ? { ...machine, forceBlank: false }
    : machine;

  const stationDisplay = formatS2InteriorStationName(input.stationName);
  const terminusDisplay = formatS2InteriorStationName(input.terminusName);
  const stopJump = Math.abs(input.stopIndex - base.lastStopIndex);

  // Stop jump >= 2 stops -> immediately snap IN_TRANSIT to new station
  if (stopJump >= 2) {
    return createInitialS2LedState(input);
  }

  const phaseChanged = input.phase !== base.lastPhase;
  const stopChanged = input.stopId !== base.lastStopId;

  let next: S2LedMachineState = {
    ...base,
    lastPhase: input.phase,
    lastStopId: input.stopId,
    lastStopIndex: input.stopIndex,
    lineId: input.lineId,
    terminusDisplay,
    nextStationDisplay: stationDisplay,
  };

  if (!phaseChanged && !stopChanged) {
    // Keep IN_TRANSIT display synced if headsign/override changes
    if (next.state === 'IN_TRANSIT' && next.stationDisplay !== stationDisplay) {
      next = { ...next, stationDisplay };
    }
    return next;
  }

  // 1) Approaching station (IN_TRANSIT_TO -> INCOMING_AT)
  if (input.phase === 'INCOMING_AT') {
    next = { ...next, stationDisplay };
    if (next.state === 'IN_TRANSIT') {
      // Verified HARD_CUT: clear static immediately and start col 0 at x=111
      return enterState(next, 'DWELL_ENTER', {
        targetPasses: S2_LED_TIMING.dwellEnterDefaultPasses,
        hardCut: true,
      });
    }
    if (next.state === 'PAUSE_3' || next.state === 'PAUSE_2' || next.state === 'PAUSE_1') {
      return enterState(next, 'DWELL_ENTER', {
        targetPasses: S2_LED_TIMING.dwellEnterDefaultPasses,
        hardCut: false,
      });
    }
    if (next.state === 'DEPARTING') {
      // Finish active scroll pass before switching
      return { ...next, pendingState: 'DWELL_ENTER' };
    }
    return next;
  }

  // 2) Arrived / stopped (INCOMING_AT or IN_TRANSIT_TO -> STOPPED_AT)
  if (input.phase === 'STOPPED_AT') {
    next = { ...next, stationDisplay };
    if (base.lastPhase === 'IN_TRANSIT_TO') {
      // Skipped INCOMING_AT fallback (Section 7.5): 2 passes then PAUSE_1 -> DWELL_ROUTE
      if (next.state === 'IN_TRANSIT') {
        return enterState(next, 'DWELL_ENTER', {
          targetPasses: S2_LED_TIMING.dwellEnterSkippedIncomingPasses,
          hardCut: true,
        });
      }
      return {
        ...next,
        targetPasses: S2_LED_TIMING.dwellEnterSkippedIncomingPasses,
      };
    }

    // Normal INCOMING_AT -> STOPPED_AT: cap DWELL_ENTER so PAUSE_1 -> DWELL_ROUTE runs
    if (next.state === 'DWELL_ENTER') {
      return {
        ...next,
        targetPasses: Math.max(
          next.passesCompleted + 1,
          S2_LED_TIMING.dwellEnterStoppedPasses,
        ),
      };
    }
    return next;
  }

  // 3) Departure transition (STOPPED_AT -> IN_TRANSIT_TO)
  if (input.phase === 'IN_TRANSIT_TO' && base.lastPhase === 'STOPPED_AT') {
    if (
      next.state === 'DWELL_ENTER' ||
      next.state === 'DWELL_ROUTE'
    ) {
      if (next.inInterPassBlank) {
        return enterState(next, 'DEPARTING', {
          targetPasses: S2_LED_TIMING.departingPasses,
        });
      }
      // FINISH_THEN_PAUSE: let active pass clear x=0, then start DEPARTING
      return { ...next, pendingState: 'DEPARTING' };
    }
    if (next.state === 'PAUSE_1' || next.state === 'PAUSE_2') {
      return enterState(next, 'DEPARTING', {
        targetPasses: S2_LED_TIMING.departingPasses,
      });
    }
    if (next.state === 'IN_TRANSIT') {
      return enterState(next, 'DEPARTING', {
        targetPasses: S2_LED_TIMING.departingPasses,
        hardCut: true,
      });
    }
    return next;
  }

  // 4) Other IN_TRANSIT_TO stop change (e.g. skipped STOPPED_AT)
  if (input.phase === 'IN_TRANSIT_TO' && stopChanged) {
    if (next.state === 'IN_TRANSIT') {
      return { ...next, stationDisplay };
    }
    return { ...next, pendingState: 'IN_TRANSIT' };
  }

  return next;
}

/**
 * Advances the state machine by `dtMs` milliseconds.
 */
export function advanceS2LedState(
  machine: S2LedMachineState,
  dtMs: number,
): S2LedMachineState {
  if (dtMs <= 0 || machine.forceBlank) return machine;

  let current = machine;
  let remaining = dtMs;
  let guard = 0;

  while (remaining > 0 && guard < 16) {
    guard += 1;

    // Static or overflow-scrolling IN_TRANSIT
    if (current.state === 'IN_TRANSIT') {
      const textWidth = measureS2LedText(current.stationDisplay);
      if (textWidth <= S2_LED_COLS) {
        return { ...current, stateElapsedMs: current.stateElapsedMs + remaining };
      }

      const totalTicks = S2_LED_COLS + textWidth;
      const scrollMs = totalTicks * S2_LED_TICK_MS;
      const blankMs = S2_LED_TIMING.overflowBlankMs;
      const phaseDuration = current.inInterPassBlank ? blankMs : scrollMs;
      const step = Math.min(remaining, phaseDuration - current.passElapsedMs);
      const nextPassElapsed = current.passElapsedMs + step;
      remaining -= step;

      if (nextPassElapsed >= phaseDuration) {
        current = {
          ...current,
          stateElapsedMs: current.stateElapsedMs + step,
          passElapsedMs: 0,
          inInterPassBlank: !current.inInterPassBlank,
          hardCutFirstTick: false,
        };
      } else {
        return {
          ...current,
          stateElapsedMs: current.stateElapsedMs + step,
          passElapsedMs: nextPassElapsed,
        };
      }
      continue;
    }

    // Blank pause states (PAUSE_1, PAUSE_2, PAUSE_3)
    if (
      current.state === 'PAUSE_1' ||
      current.state === 'PAUSE_2' ||
      current.state === 'PAUSE_3'
    ) {
      const pauseDuration = getPauseDurationMs(current.state);
      const targetNext = current.pendingState ?? getNextStateAfterPause(current.state);
      if (!targetNext) {
        // PAUSE_2 holds blank until departure transition
        return { ...current, stateElapsedMs: current.stateElapsedMs + remaining };
      }
      const step = Math.min(remaining, Math.max(0, pauseDuration - current.stateElapsedMs));
      const nextElapsed = current.stateElapsedMs + step;
      remaining -= step;

      if (nextElapsed >= pauseDuration) {
        const nextPasses =
          targetNext === 'DWELL_ROUTE'
            ? S2_LED_TIMING.dwellRoutePasses
            : targetNext === 'DEPARTING'
              ? S2_LED_TIMING.departingPasses
              : null;
        current = enterState(current, targetNext, { targetPasses: nextPasses });
      } else {
        return { ...current, stateElapsedMs: nextElapsed };
      }
      continue;
    }

    // Scrolling states (DWELL_ENTER, DWELL_ROUTE, DEPARTING)
    const text = getS2LedTextForState(current);
    const textWidth = measureS2LedText(text);
    const slotPeriodMs = getS2LedSlotPeriodMs(current.state);
    const metrics = getS2ScrollMetrics(textWidth, slotPeriodMs);
    const phaseDuration = current.inInterPassBlank ? metrics.blankMs : metrics.scrollMs;
    const step = Math.min(remaining, Math.max(0, phaseDuration - current.passElapsedMs));
    const nextPassElapsed = current.passElapsedMs + step;
    remaining -= step;

    if (nextPassElapsed < phaseDuration) {
      return {
        ...current,
        stateElapsedMs: current.stateElapsedMs + step,
        passElapsedMs: nextPassElapsed,
      };
    }

    // Active pass just finished scrolling completely off x=0
    if (!current.inInterPassBlank) {
      const completed = current.passesCompleted + 1;

      // Queued departure/other transition (FINISH_THEN_PAUSE)
      if (current.pendingState) {
        const pending = current.pendingState;
        if (pending === 'IN_TRANSIT') {
          current = enterState(current, 'PAUSE_3', { pendingState: 'IN_TRANSIT' });
        } else {
          // Pause briefly before starting queued scrolling message
          current = {
            ...current,
            state: 'PAUSE_1',
            stateElapsedMs: 0,
            passElapsedMs: 0,
            inInterPassBlank: false,
            pendingState: pending,
            hardCutFirstTick: false,
          };
        }
        continue;
      }

      // Finished target pass count for current state
      if (current.targetPasses !== null && completed >= current.targetPasses) {
        if (current.state === 'DWELL_ENTER') {
          current = enterState(current, 'PAUSE_1');
        } else if (current.state === 'DWELL_ROUTE') {
          current = enterState(current, 'PAUSE_2');
        } else if (current.state === 'DEPARTING') {
          current = enterState(current, 'PAUSE_3');
        }
        continue;
      }

      // Otherwise enter fixed-slot inter-pass blank gap
      current = {
        ...current,
        stateElapsedMs: current.stateElapsedMs + step,
        passElapsedMs: 0,
        passesCompleted: completed,
        inInterPassBlank: true,
        hardCutFirstTick: false,
      };
      continue;
    }

    // Inter-pass blank gap finished -> start next scroll pass
    current = {
      ...current,
      stateElapsedMs: current.stateElapsedMs + step,
      passElapsedMs: 0,
      inInterPassBlank: false,
      hardCutFirstTick: false,
    };
  }

  return current;
}

/**
 * Renders the current state machine frame strictly onto a 112x16 boolean framebuffer.
 * Returns the active string drawn (empty string when blank).
 */
export function renderS2LedFrame(
  buffer: Uint8Array,
  machine: S2LedMachineState,
): string {
  buffer.fill(0);
  if (machine.forceBlank || machine.inInterPassBlank) return '';

  const text = getS2LedTextForState(machine);
  if (!text) return '';

  const textWidth = measureS2LedText(text);
  if (machine.state === 'IN_TRANSIT' && textWidth <= S2_LED_COLS) {
    drawS2LedStaticCentered(buffer, text);
    return text;
  }

  // Exact integer scrolling: tick 0 -> x=112 (off-screen), tick 1 -> x=111
  const tick = Math.floor(machine.passElapsedMs / S2_LED_TICK_MS);
  const startX = S2_LED_COLS - tick;
  if (startX + textWidth <= 0) return '';

  drawS2LedTextToBuffer(buffer, text, startX);
  return text;
}

// Re-export buffer dimensions for tests
export const S2_LED_BUFFER_SIZE = S2_LED_COLS * S2_LED_ROWS;

'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import routesJson from '@/data/generated/routes.json';
import stopsJson from '@/data/generated/stops.json';
import stationMetaJson from '@/data/stationMeta.json';
import type {
  DirectionId,
  DoorSide,
  EtaEntry,
  LcdSlide,
  LedColorMode,
  LineId,
  RouteData,
  ServiceAlert,
  StationMeta,
  StopData,
  TrainSnapshot,
  VehiclePhase,
} from '@/lib/types';

export const ROUTES = routesJson as Record<LineId, RouteData>;
export const STOPS = stopsJson as StopData[];
export const STATION_META = stationMetaJson as Record<string, StationMeta>;

const STOPS_BY_ID: Record<string, StopData> = Object.fromEntries(
  STOPS.map((stop) => [stop.id, stop]),
);

export interface SimTrainSeed {
  id: string;
  runNumber: string;
  vehicleId: string;
  lineId: LineId;
  direction: DirectionId;
  startIndex: number;
  startPhase: VehiclePhase;
  label: string;
}

export const SIM_TRAINS: SimTrainSeed[] = [
  {
    id: 'sim-1-101',
    runNumber: '101',
    vehicleId: 'S700-204',
    lineId: '1',
    direction: 'NB',
    startIndex: 13, // Westlake
    startPhase: 'IN_TRANSIT_TO',
    label: 'Run 101 · NB (Westlake)',
  },
  {
    id: 'sim-1-102',
    runNumber: '102',
    vehicleId: 'S700-218',
    lineId: '1',
    direction: 'SB',
    startIndex: 5, // U District
    startPhase: 'INCOMING_AT',
    label: 'Run 102 · SB (North Seattle)',
  },
  {
    id: 'sim-1-103',
    runNumber: '103',
    vehicleId: 'S700-231',
    lineId: '1',
    direction: 'NB',
    startIndex: 1, // SeaTac/Airport
    startPhase: 'STOPPED_AT',
    label: 'Run 103 · NB (SeaTac/Airport)',
  },
  {
    id: 'sim-2-201',
    runNumber: '201',
    vehicleId: 'S700-302',
    lineId: '2',
    direction: 'NB',
    startIndex: 2, // Bellevue Downtown
    startPhase: 'IN_TRANSIT_TO',
    label: 'Run 201 · NB (Bellevue)',
  },
  {
    id: 'sim-2-202',
    runNumber: '202',
    vehicleId: 'S700-309',
    lineId: '2',
    direction: 'SB',
    startIndex: 1, // Overlake Village
    startPhase: 'INCOMING_AT',
    label: 'Run 202 · SB (Redmond)',
  },
  {
    id: 'sim-2-203',
    runNumber: '203',
    vehicleId: 'S700-315',
    lineId: '2',
    direction: 'NB',
    startIndex: 0, // South Bellevue
    startPhase: 'STOPPED_AT',
    label: 'Run 203 · NB (South Bellevue)',
  },
];

export type AlertPresetId = 'none' | 'delay' | 'elevator' | 'single-track' | 'event';

const ALERT_PRESETS: Record<Exclude<AlertPresetId, 'none'>, (lineId: LineId) => ServiceAlert> = {
  delay: (lineId) => ({
    id: `sim-alert-delay-${lineId}`,
    severity: 'warning',
    header: `${lineId} Line experiencing 8–10 min delays`,
    description:
      'Minor signal maintenance is slowing northbound and southbound service. Allow extra travel time and listen for operator announcements.',
    affectedLines: [lineId],
  }),
  elevator: (lineId) => ({
    id: `sim-alert-elevator-${lineId}`,
    severity: 'info',
    header: 'Westlake elevator out of service',
    description:
      'The south mezzanine elevator at Westlake Station is temporarily out of service for scheduled inspection. Use the north entrance elevator.',
    affectedLines: [lineId],
    affectedStopIds: ['40_99901'],
  }),
  'single-track': (lineId) => ({
    id: `sim-alert-single-${lineId}`,
    severity: 'severe',
    header: `Single-tracking near downtown segment`,
    description: `All ${lineId} Line trains are operating on a single track between stations. Expect 15 minute headways and check platform signs before boarding.`,
    affectedLines: [lineId],
  }),
  event: (lineId) => ({
    id: `sim-alert-event-${lineId}`,
    severity: 'info',
    header: 'Extra event trains operating',
    description:
      'Additional 4-car Link trains are in service following tonight’s stadium event. Please move to the center of the car when boarding.',
    affectedLines: [lineId],
  }),
};

// Phase durations at 1x speed (seconds)
const PHASE_DURATION_S: Record<VehiclePhase, number> = {
  IN_TRANSIT_TO: 10,
  INCOMING_AT: 4,
  STOPPED_AT: 6,
};

const PHASE_ORDER: VehiclePhase[] = ['IN_TRANSIT_TO', 'INCOMING_AT', 'STOPPED_AT'];

export function getNextPhase(phase: VehiclePhase): VehiclePhase {
  const idx = PHASE_ORDER.indexOf(phase);
  return PHASE_ORDER[(idx + 1) % PHASE_ORDER.length];
}

interface TrainRuntimeState {
  direction: DirectionId;
  stopIndex: number;
  phase: VehiclePhase;
  phaseElapsedS: number;
}

function buildInitialTrainStates(): Record<string, TrainRuntimeState> {
  const map: Record<string, TrainRuntimeState> = {};
  for (const seed of SIM_TRAINS) {
    const route = ROUTES[seed.lineId];
    const maxIdx = Math.max(0, route.stopIds[seed.direction].length - 1);
    map[seed.id] = {
      direction: seed.direction,
      stopIndex: Math.min(seed.startIndex, maxIdx),
      phase: seed.startPhase,
      phaseElapsedS: seed.startPhase === 'IN_TRANSIT_TO' ? 3 : 0,
    };
  }
  return map;
}

export interface UseSimulatedTrainResult {
  lineId: LineId;
  setLineId: (lineId: LineId) => void;
  availableTrains: SimTrainSeed[];
  selectedTrainId: string;
  setSelectedTrainId: (id: string) => void;
  snapshot: TrainSnapshot;
  routeStops: StopData[];
  currentStopIndex: number;
  totalStops: number;
  paused: boolean;
  setPaused: (paused: boolean) => void;
  togglePaused: () => void;
  speedMultiplier: number;
  setSpeedMultiplier: (speed: number) => void;
  stepPhase: () => void;
  scrubToStopIndex: (index: number) => void;
  toggleDirection: () => void;
  phaseOverride: 'auto' | VehiclePhase;
  setPhaseOverride: (phase: 'auto' | VehiclePhase) => void;
  delayOffsetMinutes: number;
  setDelayOffsetMinutes: (minutes: number) => void;
  doorSideOverride: 'auto' | DoorSide;
  setDoorSideOverride: (side: 'auto' | DoorSide) => void;
  doorsOpenOverride: 'auto' | 'open' | 'closed';
  setDoorsOpenOverride: (state: 'auto' | 'open' | 'closed') => void;
  forceAlertBanner: boolean;
  setForceAlertBanner: (force: boolean) => void;
  alertPreset: AlertPresetId;
  setAlertPreset: (preset: AlertPresetId) => void;
  lockedSlide: LcdSlide | null;
  setLockedSlide: (slide: LcdSlide | null) => void;
  ledColorMode: LedColorMode;
  setLedColorMode: (mode: LedColorMode) => void;
  bloom: boolean;
  setBloom: (bloom: boolean) => void;
  resetDefaults: () => void;
}

export function useSimulatedTrain(active: boolean): UseSimulatedTrainResult {
  const [lineId, setLineIdState] = useState<LineId>('1');
  const [selectedTrainId, setSelectedTrainId] = useState<string>(SIM_TRAINS[0].id);
  const [trainStates, setTrainStates] = useState<Record<string, TrainRuntimeState>>(
    buildInitialTrainStates,
  );

  // Playback & overrides
  const [paused, setPaused] = useState(false);
  const [speedMultiplier, setSpeedMultiplier] = useState(1);
  const [phaseOverride, setPhaseOverride] = useState<'auto' | VehiclePhase>('auto');
  const [delayOffsetMinutes, setDelayOffsetMinutes] = useState(0);
  const [doorSideOverride, setDoorSideOverride] = useState<'auto' | DoorSide>('auto');
  const [doorsOpenOverride, setDoorsOpenOverride] = useState<'auto' | 'open' | 'closed'>('auto');
  const [forceAlertBanner, setForceAlertBanner] = useState(false);
  const [alertPreset, setAlertPreset] = useState<AlertPresetId>('none');
  const [lockedSlide, setLockedSlide] = useState<LcdSlide | null>(null);
  const [ledColorMode, setLedColorMode] = useState<LedColorMode>('amber');
  const [bloom, setBloom] = useState(true);

  // Safe SSR timestamp — never call new Date() during initial render
  const [clockIso, setClockIso] = useState<string>('2026-01-01T00:00:00.000Z');
  const [clockEpochMs, setClockEpochMs] = useState<number>(0);

  const availableTrains = useMemo(
    () => SIM_TRAINS.filter((t) => t.lineId === lineId),
    [lineId],
  );

  const activeSeed = useMemo(() => {
    const match = availableTrains.find((t) => t.id === selectedTrainId);
    return match ?? availableTrains[0];
  }, [availableTrains, selectedTrainId]);

  const setLineId = useCallback((nextLine: LineId) => {
    setLineIdState(nextLine);
    const firstForLine = SIM_TRAINS.find((t) => t.lineId === nextLine);
    if (firstForLine) {
      setSelectedTrainId(firstForLine.id);
    }
  }, []);

  const advanceTrainOnePhase = useCallback((seed: SimTrainSeed, prev: TrainRuntimeState): TrainRuntimeState => {
    const route = ROUTES[seed.lineId];
    const stopList = route.stopIds[prev.direction];
    const nextPhase = getNextPhase(prev.phase);

    if (prev.phase === 'STOPPED_AT') {
      // Advance to next stop, or reverse at terminus
      if (prev.stopIndex >= stopList.length - 1) {
        const reversedDir: DirectionId = prev.direction === 'NB' ? 'SB' : 'NB';
        const reversedList = route.stopIds[reversedDir];
        return {
          direction: reversedDir,
          stopIndex: reversedList.length > 1 ? 1 : 0,
          phase: 'IN_TRANSIT_TO',
          phaseElapsedS: 0,
        };
      }
      return {
        direction: prev.direction,
        stopIndex: prev.stopIndex + 1,
        phase: 'IN_TRANSIT_TO',
        phaseElapsedS: 0,
      };
    }

    return {
      ...prev,
      phase: nextPhase,
      phaseElapsedS: 0,
    };
  }, []);

  // Tick loop (only runs on client in useEffect)
  useEffect(() => {
    const syncClock = () => {
      const now = Date.now();
      setClockEpochMs(now);
      setClockIso(new Date(now).toISOString());
    };
    syncClock();

    if (!active || paused) return;

    const TICK_MS = 200;
    const interval = window.setInterval(() => {
      syncClock();
      const dtS = (TICK_MS / 1000) * speedMultiplier;

      setTrainStates((prevMap) => {
        const nextMap: Record<string, TrainRuntimeState> = { ...prevMap };
        let changed = false;

        for (const seed of SIM_TRAINS) {
          const cur = prevMap[seed.id];
          if (!cur) continue;
          const duration = PHASE_DURATION_S[cur.phase];
          const nextElapsed = cur.phaseElapsedS + dtS;
          if (nextElapsed >= duration) {
            nextMap[seed.id] = advanceTrainOnePhase(seed, cur);
          } else {
            nextMap[seed.id] = { ...cur, phaseElapsedS: nextElapsed };
          }
          changed = true;
        }
        return changed ? nextMap : prevMap;
      });
    }, TICK_MS);

    return () => window.clearInterval(interval);
  }, [active, paused, speedMultiplier, advanceTrainOnePhase]);

  const stepPhase = useCallback(() => {
    setTrainStates((prev) => {
      const cur = prev[activeSeed.id];
      if (!cur) return prev;
      return {
        ...prev,
        [activeSeed.id]: advanceTrainOnePhase(activeSeed, cur),
      };
    });
  }, [activeSeed, advanceTrainOnePhase]);

  const scrubToStopIndex = useCallback(
    (index: number) => {
      setTrainStates((prev) => {
        const cur = prev[activeSeed.id];
        if (!cur) return prev;
        const maxIdx = Math.max(0, ROUTES[activeSeed.lineId].stopIds[cur.direction].length - 1);
        const clamped = Math.max(0, Math.min(index, maxIdx));
        return {
          ...prev,
          [activeSeed.id]: {
            ...cur,
            stopIndex: clamped,
            phaseElapsedS: 0,
          },
        };
      });
    },
    [activeSeed],
  );

  const toggleDirection = useCallback(() => {
    setTrainStates((prev) => {
      const cur = prev[activeSeed.id];
      if (!cur) return prev;
      const route = ROUTES[activeSeed.lineId];
      const len = route.stopIds[cur.direction].length;
      const nextDir: DirectionId = cur.direction === 'NB' ? 'SB' : 'NB';
      const mirroredIndex = Math.max(0, len - 1 - cur.stopIndex);
      return {
        ...prev,
        [activeSeed.id]: {
          direction: nextDir,
          stopIndex: mirroredIndex,
          phase: 'IN_TRANSIT_TO',
          phaseElapsedS: 0,
        },
      };
    });
  }, [activeSeed]);

  const resetDefaults = useCallback(() => {
    setPaused(false);
    setSpeedMultiplier(1);
    setPhaseOverride('auto');
    setDelayOffsetMinutes(0);
    setDoorSideOverride('auto');
    setDoorsOpenOverride('auto');
    setForceAlertBanner(false);
    setAlertPreset('none');
    setLockedSlide(null);
    setLedColorMode('amber');
    setBloom(true);
    setTrainStates(buildInitialTrainStates());
  }, []);

  const currentState = trainStates[activeSeed.id] ?? {
    direction: activeSeed.direction,
    stopIndex: activeSeed.startIndex,
    phase: activeSeed.startPhase,
    phaseElapsedS: 0,
  };

  const route = ROUTES[activeSeed.lineId];
  const stopIds = route.stopIds[currentState.direction];
  const totalStops = stopIds.length;
  const clampedIndex = Math.max(0, Math.min(currentState.stopIndex, totalStops - 1));

  const effectivePhase: VehiclePhase =
    phaseOverride !== 'auto' ? phaseOverride : currentState.phase;

  const progressRatio = Math.min(
    1,
    currentState.phaseElapsedS / PHASE_DURATION_S[currentState.phase],
  );

  let progressToNextStop = 0;
  if (effectivePhase === 'IN_TRANSIT_TO') {
    progressToNextStop = Number((0.1 + progressRatio * 0.72).toFixed(3));
  } else if (effectivePhase === 'INCOMING_AT') {
    progressToNextStop = Number((0.82 + progressRatio * 0.16).toFixed(3));
  } else {
    progressToNextStop = 1;
  }

  const currentStopId =
    effectivePhase === 'STOPPED_AT'
      ? stopIds[clampedIndex]
      : stopIds[Math.max(0, clampedIndex - 1)];
  const nextStopId =
    effectivePhase === 'STOPPED_AT'
      ? stopIds[Math.min(clampedIndex + 1, totalStops - 1)]
      : stopIds[clampedIndex];

  const targetMeta = STATION_META[nextStopId] ?? STATION_META[currentStopId];
  const autoDoorSide: DoorSide = targetMeta?.doorSide[currentState.direction] ?? 'right';
  const doorSide: DoorSide = doorSideOverride !== 'auto' ? doorSideOverride : autoDoorSide;

  const doorsOpen =
    doorsOpenOverride === 'auto'
      ? effectivePhase === 'STOPPED_AT'
      : doorsOpenOverride === 'open';

  const alerts: ServiceAlert[] = useMemo(() => {
    const list: ServiceAlert[] = [];
    if (alertPreset !== 'none') {
      list.push(ALERT_PRESETS[alertPreset](activeSeed.lineId));
    } else if (forceAlertBanner) {
      list.push(ALERT_PRESETS.delay(activeSeed.lineId));
    }
    return list;
  }, [alertPreset, forceAlertBanner, activeSeed.lineId]);

  const etas: EtaEntry[] = useMemo(() => {
    const result: EtaEntry[] = [];
    const startIdx = clampedIndex;
    for (let i = startIdx; i < totalStops && result.length < 6; i += 1) {
      const sid = stopIds[i];
      const stop = STOPS_BY_ID[sid];
      const meta = STATION_META[sid];
      const hops = i - clampedIndex;
      const baseMinutes =
        effectivePhase === 'STOPPED_AT' && hops === 0
          ? 0
          : effectivePhase === 'INCOMING_AT' && hops === 0
            ? 0
            : effectivePhase === 'IN_TRANSIT_TO' && hops === 0
              ? Math.max(1, Math.round((1 - progressToNextStop) * 3))
              : Math.max(1, hops * 3);
      const etaMinutes =
        effectivePhase === 'STOPPED_AT' && hops === 0
          ? 0
          : Math.max(0, baseMinutes + delayOffsetMinutes);
      result.push({
        stopId: sid,
        stopName: stop?.name ?? sid,
        shortDisplayName: meta?.shortDisplayName ?? stop?.name ?? sid,
        etaMinutes,
        arrivalTimeIso:
          clockEpochMs > 0
            ? new Date(clockEpochMs + etaMinutes * 60_000).toISOString()
            : undefined,
        scheduled: false,
        doorSide: meta?.doorSide[currentState.direction] ?? 'right',
      });
    }
    return result;
  }, [
    effectivePhase,
    clampedIndex,
    totalStops,
    stopIds,
    progressToNextStop,
    delayOffsetMinutes,
    clockEpochMs,
    currentState.direction,
  ]);

  const currentStop = STOPS_BY_ID[currentStopId];
  const speedMph =
    effectivePhase === 'STOPPED_AT'
      ? 0
      : effectivePhase === 'INCOMING_AT'
        ? Math.max(5, Math.round((1 - progressRatio) * 28))
        : 45;

  const snapshot: TrainSnapshot = useMemo(
    () => ({
      id: activeSeed.id,
      vehicleId: activeSeed.vehicleId,
      runNumber: activeSeed.runNumber,
      lineId: activeSeed.lineId,
      routeId: route.routeId,
      direction: currentState.direction,
      headsign: route.termini[currentState.direction].headsign,
      originStopId: stopIds[0],
      terminusStopId: route.termini[currentState.direction].stopId,
      phase: effectivePhase,
      currentStopId,
      nextStopId,
      currentStopIndex: clampedIndex,
      totalStops,
      progressToNextStop,
      doorSide,
      doorsOpen,
      etas,
      alerts,
      transfers: targetMeta?.transfers ?? [],
      speedMph,
      lat: currentStop?.lat,
      lon: currentStop?.lon,
      consistCars: 4,
      isSimulated: true,
      timestamp: clockIso,
    }),
    [
      activeSeed,
      route,
      currentState.direction,
      stopIds,
      effectivePhase,
      currentStopId,
      nextStopId,
      clampedIndex,
      totalStops,
      progressToNextStop,
      doorSide,
      doorsOpen,
      etas,
      alerts,
      targetMeta,
      speedMph,
      currentStop,
      clockIso,
    ],
  );

  const routeStops = useMemo(
    () => stopIds.map((id) => STOPS_BY_ID[id]).filter((s): s is StopData => Boolean(s)),
    [stopIds],
  );

  return {
    lineId,
    setLineId,
    availableTrains,
    selectedTrainId: activeSeed.id,
    setSelectedTrainId,
    snapshot,
    routeStops,
    currentStopIndex: clampedIndex,
    totalStops,
    paused,
    setPaused,
    togglePaused: () => setPaused((p) => !p),
    speedMultiplier,
    setSpeedMultiplier,
    stepPhase,
    scrubToStopIndex,
    toggleDirection,
    phaseOverride,
    setPhaseOverride,
    delayOffsetMinutes,
    setDelayOffsetMinutes,
    doorSideOverride,
    setDoorSideOverride,
    doorsOpenOverride,
    setDoorsOpenOverride,
    forceAlertBanner,
    setForceAlertBanner,
    alertPreset,
    setAlertPreset,
    lockedSlide,
    setLockedSlide,
    ledColorMode,
    setLedColorMode,
    bloom,
    setBloom,
    resetDefaults,
  };
}

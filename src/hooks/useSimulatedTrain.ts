'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import routesJson from '@/data/generated/routes.json';
import stopsJson from '@/data/generated/stops.json';
import stationMetaJson from '@/data/stationMeta.json';
import type {
  AlertSeverity,
  DirectionId,
  DoorSide,
  DoorState,
  EtaEntry,
  LineId,
  RouteData,
  ServiceAlert,
  StationMeta,
  StopData,
  TrainSnapshot,
  TrainView,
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

function stopIdx(lineId: LineId, direction: DirectionId, stopId: string): number {
  const idx = ROUTES[lineId].stopIds[direction].indexOf(stopId);
  return idx >= 0 ? idx : 0;
}

export const SIM_TRAINS: SimTrainSeed[] = [
  // 1 Line (7 seeded runs across NB/SB, all phases, termini, airport & Series 1/2)
  {
    id: 'sim-1-034',
    runNumber: '034',
    vehicleId: 'S700-237B',
    lineId: '1',
    direction: 'NB',
    startIndex: stopIdx('1', 'NB', 'C03'), // Westlake (51 -> 50 -> 49)
    startPhase: 'IN_TRANSIT_TO',
    label: 'Run 034 · NB (Westlake)',
  },
  {
    id: 'sim-1-005',
    runNumber: '005',
    vehicleId: 'S700-254B',
    lineId: '1',
    direction: 'SB',
    startIndex: stopIdx('1', 'SB', 'N09'), // Roosevelt SB -> Federal Way Downtown
    startPhase: 'INCOMING_AT',
    label: 'Run 005 · SB (Roosevelt)',
  },
  {
    id: 'sim-1-054',
    runNumber: '054',
    vehicleId: 'S700-218A',
    lineId: '1',
    direction: 'SB',
    startIndex: stopIdx('1', 'SB', 'N03'), // Capitol Hill SB (48 >> 49 -> 50)
    startPhase: 'IN_TRANSIT_TO',
    label: 'Run 054 · SB (Capitol Hill)',
  },
  {
    id: 'sim-1-012',
    runNumber: '012',
    vehicleId: 'S700-244A',
    lineId: '1',
    direction: 'SB',
    startIndex: stopIdx('1', 'SB', 'C37'), // SeaTac/Airport SB (airport flag, island)
    startPhase: 'STOPPED_AT',
    label: 'Run 012 · SB (SeaTac/Airport)',
  },
  {
    id: 'sim-1-041',
    runNumber: '041',
    vehicleId: '113',
    lineId: '1',
    direction: 'NB',
    startIndex: stopIdx('1', 'NB', 'C25'), // Columbia City NB (side platform, S1 Refurbish)
    startPhase: 'INCOMING_AT',
    label: 'Run 041 · NB (Columbia City · Car 113)',
  },
  {
    id: 'sim-1-019',
    runNumber: '019',
    vehicleId: 'S700-275A',
    lineId: '1',
    direction: 'SB',
    startIndex: stopIdx('1', 'SB', 'N23'), // Lynnwood City Ctr SB (northern terminus)
    startPhase: 'IN_TRANSIT_TO',
    label: 'Run 019 · SB (Lynnwood City Ctr)',
  },
  {
    id: 'sim-1-027',
    runNumber: '027',
    vehicleId: 'S700-262B',
    lineId: '1',
    direction: 'NB',
    startIndex: stopIdx('1', 'NB', 'S07'), // Federal Way Downtown NB (southern terminus)
    startPhase: 'STOPPED_AT',
    label: 'Run 027 · NB (Federal Way)',
  },

  // 2 Line (7 seeded runs across shared trunk, Cross-Lake & Eastside)
  {
    id: 'sim-2-036',
    runNumber: '036',
    vehicleId: 'S700-259B',
    lineId: '2',
    direction: 'NB',
    startIndex: stopIdx('2', 'NB', 'E29'), // Marymoor Village NB (65 >> 64 -> 63)
    startPhase: 'IN_TRANSIT_TO',
    label: 'Run 036 · NB (Marymoor Village)',
  },
  {
    id: 'sim-2-053',
    runNumber: '053',
    vehicleId: 'S700-221A',
    lineId: '2',
    direction: 'SB',
    startIndex: stopIdx('2', 'SB', 'C03'), // Westlake SB (49 >> 50 -> 51)
    startPhase: 'INCOMING_AT',
    label: 'Run 053 · SB (Westlake)',
  },
  {
    id: 'sim-2-065',
    runNumber: '065',
    vehicleId: 'S700-241B',
    lineId: '2',
    direction: 'SB',
    startIndex: stopIdx('2', 'SB', 'E15'), // Bellevue Downtown SB (side platform)
    startPhase: 'STOPPED_AT',
    label: 'Run 065 · SB (Bellevue Downtown)',
  },
  {
    id: 'sim-2-042',
    runNumber: '042',
    vehicleId: '110',
    lineId: '2',
    direction: 'NB',
    startIndex: stopIdx('2', 'NB', 'E01'), // Judkins Park NB (Cross-Lake, S1 Refurbish)
    startPhase: 'IN_TRANSIT_TO',
    label: 'Run 042 · NB (Judkins Park · Car 110)',
  },
  {
    id: 'sim-2-058',
    runNumber: '058',
    vehicleId: 'S700-233B',
    lineId: '2',
    direction: 'NB',
    startIndex: stopIdx('2', 'NB', 'E19'), // Wilburton NB (island platform)
    startPhase: 'INCOMING_AT',
    label: 'Run 058 · NB (Wilburton)',
  },
  {
    id: 'sim-2-049',
    runNumber: '049',
    vehicleId: 'S700-229B',
    lineId: '2',
    direction: 'NB',
    startIndex: stopIdx('2', 'NB', 'N13'), // Pinehurst NB (infill side platform)
    startPhase: 'STOPPED_AT',
    label: 'Run 049 · NB (Pinehurst)',
  },
  {
    id: 'sim-2-071',
    runNumber: '071',
    vehicleId: 'S700-268A',
    lineId: '2',
    direction: 'SB',
    startIndex: stopIdx('2', 'SB', 'E31'), // Downtown Redmond SB (eastern terminus)
    startPhase: 'STOPPED_AT',
    label: 'Run 071 · SB (Downtown Redmond)',
  },
];

// Default run number format appropriate to each fleet/variant
export function defaultRunNumberForView(view: TrainView, seedRun?: string): string {
  if (view.series === 'series1' && view.variant === 'original') {
    return '32';
  }
  if (view.series === 'series1' && view.variant === 'esuite') {
    return '054';
  }
  return seedRun || '034';
}

const DEFAULT_ALERT_TEXT: Record<AlertSeverity, (lineId: LineId) => { header: string; description: string }> = {
  info: (lineId) => ({
    header: `${lineId} Line service update`,
    description:
      'Normal Link light rail service is operating with scheduled headways. Please check overhead signs before boarding.',
  }),
  warning: (lineId) => ({
    header: `${lineId} Line delays`,
    description:
      'Signal maintenance is causing minor delays in both directions. Allow an extra 8 to 10 minutes for travel.',
  }),
  emergency: (lineId) => ({
    header: `Emergency on ${lineId} Line`,
    description:
      'Emergency response is active ahead. Remain onboard and listen for operator and station staff instructions.',
  }),
};

// Phase durations at 1x speed (seconds)
const PHASE_DURATION_S: Record<VehiclePhase, number> = {
  IN_TRANSIT_TO: 10,
  INCOMING_AT: 4,
  STOPPED_AT: 6,
};

const PHASE_ORDER: VehiclePhase[] = ['IN_TRANSIT_TO', 'INCOMING_AT', 'STOPPED_AT'];

function getNextPhase(phase: VehiclePhase): VehiclePhase {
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

export const DEFAULT_TRAIN_VIEW: TrainView = { series: 'series2', variant: 'pims' };

export interface UseSimulatedTrainResult {
  trainView: TrainView;
  setTrainView: (view: TrainView) => void;
  showPlatform: boolean;
  setShowPlatform: (show: boolean) => void;
  togglePlatform: () => void;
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
  doorStateOverride: 'auto' | DoorState;
  setDoorStateOverride: (state: 'auto' | DoorState) => void;
  isLeadingCab: boolean;
  setIsLeadingCab: (leading: boolean) => void;
  runNumberOverride: string;
  setRunNumberOverride: (run: string) => void;
  alertEnabled: boolean;
  setAlertEnabled: (enabled: boolean) => void;
  alertSeverity: AlertSeverity;
  setAlertSeverity: (severity: AlertSeverity) => void;
  alertText: string;
  setAlertText: (text: string) => void;
  bloom: boolean;
  setBloom: (bloom: boolean) => void;
  reset: () => void;
}

function formatRunForView(view: TrainView, seedRun: string): string {
  return view.series === 'series1' && view.variant === 'original'
    ? seedRun.slice(-2)
    : seedRun;
}

export function useSimulatedTrain(active: boolean): UseSimulatedTrainResult {
  const [trainView, setTrainViewState] = useState<TrainView>(DEFAULT_TRAIN_VIEW);
  const [showPlatform, setShowPlatform] = useState(false);

  const [lineId, setLineIdState] = useState<LineId>('1');
  const [selectedTrainId, setSelectedTrainIdState] = useState<string>(SIM_TRAINS[0].id);
  const [trainStates, setTrainStates] = useState<Record<string, TrainRuntimeState>>(
    buildInitialTrainStates,
  );

  // Playback & hardware overrides
  const [paused, setPaused] = useState(false);
  const [speedMultiplier, setSpeedMultiplier] = useState(1);
  const [phaseOverride, setPhaseOverride] = useState<'auto' | VehiclePhase>('auto');
  const [delayOffsetMinutes, setDelayOffsetMinutes] = useState(0);
  const [doorSideOverride, setDoorSideOverride] = useState<'auto' | DoorSide>('auto');
  const [doorStateOverride, setDoorStateOverride] = useState<'auto' | DoorState>('auto');
  const [isLeadingCab, setIsLeadingCab] = useState(true);
  const [runNumberOverride, setRunNumberOverride] = useState<string>('034');
  const [alertEnabled, setAlertEnabled] = useState(false);
  const [alertSeverity, setAlertSeverity] = useState<AlertSeverity>('warning');
  const [alertText, setAlertText] = useState<string>('');
  const [bloom, setBloom] = useState(true);

  // Safe SSR timestamp — never call new Date() / Date.now() during initial render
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

  const setTrainView = useCallback(
    (nextView: TrainView) => {
      setTrainViewState(nextView);
      setRunNumberOverride(defaultRunNumberForView(nextView, activeSeed.runNumber));
    },
    [activeSeed.runNumber],
  );

  const setSelectedTrainId = useCallback(
    (id: string) => {
      setSelectedTrainIdState(id);
      const seed = SIM_TRAINS.find((t) => t.id === id);
      if (seed) {
        setRunNumberOverride(formatRunForView(trainView, seed.runNumber));
      }
    },
    [trainView],
  );

  const setLineId = useCallback(
    (nextLine: LineId) => {
      setLineIdState(nextLine);
      const firstForLine = SIM_TRAINS.find((t) => t.lineId === nextLine);
      if (firstForLine) {
        setSelectedTrainIdState(firstForLine.id);
        setRunNumberOverride(formatRunForView(trainView, firstForLine.runNumber));
      }
    },
    [trainView],
  );

  const advanceTrainOnePhase = useCallback(
    (seed: SimTrainSeed, prev: TrainRuntimeState): TrainRuntimeState => {
      const route = ROUTES[seed.lineId];
      const stopList = route.stopIds[prev.direction];
      const nextPhase = getNextPhase(prev.phase);

      if (prev.phase === 'STOPPED_AT') {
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
    },
    [],
  );

  // Tick loop (client-only inside useEffect)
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

  const reset = useCallback(() => {
    setPaused(false);
    setSpeedMultiplier(1);
    setPhaseOverride('auto');
    setDelayOffsetMinutes(0);
    setDoorSideOverride('auto');
    setDoorStateOverride('auto');
    setIsLeadingCab(true);
    setRunNumberOverride(defaultRunNumberForView(trainView, activeSeed.runNumber));
    setAlertEnabled(false);
    setAlertSeverity('warning');
    setAlertText('');
    setBloom(true);
    setTrainStates(buildInitialTrainStates());
  }, [trainView, activeSeed.runNumber]);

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

  // During STOPPED_AT read metadata from currentStopId so door side & transfers match the open platform!
  const targetStopId = effectivePhase === 'STOPPED_AT' ? currentStopId : nextStopId;
  const targetMeta = STATION_META[targetStopId] ?? STATION_META[currentStopId];

  const autoDoorSide: DoorSide = targetMeta?.doorSide[currentState.direction] ?? 'right';
  const doorSide: DoorSide = doorSideOverride !== 'auto' ? doorSideOverride : autoDoorSide;

  // Real-world automatic door-state cycle during STOPPED_AT: opening -> open -> closing
  const autoDoorState: DoorState =
    effectivePhase === 'STOPPED_AT'
      ? progressRatio < 0.23
        ? 'opening'
        : progressRatio >= 0.77
          ? 'closing'
          : 'open'
      : 'closed';
  const doorState: DoorState =
    doorStateOverride !== 'auto' ? doorStateOverride : autoDoorState;
  const doorsOpen = doorState === 'open' || doorState === 'opening';

  // Verified station metadata fields (never invent 3-digit codes)
  const stationCode = targetMeta?.stationCode;
  const sharedLines = targetMeta?.sharedLines;
  const connectToLine: LineId | null =
    sharedLines && sharedLines.length > 1
      ? sharedLines.find((l) => l !== activeSeed.lineId) ?? null
      : null;

  // Serve airport flag: true on 1 Line southbound toward Angle Lake / SeaTac
  const servesAirport =
    activeSeed.lineId === '1' &&
    currentState.direction === 'SB' &&
    (targetMeta?.servesAirport === true || clampedIndex <= stopIds.indexOf('C37'));

  const alerts: ServiceAlert[] = useMemo(() => {
    if (!alertEnabled) return [];
    const fallback = DEFAULT_ALERT_TEXT[alertSeverity](activeSeed.lineId);
    const trimmed = alertText.trim();
    return [
      {
        id: `alert-${alertSeverity}-${activeSeed.lineId}`,
        severity: alertSeverity,
        header: fallback.header,
        description: trimmed || fallback.description,
        affectedLines: [activeSeed.lineId],
      },
    ];
  }, [alertEnabled, alertSeverity, alertText, activeSeed.lineId]);

  const segmentSeconds = route.segmentSeconds?.[currentState.direction];
  const upcomingStops: EtaEntry[] = useMemo(() => {
    const result: EtaEntry[] = [];
    let cumSeconds = 0;

    for (let i = clampedIndex; i < totalStops; i += 1) {
      const sid = stopIds[i];
      const stop = STOPS_BY_ID[sid];
      const meta = STATION_META[sid];
      const hops = i - clampedIndex;

      if (hops === 0) {
        if (effectivePhase === 'STOPPED_AT' || effectivePhase === 'INCOMING_AT') {
          cumSeconds = 0;
        } else {
          const rawLeg = segmentSeconds?.[Math.max(0, clampedIndex - 1)];
          const legSeconds = typeof rawLeg === 'number' && rawLeg > 0 ? rawLeg : 180;
          cumSeconds = Math.max(15, Math.round((1 - progressToNextStop) * legSeconds));
        }
      } else {
        const rawSeg = segmentSeconds?.[i - 1];
        cumSeconds += typeof rawSeg === 'number' && rawSeg > 0 ? rawSeg : 180;
      }

      const baseMinutes =
        hops === 0 && (effectivePhase === 'STOPPED_AT' || effectivePhase === 'INCOMING_AT')
          ? 0
          : Math.max(1, Math.round(cumSeconds / 60));
      const etaMinutes =
        effectivePhase === 'STOPPED_AT' && hops === 0
          ? 0
          : Math.max(0, baseMinutes + delayOffsetMinutes);
      const arrivalOffsetSeconds =
        effectivePhase === 'STOPPED_AT' && hops === 0
          ? 0
          : cumSeconds + delayOffsetMinutes * 60;

      result.push({
        stopId: sid,
        stopName: stop?.name ?? sid,
        shortDisplayName: meta?.shortDisplayName ?? stop?.name ?? sid,
        etaMinutes,
        arrivalTimeIso:
          clockEpochMs > 0
            ? new Date(clockEpochMs + arrivalOffsetSeconds * 1000).toISOString()
            : undefined,
        scheduled: false,
        doorSide: meta?.doorSide[currentState.direction] ?? 'right',
      });
    }
    return result;
  }, [
    clampedIndex,
    totalStops,
    stopIds,
    segmentSeconds,
    effectivePhase,
    progressToNextStop,
    delayOffsetMinutes,
    clockEpochMs,
    currentState.direction,
  ]);

  const etas: EtaEntry[] = useMemo(
    () => upcomingStops.slice(0, 6),
    [upcomingStops],
  );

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
      carNumber: activeSeed.vehicleId.replace(/^S700-/, ''),
      isLeadingCab,
      runNumber: runNumberOverride || activeSeed.runNumber,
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
      stationCode,
      sharedLines,
      connectToLine,
      servesAirport,
      doorSide,
      doorsOpen,
      doorState,
      etas,
      upcomingStops,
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
      isLeadingCab,
      runNumberOverride,
      route,
      currentState.direction,
      stopIds,
      effectivePhase,
      currentStopId,
      nextStopId,
      clampedIndex,
      totalStops,
      progressToNextStop,
      stationCode,
      sharedLines,
      connectToLine,
      servesAirport,
      doorSide,
      doorsOpen,
      doorState,
      etas,
      upcomingStops,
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
    trainView,
    setTrainView,
    showPlatform,
    setShowPlatform,
    togglePlatform: () => setShowPlatform((s) => !s),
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
    doorStateOverride,
    setDoorStateOverride,
    isLeadingCab,
    setIsLeadingCab,
    runNumberOverride,
    setRunNumberOverride,
    alertEnabled,
    setAlertEnabled,
    alertSeverity,
    setAlertSeverity,
    alertText,
    setAlertText,
    bloom,
    setBloom,
    reset,
  };
}

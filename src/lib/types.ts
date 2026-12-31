export type LineId = '1' | '2';

export type DirectionId = 'NB' | 'SB';

export type DoorSide = 'left' | 'right' | 'both' | 'none';

export type VehiclePhase = 'IN_TRANSIT_TO' | 'INCOMING_AT' | 'STOPPED_AT';

export type LedColorMode = 'amber' | 'white';

export type LcdSlide = 'alerts' | 'etas' | 'transfers';

export type AppMode = 'sim' | 'live';

export type FleetSeries = 'series1' | 'series2';

export type TrainView =
  | { series: 'series2'; variant: 'pims' | 'classic' }
  | { series: 'series1'; variant: 'original' | 'esuite' };

export type AlertSeverity = 'info' | 'warning' | 'emergency';

export type DoorState = 'closed' | 'opening' | 'open' | 'closing';

export type TransferMode =
  | 'rail'
  | 'bus'
  | 'ferry'
  | 'streetcar'
  | 'airport'
  | 'park-and-ride'
  | 'other';

export interface TransferBadge {
  id: string;
  label: string;
  mode: TransferMode;
  color: string;
  textColor?: string;
}

export interface StationMeta {
  stopId: string;
  shortDisplayName: string;
  stationCode?: string;
  sharedLines?: LineId[];
  servesAirport?: boolean;
  doorSide: Record<DirectionId, DoorSide>;
  transfers: TransferBadge[];
  zone?: string;
  notes?: string;
}

export interface EtaEntry {
  stopId: string;
  stopName: string;
  shortDisplayName?: string;
  etaMinutes: number;
  arrivalTimeIso?: string;
  scheduled?: boolean;
  isPredicted?: boolean;
  delaySeconds?: number;
  doorSide?: DoorSide;
}

export interface ServiceAlert {
  id: string;
  severity: 'info' | 'warning' | 'severe' | 'emergency';
  header: string;
  description: string;
  affectedLines: LineId[];
  affectedStopIds?: string[];
  activeFrom?: string;
  activeUntil?: string;
  url?: string;
}

export interface TrainSnapshot {
  id: string;
  vehicleId?: string;
  carNumber?: string;
  isLeadingCab?: boolean;
  tripId?: string;
  runNumber?: string;
  lineId: LineId;
  routeId: string;
  direction: DirectionId;
  headsign: string;
  originStopId: string;
  terminusStopId: string;
  phase: VehiclePhase;
  currentStopId: string;
  nextStopId: string;
  currentStopIndex: number;
  totalStops: number;
  progressToNextStop: number;
  stationCode?: string;
  sharedLines?: LineId[];
  connectToLine?: LineId | null;
  servesAirport?: boolean;
  doorSide: DoorSide;
  doorsOpen: boolean;
  doorState?: DoorState;
  etas: EtaEntry[];
  upcomingStops?: EtaEntry[];
  alerts: ServiceAlert[];
  transfers: TransferBadge[];
  speedMph?: number;
  speedSource?: 'reported' | 'estimated';
  lat?: number;
  lon?: number;
  consistCars?: number;
  isSimulated: boolean;
  /** ISO 8601 timestamp (America/Los_Angeles display convention) */
  timestamp: string;
}

export interface DebugOverrides {
  ledColorMode?: LedColorMode;
  lockedSlide?: LcdSlide | null;
  trainView?: TrainView;
  showPlatform?: boolean;
  doorSide?: DoorSide;
  doorsOpen?: boolean;
  doorState?: DoorState;
  isLeadingCab?: boolean;
  runNumber?: string;
  alertSeverity?: AlertSeverity;
  alertText?: string;
  bloom?: boolean;
  phase?: VehiclePhase;
  headsign?: string;
  lineId?: LineId;
  direction?: DirectionId;
  forceAlertBanner?: boolean;
  timeScale?: number;
  paused?: boolean;
}

/**
 * Infers fleet series from a OneBusAway/GTFS vehicle ID or car number.
 * Extracts the numeric car portion after any agency prefix (e.g. `40_237B` -> `237`).
 * - 100-199 -> 'series1' (Kinkisharyo)
 * - 200-399 -> 'series2' (Siemens S700)
 * - anything else -> null
 */
export function inferSeriesFromVehicleId(
  vehicleId?: string | null
): FleetSeries | null {
  if (!vehicleId) return null;
  const trimmed = vehicleId.trim();
  if (!trimmed) return null;
  const afterPrefix = trimmed.includes('_')
    ? trimmed.slice(trimmed.lastIndexOf('_') + 1)
    : trimmed;
  const match = afterPrefix.match(/(\d+)/);
  if (!match) return null;
  const num = Number.parseInt(match[1], 10);
  if (!Number.isFinite(num)) return null;
  if (num >= 100 && num <= 199) return 'series1';
  if (num >= 200 && num <= 399) return 'series2';
  return null;
}

export interface RouteTerminus {
  stopId: string;
  headsign: string;
}

export interface RouteData {
  lineId: LineId;
  routeId: string;
  shortName: string;
  longName: string;
  color: string;
  textColor: string;
  termini: Record<DirectionId, RouteTerminus>;
  stopIds: Record<DirectionId, string[]>;
  /** Median scheduled arrival-to-arrival travel time in seconds between consecutive stops in `stopIds[dir]`. */
  segmentSeconds?: Record<DirectionId, number[]>;
}

export interface StopData {
  id: string;
  name: string;
  lat: number;
  lon: number;
  lineIds: LineId[];
  sequences: Partial<Record<LineId, Partial<Record<DirectionId, number>>>>;
}

export interface BaseLedScreenProps {
  snapshot: TrainSnapshot;
  bloom?: boolean;
  className?: string;
}

export interface S2OverheadLcdProps {
  snapshot: TrainSnapshot;
  stops: StopData[];
  stationMeta: Record<string, StationMeta>;
  className?: string;
}

export interface S1OverheadLcdProps {
  snapshot: TrainSnapshot;
  stops: StopData[];
  stationMeta: Record<string, StationMeta>;
  className?: string;
}

export interface DoorIndicatorProps {
  snapshot: TrainSnapshot;
  doorState?: DoorState;
  className?: string;
}

export interface PlatformPimsBoardProps {
  snapshot: TrainSnapshot;
  lineFilter?: LineId | 'all';
  alertSeverityOverride?: AlertSeverity | null;
  className?: string;
}

export interface FrontLedSignProps {
  snapshot: TrainSnapshot;
  colorMode: LedColorMode;
  className?: string;
}

export interface SideLedSignProps {
  snapshot: TrainSnapshot;
  colorMode: LedColorMode;
  className?: string;
}

export interface InteriorLedStripProps {
  snapshot: TrainSnapshot;
  colorMode: LedColorMode;
  className?: string;
}

export interface OverheadStripLcdProps {
  snapshot: TrainSnapshot;
  stops: StopData[];
  stationMeta: Record<string, StationMeta>;
  className?: string;
}

export interface OverheadInfoLcdProps {
  snapshot: TrainSnapshot;
  stops: StopData[];
  stationMeta: Record<string, StationMeta>;
  variant: 'left' | 'right';
  lockedSlide?: LcdSlide | null;
  className?: string;
}

export interface TrainsApiResponse {
  trains: TrainSnapshot[];
  mode: AppMode;
  updatedAt: string;
  stale?: boolean;
  error?: string;
}

export interface TrainDetailApiResponse {
  train: TrainSnapshot | null;
  mode: AppMode;
  updatedAt: string;
  stale?: boolean;
  error?: string;
}

export interface AlertsApiResponse {
  alerts: ServiceAlert[];
  mode: AppMode;
  updatedAt: string;
  stale?: boolean;
  error?: string;
}

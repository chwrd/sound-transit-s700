export type LineId = '1' | '2';

export type DirectionId = 'NB' | 'SB';

export type DoorSide = 'left' | 'right' | 'both' | 'none';

export type VehiclePhase = 'IN_TRANSIT_TO' | 'INCOMING_AT' | 'STOPPED_AT';

export type LedColorMode = 'amber' | 'white';

export type LcdSlide = 'alerts' | 'etas' | 'transfers';

export type AppMode = 'sim' | 'live';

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
  doorSide?: DoorSide;
}

export interface ServiceAlert {
  id: string;
  severity: 'info' | 'warning' | 'severe';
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
  doorSide: DoorSide;
  doorsOpen: boolean;
  etas: EtaEntry[];
  alerts: ServiceAlert[];
  transfers: TransferBadge[];
  speedMph?: number;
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
  doorSide?: DoorSide;
  doorsOpen?: boolean;
  phase?: VehiclePhase;
  headsign?: string;
  lineId?: LineId;
  direction?: DirectionId;
  forceAlertBanner?: boolean;
  timeScale?: number;
  paused?: boolean;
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
}

export interface StopData {
  id: string;
  name: string;
  lat: number;
  lon: number;
  lineIds: LineId[];
  sequences: Partial<Record<LineId, Partial<Record<DirectionId, number>>>>;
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

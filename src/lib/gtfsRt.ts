import { transit_realtime } from 'gtfs-realtime-bindings';
import gtfsLookupJson from '@/data/generated/gtfsLookup.json';
import routesJson from '@/data/generated/routes.json';
import stopsJson from '@/data/generated/stops.json';
import stationMetaJson from '@/data/stationMeta.json';
import { SpeedTracker } from '@/lib/speed';
import type {
  DirectionId,
  DoorSide,
  EtaEntry,
  LineId,
  RouteData,
  ServiceAlert,
  StationMeta,
  StopData,
  TrainSnapshot,
  VehiclePhase,
} from '@/lib/types';

export const ST_VEHICLE_POSITIONS_URL =
  'https://feeds.soundtransit.org/vehicle_positions.pb';
export const ST_TRIP_UPDATES_URL =
  'https://feeds.soundtransit.org/trip_updates.pb';
export const ST_ALERTS_URL =
  'https://s3.amazonaws.com/st-service-alerts-prod/alerts_pb.json';
export const API_CACHE_CONTROL = 's-maxage=10, stale-while-revalidate=20';

interface GtfsLookup {
  childStopToParent: Record<string, string>;
  routeDirectionMap: Record<LineId, Record<'0' | '1', DirectionId>>;
}

const routesByLine = routesJson as Record<LineId, RouteData>;
const stopsList = stopsJson as StopData[];
const gtfsLookup = gtfsLookupJson as GtfsLookup;
const metaByStopId = stationMetaJson as Record<string, StationMeta>;

const stopsById = new Map<string, StopData>(
  stopsList.map((stop) => [stop.id, stop]),
);

const routeIdToLineId = new Map<string, LineId>([
  [stripAgencyPrefix(routesByLine['1'].routeId).toUpperCase(), '1'],
  [stripAgencyPrefix(routesByLine['2'].routeId).toUpperCase(), '2'],
]);

const serverSpeedTracker = new SpeedTracker();

export function parseLineParam(value: string | null): LineId | undefined {
  if (value === '1' || value === '2') {
    return value;
  }
  return undefined;
}

export function apiResponseHeaders(): HeadersInit {
  return {
    'Cache-Control': API_CACHE_CONTROL,
  };
}

// ---------------------------------------------------------------------------
// Internal helpers for GTFS-RT normalization
// ---------------------------------------------------------------------------

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as UnknownRecord)
    : null;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0
    ? value.trim()
    : undefined;
}

/**
 * Reads an own property only, avoiding `protobufjs` prototype defaults (such as
 * `0` for unset optional `speed` or `delay` fields).
 */
function getOwn<T extends object, K extends keyof T>(
  obj: T | null | undefined,
  key: K,
): T[K] | undefined {
  if (!obj || typeof obj !== 'object') return undefined;
  return Object.prototype.hasOwnProperty.call(obj, key) ? obj[key] : undefined;
}

function toFiniteNumber(value: unknown): number | undefined {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : undefined;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return undefined;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  if (value && typeof value === 'object') {
    const maybeLong = value as {
      toNumber?: () => number;
      low?: number;
      high?: number;
      unsigned?: boolean;
    };
    if (typeof maybeLong.toNumber === 'function') {
      const parsed = maybeLong.toNumber();
      return Number.isFinite(parsed) ? parsed : undefined;
    }
    if (typeof maybeLong.low === 'number' && typeof maybeLong.high === 'number') {
      const low = maybeLong.unsigned ? maybeLong.low >>> 0 : maybeLong.low;
      const high = maybeLong.unsigned ? maybeLong.high >>> 0 : maybeLong.high;
      const parsed = high * 0x100000000 + (low >>> 0);
      return Number.isFinite(parsed) ? parsed : undefined;
    }
  }
  return undefined;
}

/**
 * Strips a leading numeric GTFS agency prefix such as `40_` while keeping
 * underscores inside IDs (e.g. `LLR_2026-10-19_...` or `SNDR_TL`).
 */
export function stripAgencyPrefix(id?: string | null): string {
  if (!id) return '';
  const trimmed = id.trim();
  return trimmed.replace(/^\d+_/, '');
}

/**
 * Normalizes a GTFS or GTFS-RT stop ID (including child platform IDs like
 * `E25-T2`, `N17-T2`, `99604`, or `40_E25-T2`) to its parent station ID.
 */
export function normalizeStopId(rawId?: string | null): string {
  if (!rawId) return '';
  const stripped = stripAgencyPrefix(rawId);
  if (!stripped) return '';
  if (stopsById.has(stripped)) return stripped;
  const parent = gtfsLookup.childStopToParent[stripped];
  if (parent && stopsById.has(parent)) return parent;
  return stripped;
}

function resolveLineId(routeId?: string | null): LineId | null {
  if (!routeId) return null;
  const key = stripAgencyPrefix(routeId).toUpperCase().replace(/\s+/g, '');
  if (!key) return null;
  return routeIdToLineId.get(key) ?? null;
}

function mapCurrentStatus(
  status?: transit_realtime.VehiclePosition.VehicleStopStatus | string | number | null,
): VehiclePhase {
  if (status === 0 || status === 'INCOMING_AT') {
    return 'INCOMING_AT';
  }
  if (status === 1 || status === 'STOPPED_AT') {
    return 'STOPPED_AT';
  }
  if (status === 2 || status === 'IN_TRANSIT_TO') {
    return 'IN_TRANSIT_TO';
  }
  return 'IN_TRANSIT_TO';
}

interface ParsedVehicleIdentity {
  runNumber?: string;
  leadCar?: string;
  cars: string[];
}

/**
 * Parses Sound Transit's live vehicle label format (e.g. `45 [259-233-201]`)
 * and `multiCarriageDetails` into run number, lead car ID, and consist cars.
 */
function parseVehicleIdentity(
  label?: string | null,
  multiCarriageDetails?: transit_realtime.VehiclePosition.ICarriageDetails[] | null,
): ParsedVehicleIdentity {
  const carriageCars = (multiCarriageDetails ?? [])
    .map((c) => asString(c.id) ?? asString(c.label))
    .filter((v): v is string => Boolean(v));

  let runNumber: string | undefined;
  let labelCars: string[] = [];

  if (label) {
    const trimmed = label.trim();
    const runMatch = trimmed.match(/^([A-Za-z0-9]+)/);
    if (runMatch) {
      runNumber = runMatch[1];
    }
    const bracketMatch = trimmed.match(/\[([^\]]+)\]/);
    if (bracketMatch) {
      labelCars = bracketMatch[1]
        .split(/[-,\s]+/)
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }

  const cars = carriageCars.length > 0 ? carriageCars : labelCars;
  return {
    runNumber,
    leadCar: cars[0],
    cars,
  };
}

function inferDirection(
  lineId: LineId,
  directionId: number | null | undefined,
  currentStopId: string,
  orderedStuStopIds: string[],
): DirectionId {
  if (directionId === 0 || directionId === 1) {
    const mapped = gtfsLookup.routeDirectionMap[lineId]?.[String(directionId) as '0' | '1'];
    if (mapped) return mapped;
  }

  const nbStops = routesByLine[lineId].stopIds.NB;
  if (orderedStuStopIds.length >= 2) {
    const firstIdx = nbStops.indexOf(orderedStuStopIds[0]);
    const lastIdx = nbStops.indexOf(orderedStuStopIds[orderedStuStopIds.length - 1]);
    if (firstIdx >= 0 && lastIdx >= 0 && firstIdx !== lastIdx) {
      return lastIdx > firstIdx ? 'NB' : 'SB';
    }
  }

  if (orderedStuStopIds.length >= 1) {
    const curIdx = nbStops.indexOf(currentStopId);
    const nextIdx = nbStops.indexOf(orderedStuStopIds[0]);
    if (curIdx >= 0 && nextIdx >= 0 && curIdx !== nextIdx) {
      return nextIdx > curIdx ? 'NB' : 'SB';
    }
  }

  return 'NB';
}

function getDoorSide(stopId: string, direction: DirectionId): DoorSide {
  return metaByStopId[stopId]?.doorSide[direction] ?? 'left';
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function epochSecondsToMs(raw: unknown): number | undefined {
  const num = toFiniteNumber(raw);
  if (num === undefined || num <= 0) return undefined;
  return num > 1_000_000_000_000 ? num : num * 1000;
}

function resolveStopTimeUpdateMs(
  stu: transit_realtime.TripUpdate.IStopTimeUpdate,
): {
  eventMs?: number;
  delaySeconds?: number;
  hasExplicitDelay: boolean;
} {
  const arrivalTimeMs = epochSecondsToMs(getOwn(stu.arrival, 'time'));
  const departureTimeMs = epochSecondsToMs(getOwn(stu.departure, 'time'));
  const arrivalDelay = toFiniteNumber(getOwn(stu.arrival, 'delay'));
  const departureDelay = toFiniteNumber(getOwn(stu.departure, 'delay'));
  const delaySeconds = arrivalDelay ?? departureDelay;
  const hasExplicitDelay = arrivalDelay !== undefined || departureDelay !== undefined;
  const eventMs = arrivalTimeMs ?? departureTimeMs;
  return { eventMs, delaySeconds, hasExplicitDelay };
}

interface NormalizedStopTime {
  parentStopId: string;
  stopSequence?: number;
  eventMs?: number;
  delaySeconds?: number;
  hasExplicitDelay: boolean;
}

function extractOrderedStopTimes(
  tripUpdate?: transit_realtime.ITripUpdate | null,
): NormalizedStopTime[] {
  const rawList = tripUpdate?.stopTimeUpdate ?? [];
  const items: NormalizedStopTime[] = [];

  for (const stu of rawList) {
    if (
      stu.scheduleRelationship ===
        transit_realtime.TripUpdate.StopTimeUpdate.ScheduleRelationship.SKIPPED ||
      stu.scheduleRelationship ===
        transit_realtime.TripUpdate.StopTimeUpdate.ScheduleRelationship.NO_DATA
    ) {
      continue;
    }

    const rawStopId =
      asString(stu.stopId) ??
      asString(stu.stopTimeProperties?.assignedStopId);
    const parentStopId = normalizeStopId(rawStopId);
    if (!parentStopId || !stopsById.has(parentStopId)) continue;

    const { eventMs, delaySeconds, hasExplicitDelay } = resolveStopTimeUpdateMs(stu);
    const stopSequence = toFiniteNumber(stu.stopSequence);

    items.push({
      parentStopId,
      stopSequence,
      eventMs,
      delaySeconds,
      hasExplicitDelay,
    });
  }

  return items.sort((a, b) => {
    if (a.stopSequence !== undefined && b.stopSequence !== undefined) {
      return a.stopSequence - b.stopSequence;
    }
    return 0;
  });
}

function sumSegmentSeconds(
  orderedRouteStopIds: string[],
  segmentSeconds: number[] | undefined,
  fromStopId: string,
  toStopId: string,
): number {
  const fromIdx = orderedRouteStopIds.indexOf(fromStopId);
  const toIdx = orderedRouteStopIds.indexOf(toStopId);
  if (fromIdx < 0 || toIdx <= fromIdx) {
    return 180;
  }
  let total = 0;
  for (let i = fromIdx; i < toIdx; i += 1) {
    const raw = segmentSeconds?.[i];
    total += typeof raw === 'number' && raw > 0 ? raw : 180;
  }
  return total;
}

function buildUpcomingStopsFromTripUpdate(
  orderedRouteStopIds: string[],
  segmentSeconds: number[] | undefined,
  startIdx: number,
  tripUpdate: transit_realtime.ITripUpdate,
  stopTimes: NormalizedStopTime[],
  direction: DirectionId,
  phase: VehiclePhase,
  nowMs: number,
): EtaEntry[] {
  const tripDelay = toFiniteNumber(getOwn(tripUpdate, 'delay'));
  const tripHasLiveTimestamp =
    epochSecondsToMs(getOwn(tripUpdate, 'timestamp')) !== undefined;
  const hasTripLiveSignal = tripDelay !== undefined || tripHasLiveTimestamp;

  const currentSeqStop = stopTimes.find((st) => st.parentStopId === orderedRouteStopIds[startIdx]);
  const startStopIndexInTu = currentSeqStop ? stopTimes.indexOf(currentSeqStop) : -1;

  let filtered: NormalizedStopTime[] = [];
  if (startStopIndexInTu >= 0) {
    filtered = stopTimes.slice(startStopIndexInTu);
  } else {
    // Filter to stops at or ahead of the vehicle's current position on the route
    const routeIdxMap = new Map(orderedRouteStopIds.map((id, i) => [id, i]));
    filtered = stopTimes.filter((st) => {
      const idx = routeIdxMap.get(st.parentStopId);
      return idx !== undefined ? idx >= startIdx : false;
    });
  }

  // Deduplicate consecutive identical parent stations
  const deduped: NormalizedStopTime[] = [];
  for (const st of filtered) {
    if (deduped.length === 0 || deduped[deduped.length - 1].parentStopId !== st.parentStopId) {
      deduped.push(st);
    }
  }

  if (deduped.length === 0) {
    return buildFallbackEtas(
      orderedRouteStopIds,
      segmentSeconds,
      startIdx,
      direction,
      phase,
      nowMs,
    );
  }

  let prevEventMs: number | undefined;
  let prevStopId: string | undefined;

  return deduped.map((st, offset): EtaEntry => {
    const stop = stopsById.get(st.parentStopId);
    const meta = metaByStopId[st.parentStopId];
    const delaySeconds = st.delaySeconds ?? tripDelay;
    const isPredicted =
      st.hasExplicitDelay || (hasTripLiveSignal && st.eventMs !== undefined);

    let effectiveEventMs: number;
    if (st.eventMs !== undefined) {
      effectiveEventMs = st.eventMs;
    } else if (prevEventMs !== undefined && prevStopId !== undefined) {
      effectiveEventMs =
        prevEventMs +
        sumSegmentSeconds(
          orderedRouteStopIds,
          segmentSeconds,
          prevStopId,
          st.parentStopId,
        ) *
          1000;
    } else {
      const seedSeconds = phase === 'STOPPED_AT' ? 0 : phase === 'INCOMING_AT' ? 60 : 120;
      effectiveEventMs = nowMs + seedSeconds * 1000;
    }

    let etaMinutes: number;
    if (offset === 0 && phase === 'STOPPED_AT') {
      etaMinutes = 0;
    } else if (offset === 0 && phase === 'INCOMING_AT' && st.eventMs === undefined) {
      etaMinutes = 1;
    } else {
      etaMinutes = Math.max(0, Math.round((effectiveEventMs - nowMs) / 60_000));
    }

    prevEventMs = effectiveEventMs;
    prevStopId = st.parentStopId;

    return {
      stopId: st.parentStopId,
      stopName: stop?.name ?? st.parentStopId,
      shortDisplayName: meta?.shortDisplayName,
      etaMinutes,
      arrivalTimeIso: new Date(effectiveEventMs).toISOString(),
      scheduled: !isPredicted,
      isPredicted,
      delaySeconds,
      doorSide: getDoorSide(st.parentStopId, direction),
    };
  });
}

function buildFallbackEtas(
  orderedRouteStopIds: string[],
  segmentSeconds: number[] | undefined,
  startIdx: number,
  direction: DirectionId,
  phase: VehiclePhase,
  nowMs: number,
): EtaEntry[] {
  const entries: EtaEntry[] = [];
  let cumSeconds = 0;

  for (let idx = startIdx; idx < orderedRouteStopIds.length; idx += 1) {
    const offset = idx - startIdx;
    const stopId = orderedRouteStopIds[idx];
    const stop = stopsById.get(stopId);
    const meta = metaByStopId[stopId];

    if (offset === 0) {
      cumSeconds = phase === 'STOPPED_AT' ? 0 : phase === 'INCOMING_AT' ? 60 : 120;
    } else {
      const raw = segmentSeconds?.[idx - 1];
      cumSeconds += typeof raw === 'number' && raw > 0 ? raw : 180;
    }

    const etaMinutes = Math.max(0, Math.round(cumSeconds / 60));

    entries.push({
      stopId,
      stopName: stop?.name ?? stopId,
      shortDisplayName: meta?.shortDisplayName,
      etaMinutes,
      arrivalTimeIso: new Date(nowMs + cumSeconds * 1000).toISOString(),
      scheduled: true,
      isPredicted: false,
      doorSide: getDoorSide(stopId, direction),
    });
  }
  return entries;
}

// ---------------------------------------------------------------------------
// GTFS-RT Service Alerts (JSON mirror)
// ---------------------------------------------------------------------------

function extractTranslatedText(field: unknown): string {
  if (typeof field === 'string') return field.trim();
  const rec = asRecord(field);
  if (!rec) return '';
  const translations = asArray(rec.translation);
  if (translations.length === 0) return '';

  const english = translations.find((item) => {
    const t = asRecord(item);
    const lang = asString(t?.language)?.toLowerCase();
    return !lang || lang.startsWith('en');
  });

  const chosen = asRecord(english ?? translations[0]);
  return asString(chosen?.text) ?? '';
}

function mapAlertSeverity(raw: unknown): ServiceAlert['severity'] {
  const text = String(raw ?? '').toUpperCase();
  if (text.includes('SEVERE') || text.includes('EMERGENCY')) return 'severe';
  if (
    text.includes('WARNING') ||
    text.includes('MODERATE') ||
    text.includes('SIGNIFICANT')
  ) {
    return 'warning';
  }
  return 'info';
}

function epochToIso(raw: unknown): string | undefined {
  const ms = epochSecondsToMs(raw);
  return ms !== undefined ? new Date(ms).toISOString() : undefined;
}

export function parseServiceAlertsPayload(payload: unknown): ServiceAlert[] {
  const root = asRecord(payload);
  if (!root) return [];

  const entities = asArray(root.entity);
  const alerts: ServiceAlert[] = [];

  for (const rawEntity of entities) {
    const entity = asRecord(rawEntity);
    if (!entity) continue;

    const alertObj = asRecord(entity.alert);
    if (!alertObj) continue;

    const id = asString(entity.id) ?? `alert-${alerts.length + 1}`;
    const header = extractTranslatedText(alertObj.headerText ?? alertObj.header_text);
    const description = extractTranslatedText(
      alertObj.descriptionText ?? alertObj.description_text,
    );
    const url = extractTranslatedText(alertObj.url) || undefined;

    if (!header && !description) continue;

    const affectedLinesSet = new Set<LineId>();
    const affectedStopIdsSet = new Set<string>();
    const informed = asArray(alertObj.informedEntity ?? alertObj.informed_entity);

    for (const rawInf of informed) {
      const inf = asRecord(rawInf);
      if (!inf) continue;

      const routeId = asString(inf.routeId ?? inf.route_id);
      const stopId = asString(inf.stopId ?? inf.stop_id);

      const lineFromRoute = resolveLineId(routeId);
      if (lineFromRoute) {
        affectedLinesSet.add(lineFromRoute);
      }

      if (stopId) {
        const normalizedStop = normalizeStopId(stopId);
        affectedStopIdsSet.add(normalizedStop);
        const stopData = stopsById.get(normalizedStop);
        if (stopData) {
          for (const lid of stopData.lineIds) {
            affectedLinesSet.add(lid);
          }
        }
      }
    }

    if (affectedLinesSet.size === 0 && affectedStopIdsSet.size === 0) {
      const combined = `${header} ${description}`.toLowerCase();
      if (combined.includes('1 line')) affectedLinesSet.add('1');
      if (combined.includes('2 line')) affectedLinesSet.add('2');
    }

    const activePeriods = asArray(alertObj.activePeriod ?? alertObj.active_period);
    const firstPeriod = asRecord(activePeriods[0]);
    const activeFrom = epochToIso(firstPeriod?.start);
    const activeUntil = epochToIso(firstPeriod?.end);

    alerts.push({
      id,
      severity: mapAlertSeverity(alertObj.severityLevel ?? alertObj.severity_level),
      header: header || description.slice(0, 120),
      description: description || header,
      affectedLines: Array.from(affectedLinesSet),
      affectedStopIds:
        affectedStopIdsSet.size > 0 ? Array.from(affectedStopIdsSet) : undefined,
      activeFrom,
      activeUntil,
      url,
    });
  }

  return alerts;
}

export async function fetchServiceAlerts(): Promise<ServiceAlert[]> {
  const res = await fetch(ST_ALERTS_URL, {
    cache: 'no-store',
    headers: { Accept: 'application/json' },
  });

  if (!res.ok) {
    throw new Error(`Sound Transit alerts feed returned HTTP ${res.status}`);
  }

  const payload = (await res.json()) as unknown;
  return parseServiceAlertsPayload(payload);
}

export async function fetchServiceAlertsSafe(): Promise<{
  alerts: ServiceAlert[];
  stale: boolean;
  error?: string;
}> {
  try {
    const alerts = await fetchServiceAlerts();
    return { alerts, stale: false };
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'Unable to fetch Sound Transit service alerts';
    return { alerts: [], stale: true, error: message };
  }
}

// ---------------------------------------------------------------------------
// Direct GTFS-Realtime Protobuf Feeds
// ---------------------------------------------------------------------------

async function fetchFeedMessage(
  url: string,
  label: string,
): Promise<transit_realtime.FeedMessage> {
  const res = await fetch(url, {
    cache: 'no-store',
    headers: { Accept: 'application/x-protobuf, application/octet-stream, */*' },
  });

  if (!res.ok) {
    throw new Error(`${label} feed failed with HTTP ${res.status}`);
  }

  const arrayBuffer = await res.arrayBuffer();
  return transit_realtime.FeedMessage.decode(new Uint8Array(arrayBuffer));
}

function filterAlertsForTrain(
  alerts: ServiceAlert[],
  lineId: LineId,
  orderedStopIds: string[],
): ServiceAlert[] {
  const routeStopSet = new Set(orderedStopIds);
  return alerts.filter((alert) => {
    if (alert.affectedLines.includes(lineId)) {
      if (!alert.affectedStopIds || alert.affectedStopIds.length === 0) {
        return true;
      }
      // Keep alert if it applies to any stop on this line (or no non-line filter)
      return alert.affectedStopIds.some((sid) => routeStopSet.has(sid));
    }
    if (alert.affectedStopIds?.some((sid) => routeStopSet.has(sid))) {
      return true;
    }
    // System-wide alert with neither line nor stop restrictions
    return (
      alert.affectedLines.length === 0 &&
      (!alert.affectedStopIds || alert.affectedStopIds.length === 0)
    );
  });
}

export function normalizeGtfsRtFeeds(
  vehiclePositions: transit_realtime.IFeedMessage,
  tripUpdates: transit_realtime.IFeedMessage | null,
  alerts: ServiceAlert[],
  nowMs: number,
  lineFilter?: LineId,
  speedTracker?: SpeedTracker,
): TrainSnapshot[] {
  const tuByTripId = new Map<string, transit_realtime.ITripUpdate>();
  const tuByVehicleId = new Map<string, transit_realtime.ITripUpdate>();

  for (const entity of tripUpdates?.entity ?? []) {
    const tu = entity.tripUpdate;
    if (!tu) continue;
    const tid = stripAgencyPrefix(tu.trip?.tripId);
    if (tid) tuByTripId.set(tid, tu);
    const vid = stripAgencyPrefix(tu.vehicle?.id);
    if (vid) tuByVehicleId.set(vid, tu);
  }

  const trainsById = new Map<string, TrainSnapshot>();

  for (const entity of vehiclePositions.entity ?? []) {
    const vp = entity.vehicle;
    if (!vp) continue;

    const rawTripId = asString(vp.trip?.tripId);
    const tripId = rawTripId ? stripAgencyPrefix(rawTripId) : undefined;
    const rawVehicleId = asString(vp.vehicle?.id);
    const normalizedRawVehicleId = rawVehicleId ? stripAgencyPrefix(rawVehicleId) : undefined;

    const matchedTu =
      (tripId ? tuByTripId.get(tripId) : undefined) ??
      (normalizedRawVehicleId ? tuByVehicleId.get(normalizedRawVehicleId) : undefined);

    const routeIdRaw =
      asString(vp.trip?.routeId) ?? asString(matchedTu?.trip?.routeId);
    const lineId = resolveLineId(routeIdRaw);
    if (!lineId) continue;
    if (lineFilter && lineId !== lineFilter) continue;

    const identity = parseVehicleIdentity(
      vp.vehicle?.label ?? matchedTu?.vehicle?.label,
      vp.multiCarriageDetails,
    );

    const id =
      normalizedRawVehicleId ??
      identity.leadCar ??
      tripId ??
      asString(entity.id);
    if (!id) continue;

    const vehicleId = identity.leadCar ?? normalizedRawVehicleId;
    const stopTimes = extractOrderedStopTimes(matchedTu);
    const stuStopIds = stopTimes.map((st) => st.parentStopId);

    const vpStopId = normalizeStopId(vp.stopId);
    const phase = mapCurrentStatus(vp.currentStatus);

    const directionId = vp.trip?.directionId ?? matchedTu?.trip?.directionId;
    const direction = inferDirection(lineId, directionId, vpStopId, stuStopIds);

    const routeData = routesByLine[lineId];
    const orderedStopIds = routeData.stopIds[direction];

    // Resolve currentStopId and nextStopId from VP stopId + route sequence
    let vpStopIdx = orderedStopIds.indexOf(vpStopId);
    if (vpStopIdx < 0 && stuStopIds.length > 0) {
      vpStopIdx = orderedStopIds.indexOf(stuStopIds[0]);
    }
    if (vpStopIdx < 0) {
      vpStopIdx = 0;
    }

    let curIdx: number;
    let nextIdx: number;
    if (phase === 'STOPPED_AT') {
      curIdx = vpStopIdx;
      nextIdx = Math.min(orderedStopIds.length - 1, vpStopIdx + 1);
    } else {
      nextIdx = vpStopIdx;
      curIdx = Math.max(0, vpStopIdx - 1);
    }

    const currentStopId = orderedStopIds[curIdx] ?? orderedStopIds[0];
    const nextStopId = orderedStopIds[nextIdx] ?? currentStopId;

    const doorsOpen = phase === 'STOPPED_AT';
    const targetStopForDoors = phase === 'STOPPED_AT' ? currentStopId : nextStopId;
    const targetMeta = metaByStopId[targetStopForDoors] ?? metaByStopId[currentStopId];
    const targetStopData = stopsById.get(targetStopForDoors);

    const doorSide = getDoorSide(targetStopForDoors, direction);
    const stationCode = targetMeta?.stationCode;
    const sharedLines =
      targetMeta?.sharedLines ??
      (targetStopData && targetStopData.lineIds.length > 1
        ? targetStopData.lineIds
        : undefined);
    const connectToLine: LineId | null =
      sharedLines && sharedLines.length > 1
        ? sharedLines.find((l) => l !== lineId) ?? null
        : null;

    const airportStopIdx = orderedStopIds.findIndex(
      (sid) => metaByStopId[sid]?.servesAirport === true,
    );
    const servesAirport =
      lineId === '1' &&
      direction === 'SB' &&
      (targetMeta?.servesAirport === true ||
        (airportStopIdx >= 0 && curIdx <= airportStopIdx));

    // Resolve headsign from the last stop in TripUpdate if valid, else route terminus
    const lastStuStopId = stuStopIds[stuStopIds.length - 1];
    const lastStuStopName = lastStuStopId ? stopsById.get(lastStuStopId)?.name : undefined;
    const headsign = lastStuStopName ?? routeData.termini[direction].headsign;

    const upcomingStartIdx = phase === 'STOPPED_AT' ? curIdx : nextIdx;
    const dirSegmentSeconds = routeData.segmentSeconds?.[direction];
    const upcomingStops = matchedTu
      ? buildUpcomingStopsFromTripUpdate(
          orderedStopIds,
          dirSegmentSeconds,
          upcomingStartIdx,
          matchedTu,
          stopTimes,
          direction,
          phase,
          nowMs,
        )
      : buildFallbackEtas(
          orderedStopIds,
          dirSegmentSeconds,
          upcomingStartIdx,
          direction,
          phase,
          nowMs,
        );

    const etas = upcomingStops.slice(0, 6);

    let progressToNextStop = 0.5;
    if (phase === 'STOPPED_AT') {
      progressToNextStop = 0;
    } else if (phase === 'INCOMING_AT') {
      progressToNextStop = 0.9;
    } else if (etas[0]?.arrivalTimeIso) {
      const msAway = new Date(etas[0].arrivalTimeIso).getTime() - nowMs;
      progressToNextStop = clamp(1 - msAway / 180_000, 0.05, 0.85);
    }

    const lat = toFiniteNumber(getOwn(vp.position, 'latitude'));
    const lon = toFiniteNumber(getOwn(vp.position, 'longitude'));
    const speedMps = toFiniteNumber(getOwn(vp.position, 'speed'));
    const reportedSpeedMph =
      speedMps !== undefined ? Math.round(speedMps * 2.23694) : undefined;

    const entityTimestampMs = epochSecondsToMs(getOwn(vp, 'timestamp')) ?? nowMs;
    const speedEstimate = speedTracker
      ? speedTracker.update(id, {
          lat,
          lon,
          timestampMs: entityTimestampMs,
          phase,
          reportedSpeedMph,
          nowMs,
        })
      : reportedSpeedMph !== undefined
        ? { speedMph: reportedSpeedMph, speedSource: 'reported' as const }
        : {};
    const trainAlerts = filterAlertsForTrain(alerts, lineId, orderedStopIds);
    const transfers =
      targetMeta?.transfers ?? metaByStopId[currentStopId]?.transfers ?? [];

    const snapshot: TrainSnapshot = {
      id,
      vehicleId,
      carNumber: identity.leadCar,
      tripId,
      runNumber: identity.runNumber ?? (tripId ? tripId.slice(-4) : undefined),
      lineId,
      routeId: stripAgencyPrefix(routeIdRaw ?? routeData.routeId),
      direction,
      headsign,
      originStopId: orderedStopIds[0],
      terminusStopId: orderedStopIds[orderedStopIds.length - 1],
      phase,
      currentStopId,
      nextStopId,
      currentStopIndex: curIdx,
      totalStops: orderedStopIds.length,
      progressToNextStop,
      stationCode,
      sharedLines,
      connectToLine,
      servesAirport,
      doorSide,
      doorsOpen,
      etas,
      upcomingStops,
      alerts: trainAlerts,
      transfers,
      speedMph: speedEstimate.speedMph,
      speedSource: speedEstimate.speedSource,
      lat,
      lon,
      consistCars: identity.cars.length > 0 ? identity.cars.length : undefined,
      isSimulated: false,
      timestamp: new Date(entityTimestampMs).toISOString(),
    };

    trainsById.set(snapshot.id, snapshot);
  }

  return Array.from(trainsById.values()).sort((a, b) => {
    if (a.lineId !== b.lineId) return a.lineId.localeCompare(b.lineId);
    if (a.direction !== b.direction) return a.direction.localeCompare(b.direction);
    return a.currentStopIndex - b.currentStopIndex;
  });
}

export async function fetchLiveTrains(
  lineFilter?: LineId,
): Promise<TrainSnapshot[]> {
  const nowMs = Date.now();

  const [vpResult, tuResult, alertsResult] = await Promise.allSettled([
    fetchFeedMessage(ST_VEHICLE_POSITIONS_URL, 'GTFS-RT vehicle_positions'),
    fetchFeedMessage(ST_TRIP_UPDATES_URL, 'GTFS-RT trip_updates'),
    fetchServiceAlertsSafe(),
  ]);

  if (vpResult.status === 'rejected') {
    throw vpResult.reason instanceof Error
      ? vpResult.reason
      : new Error('Failed to fetch Sound Transit vehicle_positions.pb');
  }

  const tripUpdates = tuResult.status === 'fulfilled' ? tuResult.value : null;
  const alerts =
    alertsResult.status === 'fulfilled' ? alertsResult.value.alerts : [];

  return normalizeGtfsRtFeeds(
    vpResult.value,
    tripUpdates,
    alerts,
    nowMs,
    lineFilter,
    serverSpeedTracker,
  );
}

export async function fetchLiveTrainById(
  trainId: string,
): Promise<TrainSnapshot | null> {
  const decoded = decodeURIComponent(trainId);
  const stripped = stripAgencyPrefix(decoded);
  const trains = await fetchLiveTrains();
  return (
    trains.find(
      (t) =>
        t.id === decoded ||
        t.id === stripped ||
        t.vehicleId === decoded ||
        t.vehicleId === stripped ||
        t.carNumber === decoded ||
        t.tripId === decoded ||
        t.tripId === stripped ||
        stripAgencyPrefix(t.id) === stripped,
    ) ?? null
  );
}

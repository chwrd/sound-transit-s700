import routesJson from '@/data/generated/routes.json';
import stopsJson from '@/data/generated/stops.json';
import stationMetaJson from '@/data/stationMeta.json';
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

export const DEFAULT_OBA_BASE_URL = 'https://api.pugetsound.onebusaway.org';
export const ST_AGENCY_ID = '40';
export const ST_ALERTS_URL =
  'https://s3.amazonaws.com/st-service-alerts-prod/alerts_pb.json';
export const API_CACHE_CONTROL = 's-maxage=10, stale-while-revalidate=20';

export const MISSING_KEY_ERROR =
  'OBA_API_KEY is not configured. Set OBA_API_KEY in your server environment to enable live OneBusAway data.';

const routesByLine = routesJson as Record<LineId, RouteData>;
const stopsList = stopsJson as StopData[];
const metaByStopId = stationMetaJson as Record<string, StationMeta>;

const stopsById = new Map<string, StopData>(
  stopsList.map((stop) => [stop.id, stop])
);

export interface ObaConfig {
  apiKey: string;
  baseUrl: string;
}

export function getObaConfig(): ObaConfig | null {
  const apiKey = process.env.OBA_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }

  const rawBaseUrl = process.env.OBA_BASE_URL?.trim() || DEFAULT_OBA_BASE_URL;
  const baseUrl = rawBaseUrl.replace(/\/+$/, '');
  return { apiKey, baseUrl };
}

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
// Internal helpers for OneBusAway & GTFS-RT normalization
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

function asNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value)
    ? value
    : undefined;
}

function stripAgencyPrefix(id?: string): string {
  if (!id) return '';
  const idx = id.indexOf('_');
  return idx >= 0 ? id.slice(idx + 1) : id;
}

function normalizeStopId(rawId?: string): string {
  if (!rawId) return '';
  if (stopsById.has(rawId)) return rawId;
  const prefixed = `${ST_AGENCY_ID}_${rawId}`;
  if (stopsById.has(prefixed)) return prefixed;
  const stripped = stripAgencyPrefix(rawId);
  const rePrefixed = `${ST_AGENCY_ID}_${stripped}`;
  if (stopsById.has(rePrefixed)) return rePrefixed;
  return rawId;
}

function resolveLineId(
  routeId?: string,
  routeShortName?: string
): LineId | null {
  const candidates = [
    stripAgencyPrefix(routeId),
    routeId ?? '',
    routeShortName ?? '',
  ]
    .map((s) => s.toUpperCase().replace(/\s+/g, ''))
    .filter(Boolean);

  const line1RouteId = stripAgencyPrefix(routesByLine['1'].routeId).toUpperCase();
  const line2RouteId = stripAgencyPrefix(routesByLine['2'].routeId).toUpperCase();

  for (const c of candidates) {
    if (c === line2RouteId || c === '2LINE' || c === '2' || c.includes('EASTLINK')) {
      return '2';
    }
    if (
      c === line1RouteId ||
      c === '1LINE' ||
      c === '1' ||
      c === '100479' ||
      c === 'LINK'
    ) {
      return '1';
    }
  }

  return null;
}

function inferDirection(
  lineId: LineId,
  headsign: string | undefined,
  currentStopId: string,
  nextStopId: string
): DirectionId {
  const nbStops = routesByLine[lineId].stopIds.NB;
  const curIdx = nbStops.indexOf(currentStopId);
  const nextIdx = nbStops.indexOf(nextStopId);
  if (curIdx >= 0 && nextIdx >= 0 && curIdx !== nextIdx) {
    return nextIdx > curIdx ? 'NB' : 'SB';
  }

  const text = (headsign ?? '').toLowerCase();
  if (lineId === '1') {
    if (
      text.includes('angle lake') ||
      text.includes('seatac') ||
      text.includes('airport') ||
      text.includes('south')
    ) {
      return 'SB';
    }
    if (
      text.includes('lynnwood') ||
      text.includes('northgate') ||
      text.includes('north')
    ) {
      return 'NB';
    }
  } else {
    if (text.includes('south bellevue') || text.includes('west')) {
      return 'SB';
    }
    if (text.includes('redmond') || text.includes('overlake') || text.includes('east')) {
      return 'NB';
    }
  }

  return 'NB';
}

function mapPhase(status?: string): VehiclePhase {
  const normalized = (status ?? '').toUpperCase();
  if (
    normalized.includes('STOPPED') ||
    normalized === 'AT_STATION' ||
    normalized === 'BOARDING'
  ) {
    return 'STOPPED_AT';
  }
  if (normalized.includes('INCOMING') || normalized.includes('APPROACHING')) {
    return 'INCOMING_AT';
  }
  return 'IN_TRANSIT_TO';
}

function getDoorSide(stopId: string, direction: DirectionId): DoorSide {
  return metaByStopId[stopId]?.doorSide[direction] ?? 'left';
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function buildEtas(
  lineId: LineId,
  direction: DirectionId,
  startStopIndex: number,
  phase: VehiclePhase,
  scheduleDeviationSec: number,
  nowMs: number,
  nextStopTimeOffsetSec?: number
): EtaEntry[] {
  const stopIds = routesByLine[lineId].stopIds[direction];
  const etas: EtaEntry[] = [];
  const maxUpcoming = 6;

  for (let offset = 0; offset < maxUpcoming; offset++) {
    const idx = startStopIndex + offset;
    if (idx >= stopIds.length) break;

    const stopId = stopIds[idx];
    const stop = stopsById.get(stopId);
    const meta = metaByStopId[stopId];

    let etaMinutes: number;
    if (offset === 0) {
      if (phase === 'STOPPED_AT') {
        etaMinutes = 0;
      } else if (phase === 'INCOMING_AT') {
        etaMinutes = 1;
      } else if (
        typeof nextStopTimeOffsetSec === 'number' &&
        nextStopTimeOffsetSec >= 0
      ) {
        etaMinutes = Math.max(1, Math.round(nextStopTimeOffsetSec / 60));
      } else {
        etaMinutes = 2;
      }
    } else {
      const baseMinutes = (etas[0]?.etaMinutes ?? 1) + offset * 3;
      const delayAdjust = Math.round(scheduleDeviationSec / 60);
      etaMinutes = Math.max(offset, baseMinutes + Math.max(0, Math.min(delayAdjust, 15)));
    }

    etas.push({
      stopId,
      stopName: stop?.name ?? stopId,
      shortDisplayName: meta?.shortDisplayName,
      etaMinutes,
      arrivalTimeIso: new Date(nowMs + etaMinutes * 60_000).toISOString(),
      scheduled: false,
      doorSide: getDoorSide(stopId, direction),
    });
  }

  return etas;
}

// ---------------------------------------------------------------------------
// Upstream HTTP fetchers (uncached per Next.js 16 Cache Components rules)
// ---------------------------------------------------------------------------

async function fetchObaJson(
  path: string,
  params: Record<string, string | undefined>,
  config: ObaConfig
): Promise<UnknownRecord> {
  const url = new URL(`${config.baseUrl}${path}`);
  url.searchParams.set('key', config.apiKey);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) {
      url.searchParams.set(key, value);
    }
  }

  const res = await fetch(url.toString(), {
    cache: 'no-store',
    headers: { Accept: 'application/json' },
  });

  if (!res.ok) {
    throw new Error(`OneBusAway request failed with HTTP ${res.status} for ${path}`);
  }

  const json = (await res.json()) as unknown;
  const record = asRecord(json);
  if (!record) {
    throw new Error(`Unexpected OneBusAway JSON payload for ${path}`);
  }

  return record;
}

// ---------------------------------------------------------------------------
// GTFS-RT Service Alerts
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
  if (text.includes('WARNING') || text.includes('MODERATE') || text.includes('SIGNIFICANT')) {
    return 'warning';
  }
  return 'info';
}

function epochToIso(raw: unknown): string | undefined {
  const num =
    typeof raw === 'number'
      ? raw
      : typeof raw === 'string' && /^\d+$/.test(raw)
        ? Number(raw)
        : undefined;
  if (!num || !Number.isFinite(num) || num <= 0) return undefined;
  const ms = num > 1_000_000_000_000 ? num : num * 1000;
  return new Date(ms).toISOString();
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
      alertObj.descriptionText ?? alertObj.description_text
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

    // Check text fallback only if no entities matched a line
    if (affectedLinesSet.size === 0) {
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
      err instanceof Error ? err.message : 'Unable to fetch Sound Transit service alerts';
    return { alerts: [], stale: true, error: message };
  }
}

// ---------------------------------------------------------------------------
// Live OneBusAway train normalization
// ---------------------------------------------------------------------------

interface RefMaps {
  trips: Map<string, UnknownRecord>;
  routes: Map<string, UnknownRecord>;
}

function collectReferences(payload: UnknownRecord, refs: RefMaps): void {
  const data = asRecord(payload.data);
  const references = asRecord(data?.references);
  if (!references) return;

  for (const rawTrip of asArray(references.trips)) {
    const trip = asRecord(rawTrip);
    const id = asString(trip?.id);
    if (trip && id) refs.trips.set(id, trip);
  }

  for (const rawRoute of asArray(references.routes)) {
    const route = asRecord(rawRoute);
    const id = asString(route?.id);
    if (route && id) refs.routes.set(id, route);
  }
}

function normalizeVehicleEntry(
  entry: UnknownRecord,
  refs: RefMaps,
  alerts: ServiceAlert[],
  nowMs: number,
  fallbackRouteId?: string
): TrainSnapshot | null {
  const tripStatus = asRecord(entry.tripStatus ?? entry.status);
  const tripId =
    asString(tripStatus?.activeTripId) ??
    asString(entry.tripId) ??
    asString(entry.activeTripId);
  const tripRef = tripId ? refs.trips.get(tripId) : undefined;

  const routeId =
    asString(tripRef?.routeId) ??
    asString(entry.routeId) ??
    fallbackRouteId;
  const routeRef = routeId ? refs.routes.get(routeId) : undefined;
  const routeShortName = asString(routeRef?.shortName);

  const lineId = resolveLineId(routeId, routeShortName);
  if (!lineId) return null;

  const vehicleId = asString(entry.vehicleId) ?? asString(tripStatus?.vehicleId);
  const id = vehicleId ?? tripId ?? asString(entry.id);
  if (!id) return null;

  const rawClosestStop =
    asString(tripStatus?.closestStop) ?? asString(tripStatus?.lastKnownStopId);
  const rawNextStop = asString(tripStatus?.nextStop);

  const closestStopId = normalizeStopId(rawClosestStop);
  const nextStopIdCandidate = normalizeStopId(rawNextStop);

  const headsignFromTrip = asString(tripRef?.tripHeadsign);
  const direction = inferDirection(
    lineId,
    headsignFromTrip,
    closestStopId,
    nextStopIdCandidate
  );

  const routeData = routesByLine[lineId];
  const orderedStopIds = routeData.stopIds[direction];

  let nextIdx = orderedStopIds.indexOf(nextStopIdCandidate);
  let curIdx = orderedStopIds.indexOf(closestStopId);

  if (curIdx < 0 && nextIdx >= 0) {
    curIdx = Math.max(0, nextIdx - 1);
  } else if (nextIdx < 0 && curIdx >= 0) {
    nextIdx = Math.min(orderedStopIds.length - 1, curIdx + 1);
  } else if (curIdx < 0 && nextIdx < 0) {
    curIdx = 0;
    nextIdx = Math.min(1, orderedStopIds.length - 1);
  }

  const currentStopId = orderedStopIds[curIdx] ?? orderedStopIds[0];
  const nextStopId = orderedStopIds[nextIdx] ?? currentStopId;

  const phase = mapPhase(asString(tripStatus?.status ?? entry.phase));
  const doorsOpen = phase === 'STOPPED_AT';
  const targetStopForDoors = phase === 'STOPPED_AT' ? currentStopId : nextStopId;
  const doorSide = getDoorSide(targetStopForDoors, direction);

  const scheduleDeviation = asNumber(tripStatus?.scheduleDeviation) ?? 0;
  const nextStopTimeOffset = asNumber(tripStatus?.nextStopTimeOffset);
  const closestStopTimeOffset = asNumber(tripStatus?.closestStopTimeOffset);

  let progressToNextStop = 0.5;
  if (phase === 'STOPPED_AT') {
    progressToNextStop = 0;
  } else if (phase === 'INCOMING_AT') {
    progressToNextStop = 0.9;
  } else if (
    typeof nextStopTimeOffset === 'number' &&
    typeof closestStopTimeOffset === 'number' &&
    nextStopTimeOffset > closestStopTimeOffset
  ) {
    const span = nextStopTimeOffset - closestStopTimeOffset;
    progressToNextStop = clamp(-closestStopTimeOffset / span, 0.05, 0.85);
  }

  const position = asRecord(tripStatus?.position ?? entry.location);
  const lat = asNumber(position?.lat);
  const lon = asNumber(position?.lon);
  const speedMetersPerSec = asNumber(position?.speed);
  const speedMph =
    typeof speedMetersPerSec === 'number'
      ? Math.round(speedMetersPerSec * 2.23694)
      : undefined;

  const etaStartIndex = phase === 'STOPPED_AT' ? curIdx : nextIdx;
  const etas = buildEtas(
    lineId,
    direction,
    etaStartIndex,
    phase,
    scheduleDeviation,
    nowMs,
    nextStopTimeOffset
  );

  const lineAlerts = alerts.filter(
    (alert) =>
      alert.affectedLines.length === 0 || alert.affectedLines.includes(lineId)
  );

  const transfers =
    metaByStopId[targetStopForDoors]?.transfers ??
    metaByStopId[currentStopId]?.transfers ??
    [];

  return {
    id,
    vehicleId,
    tripId,
    runNumber: stripAgencyPrefix(tripId).slice(0, 6) || undefined,
    lineId,
    routeId: routeId ?? `${ST_AGENCY_ID}_${routeData.routeId}`,
    direction,
    headsign: headsignFromTrip ?? routeData.termini[direction].headsign,
    originStopId: orderedStopIds[0],
    terminusStopId: orderedStopIds[orderedStopIds.length - 1],
    phase,
    currentStopId,
    nextStopId,
    currentStopIndex: curIdx,
    totalStops: orderedStopIds.length,
    progressToNextStop,
    doorSide,
    doorsOpen,
    etas,
    alerts: lineAlerts,
    transfers,
    speedMph,
    lat,
    lon,
    isSimulated: false,
    timestamp: new Date(nowMs).toISOString(),
  };
}

export async function fetchLiveTrains(
  config: ObaConfig,
  lineFilter?: LineId
): Promise<TrainSnapshot[]> {
  const nowMs = Date.now();
  const refs: RefMaps = {
    trips: new Map(),
    routes: new Map(),
  };

  const targetLines: LineId[] = lineFilter ? [lineFilter] : ['1', '2'];

  const [alertsResult, vehiclesResult, ...tripRouteResults] =
    await Promise.allSettled([
      fetchServiceAlertsSafe(),
      fetchObaJson(
        `/api/where/vehicles-for-agency/${ST_AGENCY_ID}.json`,
        { includeReferences: 'true' },
        config
      ),
      ...targetLines.map((lid) =>
        fetchObaJson(
          `/api/where/trips-for-route/${ST_AGENCY_ID}_${routesByLine[lid].routeId}.json`,
          { includeStatus: 'true', includeReferences: 'true' },
          config
        )
      ),
    ]);

  const alerts =
    alertsResult.status === 'fulfilled' ? alertsResult.value.alerts : [];

  const trainsById = new Map<string, TrainSnapshot>();
  let anyUpstreamSucceeded = false;
  let lastError: unknown;

  if (vehiclesResult.status === 'fulfilled') {
    anyUpstreamSucceeded = true;
    const payload = vehiclesResult.value;
    collectReferences(payload, refs);
    const data = asRecord(payload.data);
    for (const rawVehicle of asArray(data?.list)) {
      const entry = asRecord(rawVehicle);
      if (!entry) continue;
      const snapshot = normalizeVehicleEntry(entry, refs, alerts, nowMs);
      if (snapshot && (!lineFilter || snapshot.lineId === lineFilter)) {
        trainsById.set(snapshot.id, snapshot);
      }
    }
  } else {
    lastError = vehiclesResult.reason;
  }

  tripRouteResults.forEach((result, idx) => {
    const lid = targetLines[idx];
    const fallbackRouteId = `${ST_AGENCY_ID}_${routesByLine[lid].routeId}`;
    if (result.status === 'fulfilled') {
      anyUpstreamSucceeded = true;
      const payload = result.value;
      collectReferences(payload, refs);
      const data = asRecord(payload.data);
      for (const rawTrip of asArray(data?.list)) {
        const entry = asRecord(rawTrip);
        if (!entry) continue;
        const snapshot = normalizeVehicleEntry(
          entry,
          refs,
          alerts,
          nowMs,
          fallbackRouteId
        );
        if (
          snapshot &&
          (!lineFilter || snapshot.lineId === lineFilter) &&
          !trainsById.has(snapshot.id)
        ) {
          trainsById.set(snapshot.id, snapshot);
        }
      }
    } else if (!lastError) {
      lastError = result.reason;
    }
  });

  if (!anyUpstreamSucceeded && lastError) {
    throw lastError instanceof Error
      ? lastError
      : new Error('All upstream OneBusAway requests failed');
  }

  return Array.from(trainsById.values()).sort((a, b) => {
    if (a.lineId !== b.lineId) return a.lineId.localeCompare(b.lineId);
    if (a.direction !== b.direction) return a.direction.localeCompare(b.direction);
    return a.currentStopIndex - b.currentStopIndex;
  });
}

export async function fetchLiveTrainById(
  config: ObaConfig,
  trainId: string
): Promise<TrainSnapshot | null> {
  const decoded = decodeURIComponent(trainId);
  const trains = await fetchLiveTrains(config);
  return (
    trains.find(
      (t) =>
        t.id === decoded ||
        t.vehicleId === decoded ||
        t.tripId === decoded ||
        stripAgencyPrefix(t.id) === stripAgencyPrefix(decoded)
    ) ?? null
  );
}

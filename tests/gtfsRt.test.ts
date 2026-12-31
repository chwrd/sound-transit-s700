import { transit_realtime } from 'gtfs-realtime-bindings';
import { afterEach, describe, expect, it, vi } from 'vitest';
import routesJson from '@/data/generated/routes.json';
import {
  API_CACHE_CONTROL,
  ST_ALERTS_URL,
  ST_TRIP_UPDATES_URL,
  ST_VEHICLE_POSITIONS_URL,
  apiResponseHeaders,
  fetchLiveTrainById,
  fetchLiveTrains,
  fetchServiceAlertsSafe,
  normalizeGtfsRtFeeds,
  normalizeStopId,
  parseLineParam,
  parseServiceAlertsPayload,
  stripAgencyPrefix,
} from '@/lib/gtfsRt';
import { SpeedTracker } from '@/lib/speed';
import { inferSeriesFromVehicleId, type LineId, type RouteData } from '@/lib/types';

const routes = routesJson as Record<LineId, RouteData>;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('gtfsRt helpers', () => {
  it('strips only leading numeric agency prefixes', () => {
    expect(stripAgencyPrefix('40_100479')).toBe('100479');
    expect(stripAgencyPrefix('40_E25-T2')).toBe('E25-T2');
    expect(stripAgencyPrefix('LLR_2026-10-19_100479_1008')).toBe('LLR_2026-10-19_100479_1008');
    expect(stripAgencyPrefix('SNDR_TL')).toBe('SNDR_TL');
    expect(stripAgencyPrefix('')).toBe('');
  });

  it('normalizes child platform and prefixed stop IDs to parent stations', () => {
    expect(normalizeStopId('C03')).toBe('C03');
    expect(normalizeStopId('40_C03')).toBe('C03');
    expect(normalizeStopId('E25-T2')).toBe('E25');
    expect(normalizeStopId('40_N17-T2')).toBe('N17');
    expect(normalizeStopId('99604')).toBe('N05');
    expect(normalizeStopId('990005')).toBe('N11');
  });

  it('validates line query params and returns expected cache headers', () => {
    expect(parseLineParam('1')).toBe('1');
    expect(parseLineParam('2')).toBe('2');
    expect(parseLineParam('3')).toBeUndefined();
    expect(parseLineParam('')).toBeUndefined();
    expect(parseLineParam(null)).toBeUndefined();
    expect(apiResponseHeaders()).toEqual({ 'Cache-Control': API_CACHE_CONTROL });
  });
});

describe('parseServiceAlertsPayload', () => {
  it('handles camelCase and snake_case GTFS-RT alert payloads', () => {
    const alerts = parseServiceAlertsPayload({
      entity: [
        {
          id: 'alert-1',
          alert: {
            severityLevel: 'SEVERE',
            headerText: {
              translation: [
                { language: 'es', text: 'Alerta' },
                { language: 'en', text: 'Signal outage near Westlake' },
              ],
            },
            descriptionText: {
              translation: [{ language: 'en', text: 'Expect delays.' }],
            },
            informedEntity: [{ routeId: '40_100479' }],
            activePeriod: [{ start: 1_700_000_000, end: 1_700_003_600 }],
            url: { translation: [{ language: 'en', text: 'https://example.org/a1' }] },
          },
        },
        {
          id: 'alert-2',
          alert: {
            severity_level: 'WARNING',
            header_text: {
              translation: [{ language: 'en', text: 'Minor 2 Line delay' }],
            },
            description_text: {
              translation: [{ language: 'en', text: 'Single tracking on 2 Line.' }],
            },
          },
        },
        {
          id: 'ignored-empty',
          alert: {},
        },
      ],
    });

    expect(alerts).toHaveLength(2);
    expect(alerts[0]).toMatchObject({
      id: 'alert-1',
      severity: 'severe',
      header: 'Signal outage near Westlake',
      description: 'Expect delays.',
      affectedLines: ['1'],
      activeFrom: new Date(1_700_000_000 * 1000).toISOString(),
      activeUntil: new Date(1_700_003_600 * 1000).toISOString(),
      url: 'https://example.org/a1',
    });
    expect(alerts[1]).toMatchObject({
      id: 'alert-2',
      severity: 'warning',
      affectedLines: ['2'],
    });
  });

  it('returns an empty list for malformed payloads', () => {
    expect(parseServiceAlertsPayload(null)).toEqual([]);
    expect(parseServiceAlertsPayload('bad')).toEqual([]);
    expect(parseServiceAlertsPayload({})).toEqual([]);
  });
});

describe('fetchServiceAlertsSafe', () => {
  it('returns stale: true and error on upstream HTTP failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('oops', { status: 500 })),
    );

    const result = await fetchServiceAlertsSafe();
    expect(result.alerts).toEqual([]);
    expect(result.stale).toBe(true);
    expect(result.error).toContain('HTTP 500');
  });
});

function makeFeedBytes(message: transit_realtime.IFeedMessage): Uint8Array {
  return transit_realtime.FeedMessage.encode(
    transit_realtime.FeedMessage.create(message),
  ).finish();
}

describe('normalizeGtfsRtFeeds & fetchLiveTrains', () => {
  const nowSec = 1_798_467_500;
  const nowMs = nowSec * 1000;

  const vpMessage: transit_realtime.IFeedMessage = {
    header: { gtfsRealtimeVersion: '2.0', timestamp: nowSec },
    entity: [
      {
        id: 'vp-1',
        vehicle: {
          trip: {
            tripId: 'LLR_WEEKDAY_100479_1008',
            routeId: '100479',
            directionId: 1,
          },
          stopId: '99604',
          currentStatus: transit_realtime.VehiclePosition.VehicleStopStatus.IN_TRANSIT_TO,
          timestamp: nowSec,
          position: { latitude: 47.64, longitude: -122.30 },
          vehicle: {
            id: '455.627546',
            label: '24 [287-311-247-278]',
          },
          multiCarriageDetails: [
            { id: '287', label: '287', carriageSequence: 1 },
            { id: '311', label: '311', carriageSequence: 2 },
          ],
        },
      },
      {
        id: 'vp-2',
        vehicle: {
          trip: {
            tripId: 'LLR_WEEKDAY_2LINE_4020',
            routeId: '40_2LINE',
            directionId: 0,
          },
          stopId: 'E25-T2',
          currentStatus: transit_realtime.VehiclePosition.VehicleStopStatus.STOPPED_AT,
          timestamp: nowSec,
          vehicle: {
            id: '462.857179',
            label: '34 [127-162]',
          },
          multiCarriageDetails: [
            { id: '127', label: '127', carriageSequence: 1 },
            { id: '162', label: '162', carriageSequence: 2 },
          ],
        },
      },
      {
        id: 'vp-sounder',
        vehicle: {
          trip: { tripId: 'SNDR_1', routeId: 'SNDR_TL', directionId: 0 },
          stopId: 'S_KE_SB',
          vehicle: { id: 'sndr-1', label: '1501' },
        },
      },
    ],
  };

  const tuMessage: transit_realtime.IFeedMessage = {
    header: { gtfsRealtimeVersion: '2.0', timestamp: nowSec },
    entity: [
      {
        id: 'tu-1',
        tripUpdate: {
          trip: {
            tripId: 'LLR_WEEKDAY_100479_1008',
            routeId: '100479',
            directionId: 1,
          },
          vehicle: { id: '455.627546', label: '24 [287-311-247-278]' },
          timestamp: nowSec,
          delay: 30,
          stopTimeUpdate: [
            {
              stopSequence: 19,
              stopId: '99604',
              arrival: { time: nowSec + 120, delay: 30 },
            },
            {
              stopSequence: 20,
              stopId: '990001',
              arrival: { time: nowSec + 300 },
            },
            {
              stopSequence: 27,
              stopId: 'N23-T1',
              arrival: { time: nowSec + 900 },
            },
          ],
        },
      },
    ],
  };

  it('filters to 1/2 Line, joins trip updates, preserves car IDs, and marks predicted ETAs', () => {
    const alerts = [
      {
        id: 'a-line1',
        severity: 'info' as const,
        header: '1 Line advisory',
        description: 'Minor delay.',
        affectedLines: ['1' as const],
      },
      {
        id: 'a-sounder',
        severity: 'warning' as const,
        header: 'Sounder parking closure',
        description: 'Kent Station lot closed.',
        affectedLines: [],
        affectedStopIds: ['S_KE_NB'],
      },
    ];

    const trains = normalizeGtfsRtFeeds(vpMessage, tuMessage, alerts, nowMs);
    expect(trains).toHaveLength(2);

    const line1 = trains.find((t) => t.lineId === '1')!;
    expect(line1).toMatchObject({
      id: '455.627546',
      vehicleId: '287',
      carNumber: '287',
      runNumber: '24',
      consistCars: 2,
      direction: 'NB',
      headsign: routes['1'].termini.NB.headsign,
      nextStopId: 'N05',
      currentStopId: 'N03',
      phase: 'IN_TRANSIT_TO',
      doorsOpen: false,
      isSimulated: false,
    });
    expect(inferSeriesFromVehicleId(line1.vehicleId)).toBe('series2');
    expect(line1.upcomingStops).toHaveLength(3);
    expect(line1.upcomingStops![0]).toMatchObject({
      stopId: 'N05',
      isPredicted: true,
      scheduled: false,
      delaySeconds: 30,
      etaMinutes: 2,
    });
    // Only the 1 Line alert attaches — Sounder alert is excluded
    expect(line1.alerts.map((a) => a.id)).toEqual(['a-line1']);

    // Unmatched 2 Line train falls back cleanly to static schedule ETAs
    const line2 = trains.find((t) => t.lineId === '2')!;
    expect(line2).toMatchObject({
      id: '462.857179',
      vehicleId: '127',
      direction: 'SB',
      currentStopId: 'E25',
      phase: 'STOPPED_AT',
      doorsOpen: true,
      stationCode: '62',
    });
    expect(inferSeriesFromVehicleId(line2.vehicleId)).toBe('series1');
    expect(line2.etas[0]).toMatchObject({
      stopId: 'E25',
      etaMinutes: 0,
      isPredicted: false,
      scheduled: true,
    });
    expect(line2.alerts).toEqual([]);
  });

  it('fetches protobuf feeds, filters by line, and finds train by id or car number', async () => {
    const vpBytes = makeFeedBytes(vpMessage);
    const tuBytes = makeFeedBytes(tuMessage);

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request) => {
        const url = String(input);
        if (url === ST_VEHICLE_POSITIONS_URL) {
          return new Response(Buffer.from(vpBytes), {
            status: 200,
            headers: { 'Content-Type': 'application/x-protobuf' },
          });
        }
        if (url === ST_TRIP_UPDATES_URL) {
          return new Response(Buffer.from(tuBytes), {
            status: 200,
            headers: { 'Content-Type': 'application/x-protobuf' },
          });
        }
        if (url === ST_ALERTS_URL) {
          return Response.json({ entity: [] });
        }
        return new Response('not found', { status: 404 });
      }),
    );

    const line1 = await fetchLiveTrains('1');
    expect(line1).toHaveLength(1);
    expect(line1[0].vehicleId).toBe('287');

    expect((await fetchLiveTrainById('455.627546'))?.lineId).toBe('1');
    expect((await fetchLiveTrainById('127'))?.lineId).toBe('2');
    expect(await fetchLiveTrainById('nonexistent')).toBeNull();
  });

  it('throws when vehicle_positions.pb fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request) => {
        if (String(input) === ST_ALERTS_URL) {
          return Response.json({ entity: [] });
        }
        return new Response('bad gateway', { status: 502 });
      }),
    );

    await expect(fetchLiveTrains('1')).rejects.toThrow(/HTTP 502/);
  });

  it('ignores protobufjs default zeros for unset speed/delay and reads assignedStopId', () => {
    const rawVp = makeFeedBytes({
      header: { gtfsRealtimeVersion: '2.0', timestamp: nowSec },
      entity: [
        {
          id: 'vp-unset',
          vehicle: {
            trip: { tripId: 'TRIP_UNSET', routeId: '2LINE', directionId: 0 },
            stopId: 'E27-T2',
            currentStatus: transit_realtime.VehiclePosition.VehicleStopStatus.IN_TRANSIT_TO,
            timestamp: nowSec,
            position: { latitude: 47.65, longitude: -122.13 },
            vehicle: { id: '463.1', label: '40 [130]' },
          },
        },
      ],
    });
    const rawTu = makeFeedBytes({
      header: { gtfsRealtimeVersion: '2.0', timestamp: nowSec },
      entity: [
        {
          id: 'tu-unset',
          tripUpdate: {
            trip: { tripId: 'TRIP_UNSET', routeId: '2LINE', directionId: 0 },
            timestamp: nowSec,
            delay: 49,
            stopTimeUpdate: [
              {
                stopSequence: 24,
                stopId: 'E27-T2',
                arrival: { time: nowSec + 120 },
              },
              {
                stopSequence: 26,
                stopId: '',
                stopTimeProperties: { assignedStopId: 'E31-T2' },
                arrival: { time: nowSec + 360 },
              },
            ],
          },
        },
      ],
    });

    const decodedVp = transit_realtime.FeedMessage.decode(rawVp);
    const decodedTu = transit_realtime.FeedMessage.decode(rawTu);
    const trains = normalizeGtfsRtFeeds(decodedVp, decodedTu, [], nowMs);

    expect(trains).toHaveLength(1);
    expect(trains[0].speedMph).toBeUndefined();
    expect(trains[0].speedSource).toBeUndefined();
    expect(trains[0].upcomingStops?.map((s) => s.stopId)).toEqual(['E27', 'E31']);
    expect(trains[0].upcomingStops?.[0].delaySeconds).toBe(49);
  });

  it('filters SKIPPED/NO_DATA updates, deduplicates consecutive parent stops, computes progress & airport/shared flags, and tracks speed', () => {
    const tracker = new SpeedTracker();
    const firstVp: transit_realtime.IFeedMessage = {
      header: { gtfsRealtimeVersion: '2.0', timestamp: nowSec - 15 },
      entity: [
        {
          id: 'vp-t1',
          vehicle: {
            trip: { tripId: 'TRIP_AIR', routeId: '100479', directionId: 0 },
            stopId: 'C03',
            currentStatus: transit_realtime.VehiclePosition.VehicleStopStatus.IN_TRANSIT_TO,
            timestamp: nowSec - 15,
            position: { latitude: 47.61, longitude: -122.33 },
            vehicle: { id: 'veh-1', label: '12 [250-251]' },
          },
        },
        {
          id: 'vp-inc',
          vehicle: {
            trip: { tripId: 'TRIP_INC', routeId: '2LINE', directionId: 1 },
            stopId: 'C03',
            currentStatus: transit_realtime.VehiclePosition.VehicleStopStatus.INCOMING_AT,
            timestamp: nowSec,
            vehicle: { id: 'veh-2', label: '09 [210-211]' },
          },
        },
      ],
    };
    const secondVp: transit_realtime.IFeedMessage = {
      ...firstVp,
      entity: [
        {
          ...firstVp.entity![0],
          vehicle: {
            ...firstVp.entity![0].vehicle!,
            timestamp: nowSec,
            position: { latitude: 47.6118, longitude: -122.33 },
          },
        },
        firstVp.entity![1],
      ],
    };
    const tu: transit_realtime.IFeedMessage = {
      header: { gtfsRealtimeVersion: '2.0', timestamp: nowSec },
      entity: [
        {
          id: 'tu-air',
          tripUpdate: {
            trip: { tripId: 'TRIP_AIR_OTHER', routeId: '100479', directionId: 0 },
            vehicle: { id: 'veh-1' }, // matched via vehicle.id fallback
            timestamp: nowSec,
            stopTimeUpdate: [
              {
                stopSequence: 1,
                stopId: '1108', // real Westlake child alias -> C03
                arrival: { time: nowSec + 90 },
              },
              {
                stopSequence: 2,
                stopId: '1121', // second Westlake child alias -> consecutive duplicate C03 deduped
                arrival: { time: nowSec + 95 },
              },
              {
                stopSequence: 3,
                stopId: 'C07',
                scheduleRelationship:
                  transit_realtime.TripUpdate.StopTimeUpdate.ScheduleRelationship.SKIPPED,
                arrival: { time: nowSec + 180 },
              },
              {
                stopSequence: 4,
                stopId: 'C09',
                scheduleRelationship:
                  transit_realtime.TripUpdate.StopTimeUpdate.ScheduleRelationship.NO_DATA,
                arrival: { time: nowSec + 240 },
              },
              {
                stopSequence: 5,
                stopId: 'C13',
                arrival: { time: nowSec + 300 },
              },
            ],
          },
        },
      ],
    };

    // Seed first sample, then compute speed on second sample
    normalizeGtfsRtFeeds(firstVp, tu, [], nowMs - 15_000, undefined, tracker);
    const trains = normalizeGtfsRtFeeds(secondVp, tu, [], nowMs, undefined, tracker);

    expect(trains).toHaveLength(2);
    // Sorted by lineId ('1' before '2')
    expect(trains[0].lineId).toBe('1');
    expect(trains[1].lineId).toBe('2');

    const line1 = trains[0];
    expect(line1.servesAirport).toBe(true);
    expect(line1.connectToLine).toBe('2');
    expect(line1.consistCars).toBe(2); // parsed from bracket label [250-251]
    expect(line1.speedMph).toBe(30);
    expect(line1.speedSource).toBe('estimated');
    expect(line1.progressToNextStop).toBe(0.5);
    expect(line1.upcomingStops?.map((s) => s.stopId)).toEqual(['C03', 'C13']);

    const line2 = trains[1];
    expect(line2.phase).toBe('INCOMING_AT');
    expect(line2.progressToNextStop).toBe(0.9);
    expect(line2.connectToLine).toBe('1');
  });

  it('degrades gracefully when trip_updates.pb and alerts_pb.json fail', async () => {
    const vpBytes = makeFeedBytes(vpMessage);
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request) => {
        const url = String(input);
        if (url === ST_VEHICLE_POSITIONS_URL) {
          return new Response(Buffer.from(vpBytes), {
            status: 200,
            headers: { 'Content-Type': 'application/x-protobuf' },
          });
        }
        return new Response('unavailable', { status: 503 });
      }),
    );

    const trains = await fetchLiveTrains('1');
    expect(trains).toHaveLength(1);
    expect(trains[0].etas[0].scheduled).toBe(true);
    expect(trains[0].alerts).toEqual([]);
  });

  it('parses alert edge cases: EMERGENCY, stop/text inference, non-English fallback, and Long timestamps', () => {
    const alerts = parseServiceAlertsPayload({
      entity: [
        {
          id: 'em-1',
          alert: {
            severityLevel: 'EMERGENCY',
            headerText: { translation: [{ language: 'es', text: 'Emergencia' }] },
            descriptionText: { translation: [{ language: 'es', text: 'Desalojar estación' }] },
            informedEntity: [{ stopId: '40_E25-T2' }],
            activePeriod: [{ start: { low: 1_700_000_000, high: 0, unsigned: true } }],
          },
        },
        {
          id: 'txt-1',
          alert: {
            severityLevel: 'MODERATE',
            headerText: '1 Line elevator outage',
            descriptionText: 'Elevator out of service at Capitol Hill.',
          },
        },
      ],
    });

    expect(alerts).toHaveLength(2);
    expect(alerts[0]).toMatchObject({
      id: 'em-1',
      severity: 'severe',
      header: 'Emergencia',
      affectedLines: ['2'],
      affectedStopIds: ['E25'],
      activeFrom: new Date(1_700_000_000 * 1000).toISOString(),
    });
    expect(alerts[1]).toMatchObject({
      id: 'txt-1',
      severity: 'warning',
      affectedLines: ['1'],
    });
  });

  it('matches trains by URL-encoded ID, agency prefix, or tripId in fetchLiveTrainById', async () => {
    const vpBytes = makeFeedBytes(vpMessage);
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request) => {
        const url = String(input);
        if (url === ST_VEHICLE_POSITIONS_URL) {
          return new Response(Buffer.from(vpBytes), { status: 200 });
        }
        if (url === ST_ALERTS_URL) {
          return Response.json({ entity: [] });
        }
        return new Response('err', { status: 503 });
      }),
    );

    expect((await fetchLiveTrainById(encodeURIComponent('40_455.627546')))?.lineId).toBe('1');
    expect((await fetchLiveTrainById('LLR_WEEKDAY_2LINE_4020'))?.lineId).toBe('2');
  });

  it('uses feed timestamp for INCOMING_AT and projects missing timestamps with real segmentSeconds', () => {
    const vp: transit_realtime.IFeedMessage = {
      header: { gtfsRealtimeVersion: '2.0', timestamp: nowSec },
      entity: [
        {
          id: 'vp-real-eta',
          vehicle: {
            trip: { tripId: 'TRIP_REAL_ETA', routeId: '100479', directionId: 1 },
            stopId: 'C35', // Tukwila Int'l Blvd NB -> next is Rainier Beach C29 (9 min)
            currentStatus: transit_realtime.VehiclePosition.VehicleStopStatus.INCOMING_AT,
            timestamp: nowSec,
            vehicle: { id: 'veh-real', label: '11 [250]' },
          },
        },
        {
          id: 'vp-fallback-eta',
          vehicle: {
            trip: { tripId: 'TRIP_FALLBACK_ONLY', routeId: '100479', directionId: 1 },
            stopId: 'C35',
            currentStatus: transit_realtime.VehiclePosition.VehicleStopStatus.STOPPED_AT,
            timestamp: nowSec,
            vehicle: { id: 'veh-fb', label: '15 [255]' },
          },
        },
      ],
    };

    const tu: transit_realtime.IFeedMessage = {
      header: { gtfsRealtimeVersion: '2.0', timestamp: nowSec },
      entity: [
        {
          id: 'tu-real-eta',
          tripUpdate: {
            trip: { tripId: 'TRIP_REAL_ETA', routeId: '100479', directionId: 1 },
            timestamp: nowSec,
            stopTimeUpdate: [
              { stopSequence: 5, stopId: 'C35', arrival: { time: nowSec + 180, delay: 60 } },
              // No eventMs on C29 -> projected from C35 using real 9-min (540s) segment!
              { stopSequence: 6, stopId: 'C29' },
            ],
          },
        },
      ],
    };

    const trains = normalizeGtfsRtFeeds(vp, tu, [], nowMs);
    const liveTrain = trains.find((t) => t.id === 'veh-real')!;
    // INCOMING_AT honors explicit 3-minute feed timestamp instead of forcing 1 min
    expect(liveTrain.upcomingStops?.[0]).toMatchObject({
      stopId: 'C35',
      etaMinutes: 3,
      isPredicted: true,
    });
    expect(liveTrain.upcomingStops?.[1]).toMatchObject({
      stopId: 'C29',
      etaMinutes: 12,
    });

    // Unmatched fallback accumulates real segmentSeconds (C35 -> C29 is 9 min)
    const fbTrain = trains.find((t) => t.id === 'veh-fb')!;
    expect(fbTrain.upcomingStops?.[0]).toMatchObject({
      stopId: 'C35',
      etaMinutes: 0,
      isPredicted: false,
    });
    expect(fbTrain.upcomingStops?.[1]).toMatchObject({
      stopId: 'C29',
      etaMinutes: Math.round(
        routes['1'].segmentSeconds!.NB[routes['1'].stopIds.NB.indexOf('C35')] / 60,
      ),
      isPredicted: false,
    });
  });
});

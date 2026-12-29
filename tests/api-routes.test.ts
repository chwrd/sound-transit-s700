import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { API_CACHE_CONTROL } from '@/lib/gtfsRt';
import type { TrainSnapshot } from '@/lib/types';

vi.mock('next/server', async (importOriginal) => {
  const actual = await importOriginal<typeof import('next/server')>();
  return {
    ...actual,
    connection: vi.fn().mockResolvedValue(undefined),
  };
});

import * as nextServer from 'next/server';
import * as gtfsRt from '@/lib/gtfsRt';
import { GET as getAlerts } from '@/app/api/alerts/route';
import { GET as getTrainById } from '@/app/api/train/[id]/route';
import { GET as getTrains } from '@/app/api/trains/route';

const sampleTrain: TrainSnapshot = {
  id: '455.627546',
  vehicleId: '287',
  carNumber: '287',
  lineId: '1',
  routeId: '100479',
  direction: 'NB',
  headsign: 'Lynnwood City Center',
  originStopId: 'S07',
  terminusStopId: 'N23',
  phase: 'IN_TRANSIT_TO',
  currentStopId: 'C03',
  nextStopId: 'N03',
  currentStopIndex: 16,
  totalStops: 27,
  progressToNextStop: 0.4,
  doorSide: 'left',
  doorsOpen: false,
  etas: [],
  upcomingStops: [],
  alerts: [],
  transfers: [],
  isSimulated: false,
  timestamp: '2026-12-28T13:00:00.000Z',
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('GET /api/alerts', () => {
  it('returns 200 with alerts and Cache-Control header on success', async () => {
    vi.spyOn(gtfsRt, 'fetchServiceAlertsSafe').mockResolvedValue({
      alerts: [
        {
          id: 'a1',
          severity: 'info',
          header: 'Normal service',
          description: 'Trains running on time.',
          affectedLines: ['1'],
        },
      ],
      stale: false,
    });

    const res = await getAlerts();
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe(API_CACHE_CONTROL);
    expect(nextServer.connection).toHaveBeenCalledTimes(1);
    const body = await res.json();
    expect(body.mode).toBe('live');
    expect(body.alerts).toHaveLength(1);
    expect(body.stale).toBeUndefined();
    expect(Number.isNaN(Date.parse(body.updatedAt))).toBe(false);
  });

  it('returns 502 with stale flag on upstream error', async () => {
    vi.spyOn(gtfsRt, 'fetchServiceAlertsSafe').mockResolvedValue({
      alerts: [],
      stale: true,
      error: 'Upstream failed',
    });

    const res = await getAlerts();
    expect(res.status).toBe(502);
    const body = await res.json();
    expect(body.stale).toBe(true);
    expect(body.error).toBe('Upstream failed');
  });
});

describe('GET /api/trains', () => {
  it('returns 200 with trains for requested line without any API key', async () => {
    const fetchSpy = vi
      .spyOn(gtfsRt, 'fetchLiveTrains')
      .mockResolvedValue([sampleTrain]);

    const req = new NextRequest('http://localhost:3000/api/trains?line=1');
    const res = await getTrains(req);
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe(API_CACHE_CONTROL);
    expect(nextServer.connection).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledWith('1');
    const body = await res.json();
    expect(body.trains).toHaveLength(1);
    expect(body.trains[0].id).toBe('455.627546');
  });

  it('ignores invalid line query parameters and calls fetchLiveTrains(undefined)', async () => {
    const fetchSpy = vi
      .spyOn(gtfsRt, 'fetchLiveTrains')
      .mockResolvedValue([sampleTrain]);

    const req = new NextRequest('http://localhost:3000/api/trains?line=99');
    const res = await getTrains(req);
    expect(res.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledWith(undefined);
  });

  it('returns 502 when fetchLiveTrains throws', async () => {
    vi.spyOn(gtfsRt, 'fetchLiveTrains').mockRejectedValue(
      new Error('GTFS-RT vehicle_positions feed failed with HTTP 502'),
    );

    const req = new NextRequest('http://localhost:3000/api/trains');
    const res = await getTrains(req);
    expect(res.status).toBe(502);
    const body = await res.json();
    expect(body.error).toContain('HTTP 502');
    expect(body.stale).toBe(true);
  });
});

describe('GET /api/train/[id]', () => {
  it('returns 404 when train is not found', async () => {
    vi.spyOn(gtfsRt, 'fetchLiveTrainById').mockResolvedValue(null);

    const req = new NextRequest('http://localhost:3000/api/train/missing');
    const res = await getTrainById(req, { params: Promise.resolve({ id: 'missing' }) });
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.train).toBeNull();
    expect(body.error).toContain('missing');
  });

  it('returns 200 with matching train detail', async () => {
    vi.spyOn(gtfsRt, 'fetchLiveTrainById').mockResolvedValue(sampleTrain);

    const req = new NextRequest('http://localhost:3000/api/train/455.627546');
    const res = await getTrainById(req, { params: Promise.resolve({ id: '455.627546' }) });
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe(API_CACHE_CONTROL);
    const body = await res.json();
    expect(body.train?.id).toBe('455.627546');
  });

  it('returns 502 when fetchLiveTrainById throws', async () => {
    vi.spyOn(gtfsRt, 'fetchLiveTrainById').mockRejectedValue(
      new Error('Upstream protobuf error'),
    );

    const req = new NextRequest('http://localhost:3000/api/train/455.627546');
    const res = await getTrainById(req, { params: Promise.resolve({ id: '455.627546' }) });
    expect(res.status).toBe(502);
    const body = await res.json();
    expect(body.stale).toBe(true);
    expect(body.error).toBe('Upstream protobuf error');
  });
});

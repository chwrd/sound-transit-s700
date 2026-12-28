import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { API_CACHE_CONTROL, MISSING_KEY_ERROR } from '@/lib/oba';
import type { TrainSnapshot } from '@/lib/types';

vi.mock('next/server', async (importOriginal) => {
  const actual = await importOriginal<typeof import('next/server')>();
  return {
    ...actual,
    connection: vi.fn().mockResolvedValue(undefined),
  };
});

import * as oba from '@/lib/oba';
import { GET as getAlerts } from '@/app/api/alerts/route';
import { GET as getTrainById } from '@/app/api/train/[id]/route';
import { GET as getTrains } from '@/app/api/trains/route';

const sampleTrain: TrainSnapshot = {
  id: '40_237B',
  vehicleId: '40_237B',
  lineId: '1',
  routeId: '40_100479',
  direction: 'NB',
  headsign: 'Lynnwood City Center',
  originStopId: '40_99914',
  terminusStopId: '40_99610',
  phase: 'IN_TRANSIT_TO',
  currentStopId: '40_99901',
  nextStopId: '40_99603',
  currentStopIndex: 10,
  totalStops: 27,
  progressToNextStop: 0.4,
  doorSide: 'left',
  doorsOpen: false,
  etas: [],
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
    vi.spyOn(oba, 'fetchServiceAlertsSafe').mockResolvedValue({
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
    const body = await res.json();
    expect(body.mode).toBe('live');
    expect(body.alerts).toHaveLength(1);
    expect(body.stale).toBeUndefined();
  });

  it('returns 502 with stale flag on upstream error', async () => {
    vi.spyOn(oba, 'fetchServiceAlertsSafe').mockResolvedValue({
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
  it('returns 503 when OBA_API_KEY is not configured', async () => {
    vi.spyOn(oba, 'getObaConfig').mockReturnValue(null);

    const req = new NextRequest('http://localhost:3000/api/trains?line=1');
    const res = await getTrains(req);
    expect(res.status).toBe(503);
    expect(res.headers.get('Cache-Control')).toBe(API_CACHE_CONTROL);
    const body = await res.json();
    expect(body.error).toBe(MISSING_KEY_ERROR);
    expect(body.stale).toBe(true);
  });

  it('returns 200 with trains for requested line', async () => {
    vi.spyOn(oba, 'getObaConfig').mockReturnValue({
      apiKey: 'test-key',
      baseUrl: 'https://oba.test',
    });
    const fetchSpy = vi
      .spyOn(oba, 'fetchLiveTrains')
      .mockResolvedValue([sampleTrain]);

    const req = new NextRequest('http://localhost:3000/api/trains?line=1');
    const res = await getTrains(req);
    expect(res.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledWith(
      { apiKey: 'test-key', baseUrl: 'https://oba.test' },
      '1'
    );
    const body = await res.json();
    expect(body.trains).toHaveLength(1);
    expect(body.trains[0].id).toBe('40_237B');
  });

  it('returns 502 when fetchLiveTrains throws', async () => {
    vi.spyOn(oba, 'getObaConfig').mockReturnValue({
      apiKey: 'test-key',
      baseUrl: 'https://oba.test',
    });
    vi.spyOn(oba, 'fetchLiveTrains').mockRejectedValue(new Error('OBA down'));

    const req = new NextRequest('http://localhost:3000/api/trains');
    const res = await getTrains(req);
    expect(res.status).toBe(502);
    const body = await res.json();
    expect(body.error).toBe('OBA down');
    expect(body.stale).toBe(true);
  });
});

describe('GET /api/train/[id]', () => {
  it('returns 503 when OBA_API_KEY is missing', async () => {
    vi.spyOn(oba, 'getObaConfig').mockReturnValue(null);

    const req = new NextRequest('http://localhost:3000/api/train/40_237B');
    const res = await getTrainById(req, { params: Promise.resolve({ id: '40_237B' }) });
    expect(res.status).toBe(503);
  });

  it('returns 404 when train is not found', async () => {
    vi.spyOn(oba, 'getObaConfig').mockReturnValue({
      apiKey: 'test-key',
      baseUrl: 'https://oba.test',
    });
    vi.spyOn(oba, 'fetchLiveTrainById').mockResolvedValue(null);

    const req = new NextRequest('http://localhost:3000/api/train/missing');
    const res = await getTrainById(req, { params: Promise.resolve({ id: 'missing' }) });
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.train).toBeNull();
    expect(body.error).toContain('missing');
  });

  it('returns 200 with matching train detail', async () => {
    vi.spyOn(oba, 'getObaConfig').mockReturnValue({
      apiKey: 'test-key',
      baseUrl: 'https://oba.test',
    });
    vi.spyOn(oba, 'fetchLiveTrainById').mockResolvedValue(sampleTrain);

    const req = new NextRequest('http://localhost:3000/api/train/40_237B');
    const res = await getTrainById(req, { params: Promise.resolve({ id: '40_237B' }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.train?.id).toBe('40_237B');
  });
});

import { NextRequest, NextResponse, connection } from 'next/server';
import {
  MISSING_KEY_ERROR,
  apiResponseHeaders,
  fetchLiveTrains,
  getObaConfig,
  parseLineParam,
} from '@/lib/oba';
import type { TrainsApiResponse } from '@/lib/types';

export async function GET(request: NextRequest) {
  await connection();

  const updatedAt = new Date().toISOString();
  const config = getObaConfig();

  if (!config) {
    const body: TrainsApiResponse = {
      trains: [],
      mode: 'live',
      updatedAt,
      stale: true,
      error: MISSING_KEY_ERROR,
    };
    return NextResponse.json(body, {
      status: 503,
      headers: apiResponseHeaders(),
    });
  }

  const lineFilter = parseLineParam(request.nextUrl.searchParams.get('line'));

  try {
    const trains = await fetchLiveTrains(config, lineFilter);
    const body: TrainsApiResponse = {
      trains,
      mode: 'live',
      updatedAt: new Date().toISOString(),
    };
    return NextResponse.json(body, {
      status: 200,
      headers: apiResponseHeaders(),
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to fetch live train data';
    const body: TrainsApiResponse = {
      trains: [],
      mode: 'live',
      updatedAt: new Date().toISOString(),
      stale: true,
      error: message,
    };
    return NextResponse.json(body, {
      status: 502,
      headers: apiResponseHeaders(),
    });
  }
}

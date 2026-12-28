import { NextRequest, NextResponse, connection } from 'next/server';
import {
  MISSING_KEY_ERROR,
  apiResponseHeaders,
  fetchLiveTrainById,
  getObaConfig,
} from '@/lib/oba';
import type { TrainDetailApiResponse } from '@/lib/types';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  await connection();

  const { id } = await context.params;
  const updatedAt = new Date().toISOString();
  const config = getObaConfig();

  if (!config) {
    const body: TrainDetailApiResponse = {
      train: null,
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

  try {
    const train = await fetchLiveTrainById(config, id);
    if (!train) {
      const body: TrainDetailApiResponse = {
        train: null,
        mode: 'live',
        updatedAt: new Date().toISOString(),
        error: `Train '${id}' not found`,
      };
      return NextResponse.json(body, {
        status: 404,
        headers: apiResponseHeaders(),
      });
    }

    const body: TrainDetailApiResponse = {
      train,
      mode: 'live',
      updatedAt: new Date().toISOString(),
    };
    return NextResponse.json(body, {
      status: 200,
      headers: apiResponseHeaders(),
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to fetch live train details';
    const body: TrainDetailApiResponse = {
      train: null,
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

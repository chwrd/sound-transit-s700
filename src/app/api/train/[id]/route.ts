import { NextRequest, NextResponse, connection } from 'next/server';
import { apiResponseHeaders, fetchLiveTrainById } from '@/lib/gtfsRt';
import type { TrainDetailApiResponse } from '@/lib/types';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  await connection();

  const { id } = await context.params;

  try {
    const train = await fetchLiveTrainById(id);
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

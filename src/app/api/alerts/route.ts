import { NextResponse, connection } from 'next/server';
import {
  apiResponseHeaders,
  fetchServiceAlertsSafe,
} from '@/lib/gtfsRt';
import type { AlertsApiResponse } from '@/lib/types';

export async function GET() {
  await connection();

  const { alerts, stale, error } = await fetchServiceAlertsSafe();
  const body: AlertsApiResponse = {
    alerts,
    mode: 'live',
    updatedAt: new Date().toISOString(),
    stale: stale || undefined,
    error,
  };

  return NextResponse.json(body, {
    status: error ? 502 : 200,
    headers: apiResponseHeaders(),
  });
}

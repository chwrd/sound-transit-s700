/**
 * Syncs Sound Transit standalone rail GTFS data into:
 * - src/data/generated/routes.json
 * - src/data/generated/stops.json
 * - src/data/generated/gtfsLookup.json
 *
 * Uses Sound Transit's standalone rail GTFS feed:
 *   https://www.soundtransit.org/GTFS-rail/40_gtfs.zip
 *
 * Zero third-party runtime dependencies: uses Node.js built-ins only.
 * Run with Node 22.6+ type stripping or tsx:
 *   node --experimental-strip-types scripts/sync-gtfs.ts
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import type { DirectionId, LineId, RouteData, StopData } from '../src/lib/types';

const GTFS_RAIL_URL = 'https://www.soundtransit.org/GTFS-rail/40_gtfs.zip';
const OUT_DIR = path.resolve(process.cwd(), 'src/data/generated');

const LINE_CONFIG: Record<
  LineId,
  { routeMatch: string[]; defaultColor: string; defaultTextColor: string; label: string }
> = {
  '1': {
    routeMatch: ['1 line', '100479', 'link'],
    defaultColor: '#28813f',
    defaultTextColor: '#ffffff',
    label: '1 Line',
  },
  '2': {
    routeMatch: ['2 line', '2line', 'east link'],
    defaultColor: '#007cad',
    defaultTextColor: '#ffffff',
    label: '2 Line',
  },
};

type CsvRow = Record<string, string>;

/** Minimal ZIP reader supporting stored (0) and deflated (8) entries via Central Directory. */
function readZipEntries(zipBuffer: Buffer): Map<string, Buffer> {
  const entries = new Map<string, Buffer>();
  // Locate End of Central Directory record (signature 0x06054b50)
  const eocdSig = 0x06054b50;
  let eocdOffset = -1;
  const minOffset = Math.max(0, zipBuffer.length - 65557);
  for (let i = zipBuffer.length - 22; i >= minOffset; i -= 1) {
    if (zipBuffer.readUInt32LE(i) === eocdSig) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error('Invalid ZIP archive: End of Central Directory not found.');
  }

  const totalEntries = zipBuffer.readUInt16LE(eocdOffset + 10);
  const cdOffset = zipBuffer.readUInt32LE(eocdOffset + 16);
  const cdSig = 0x02014b50;
  const lfhSig = 0x04034b50;

  let offset = cdOffset;
  for (let i = 0; i < totalEntries; i += 1) {
    if (zipBuffer.readUInt32LE(offset) !== cdSig) {
      throw new Error(`Invalid ZIP central directory signature at offset ${offset}.`);
    }
    const method = zipBuffer.readUInt16LE(offset + 10);
    const compressedSize = zipBuffer.readUInt32LE(offset + 20);
    const fileNameLen = zipBuffer.readUInt16LE(offset + 28);
    const extraLen = zipBuffer.readUInt16LE(offset + 30);
    const commentLen = zipBuffer.readUInt16LE(offset + 32);
    const localHeaderOffset = zipBuffer.readUInt32LE(offset + 42);

    const fileName = zipBuffer.toString('utf8', offset + 46, offset + 46 + fileNameLen);
    offset += 46 + fileNameLen + extraLen + commentLen;

    if (fileName.endsWith('/')) continue;
    if (zipBuffer.readUInt32LE(localHeaderOffset) !== lfhSig) {
      throw new Error(`Invalid ZIP local file header for ${fileName}.`);
    }

    const lfhNameLen = zipBuffer.readUInt16LE(localHeaderOffset + 26);
    const lfhExtraLen = zipBuffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + lfhNameLen + lfhExtraLen;
    const rawData = zipBuffer.subarray(dataStart, dataStart + compressedSize);

    if (method === 0) {
      entries.set(fileName, rawData);
    } else if (method === 8) {
      entries.set(fileName, zlib.inflateRawSync(rawData));
    } else {
      throw new Error(`Unsupported ZIP compression method ${method} for ${fileName}.`);
    }
  }

  return entries;
}

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current);
  return fields;
}

function parseCsv(buffer: Buffer | undefined): CsvRow[] {
  if (!buffer) return [];
  const text = buffer.toString('utf8').replace(/^\uFEFF/, '');
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const headers = parseCsvLine(lines[0]).map((h) => h.trim());
  const rows: CsvRow[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const values = parseCsvLine(lines[i]);
    const row: CsvRow = {};
    for (let j = 0; j < headers.length; j += 1) {
      row[headers[j]] = (values[j] ?? '').trim();
    }
    rows.push(row);
  }
  return rows;
}

function normalizeHex(color: string | undefined, fallback: string): string {
  if (!color) return fallback;
  const cleaned = color.startsWith('#') ? color : `#${color}`;
  return /^#[0-9a-fA-F]{6}$/.test(cleaned) ? cleaned.toLowerCase() : fallback;
}

function detectLineId(route: CsvRow): LineId | null {
  // Exclude replacement shuttle buses (route_type 3)
  if ((route.route_type ?? '').trim() === '3') return null;

  const routeId = (route.route_id ?? '').toLowerCase();
  const shortName = (route.route_short_name ?? '').toLowerCase();
  const longName = (route.route_long_name ?? '').toLowerCase();
  const haystack = `${routeId} ${shortName} ${longName}`;

  if (shortName === '2 line' || shortName === '2' || routeId.includes('2line') || haystack.includes('east link')) {
    return '2';
  }
  if (
    shortName === '1 line' ||
    shortName === '1' ||
    routeId === '100479' ||
    LINE_CONFIG['1'].routeMatch.some((m) => haystack.includes(m))
  ) {
    return '1';
  }
  return null;
}

interface GtfsLookup {
  childStopToParent: Record<string, string>;
  routeDirectionMap: Record<LineId, Record<'0' | '1', DirectionId>>;
}

function parseGtfsTimeToSeconds(raw: string | undefined): number | null {
  if (!raw) return null;
  const match = raw.trim().match(/^(\d+):(\d{2}):(\d{2})$/);
  if (!match) return null;
  const hours = Number.parseInt(match[1], 10);
  const minutes = Number.parseInt(match[2], 10);
  const seconds = Number.parseInt(match[3], 10);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes) || !Number.isFinite(seconds)) {
    return null;
  }
  return hours * 3600 + minutes * 60 + seconds;
}

function median(values: number[], fallback: number): number {
  if (values.length === 0) return fallback;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const raw = sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return Math.round(raw);
}

function buildGtfsOutput(entries: Map<string, Buffer>): {
  routes: Record<LineId, RouteData>;
  stops: StopData[];
  lookup: GtfsLookup;
} {
  const routeRows = parseCsv(entries.get('routes.txt'));
  const stopRows = parseCsv(entries.get('stops.txt'));
  const tripRows = parseCsv(entries.get('trips.txt'));
  const stopTimeRows = parseCsv(entries.get('stop_times.txt'));

  const stopsById = new Map<string, CsvRow>();
  for (const s of stopRows) {
    if (s.stop_id) stopsById.set(s.stop_id, s);
  }

  const resolveParentStopId = (stopId: string): string => {
    const row = stopsById.get(stopId);
    if (row?.parent_station && stopsById.has(row.parent_station)) {
      return row.parent_station;
    }
    return stopId;
  };

  // Group stop_times by trip_id (keeping arrival/departure seconds for segment durations)
  const stopTimesByTrip = new Map<
    string,
    Array<{ stopId: string; seq: number; arrivalSec: number | null; departureSec: number | null }>
  >();
  for (const st of stopTimeRows) {
    if (!st.trip_id || !st.stop_id) continue;
    const seq = Number.parseInt(st.stop_sequence ?? '0', 10);
    const list = stopTimesByTrip.get(st.trip_id) ?? [];
    list.push({
      stopId: resolveParentStopId(st.stop_id),
      seq: Number.isNaN(seq) ? 0 : seq,
      arrivalSec: parseGtfsTimeToSeconds(st.arrival_time),
      departureSec: parseGtfsTimeToSeconds(st.departure_time),
    });
    stopTimesByTrip.set(st.trip_id, list);
  }

  const selectedRouteRow = new Map<LineId, CsvRow>();
  for (const r of routeRows) {
    const lineId = detectLineId(r);
    if (lineId && !selectedRouteRow.has(lineId)) {
      selectedRouteRow.set(lineId, r);
    }
  }

  const routesOut = {} as Record<LineId, RouteData>;
  const routeDirectionMap = {} as Record<LineId, Record<'0' | '1', DirectionId>>;
  const stopLineMap = new Map<string, Set<LineId>>();
  const stopSeqMap = new Map<string, StopData['sequences']>();

  for (const lineId of ['1', '2'] as LineId[]) {
    const r = selectedRouteRow.get(lineId);
    if (!r) {
      throw new Error(`Could not find route for ${lineId} Line in GTFS routes.txt.`);
    }
    const routeTrips = tripRows.filter((t) => t.route_id === r.route_id);
    const pickRepresentativeStops = (dirValue: string): string[] => {
      let best: string[] = [];
      for (const trip of routeTrips) {
        if ((trip.direction_id ?? '') !== dirValue) continue;
        const times = stopTimesByTrip.get(trip.trip_id);
        if (!times || times.length <= best.length) continue;
        const ordered = [...times].sort((a, b) => a.seq - b.seq).map((item) => item.stopId);
        // Deduplicate consecutive identical parent stations
        best = ordered.filter((id, idx) => idx === 0 || id !== ordered[idx - 1]);
      }
      return best;
    };

    const dir0 = pickRepresentativeStops('0');
    const dir1 = pickRepresentativeStops('1');

    // Infer NB vs SB by latitude (northmost terminus last for NB)
    const getLat = (stopId: string): number => Number.parseFloat(stopsById.get(stopId)?.stop_lat ?? '0');
    let nbStops = dir0;
    let sbStops = dir1;
    let dirMap: Record<'0' | '1', DirectionId> = { '0': 'NB', '1': 'SB' };
    if (dir0.length >= 2 && dir1.length >= 2) {
      const dir0NetNorth = getLat(dir0[dir0.length - 1]) - getLat(dir0[0]);
      if (dir0NetNorth < 0) {
        nbStops = dir1;
        sbStops = dir0;
        dirMap = { '0': 'SB', '1': 'NB' };
      }
    } else if (dir0.length >= 2) {
      nbStops = dir0;
      sbStops = [...dir0].reverse();
      dirMap = { '0': 'NB', '1': 'SB' };
    } else if (dir1.length >= 2) {
      nbStops = dir1;
      sbStops = [...dir1].reverse();
      dirMap = { '0': 'SB', '1': 'NB' };
    }
    routeDirectionMap[lineId] = dirMap;

    const recordSeq = (direction: DirectionId, ids: string[]): void => {
      ids.forEach((id, idx) => {
        const lines = stopLineMap.get(id) ?? new Set<LineId>();
        lines.add(lineId);
        stopLineMap.set(id, lines);

        const seqs = stopSeqMap.get(id) ?? {};
        const lineSeqs = seqs[lineId] ?? {};
        lineSeqs[direction] = idx + 1;
        seqs[lineId] = lineSeqs;
        stopSeqMap.set(id, seqs);
      });
    };

    recordSeq('NB', nbStops);
    recordSeq('SB', sbStops);

    const computeSegmentSeconds = (orderedStopIds: string[]): number[] => {
      if (orderedStopIds.length < 2) return [];
      const pairIndex = new Map<string, number>();
      for (let i = 0; i < orderedStopIds.length - 1; i += 1) {
        pairIndex.set(`${orderedStopIds[i]}->${orderedStopIds[i + 1]}`, i);
      }
      const samples: number[][] = Array.from(
        { length: orderedStopIds.length - 1 },
        () => [],
      );
      for (const trip of routeTrips) {
        const times = stopTimesByTrip.get(trip.trip_id);
        if (!times || times.length < 2) continue;
        const sorted = [...times].sort((a, b) => a.seq - b.seq);
        const deduped = sorted.filter(
          (item, idx) => idx === 0 || item.stopId !== sorted[idx - 1].stopId,
        );
        for (let i = 0; i < deduped.length - 1; i += 1) {
          const segIdx = pairIndex.get(`${deduped[i].stopId}->${deduped[i + 1].stopId}`);
          if (segIdx === undefined) continue;
          // Arrival-to-arrival includes station dwell so multi-hop ETAs match timetable totals.
          const fromSec = deduped[i].arrivalSec ?? deduped[i].departureSec;
          const toSec = deduped[i + 1].arrivalSec ?? deduped[i + 1].departureSec;
          if (fromSec === null || toSec === null) continue;
          const delta = toSec - fromSec;
          if (delta > 0 && delta <= 1800) {
            samples[segIdx].push(delta);
          }
        }
      }
      return samples.map((list) => median(list, 180));
    };

    const segmentSeconds: Record<DirectionId, number[]> = {
      NB: computeSegmentSeconds(nbStops),
      SB: computeSegmentSeconds(sbStops),
    };

    const nbTermId = nbStops[nbStops.length - 1] ?? '';
    const sbTermId = sbStops[sbStops.length - 1] ?? '';
    const cfg = LINE_CONFIG[lineId];

    routesOut[lineId] = {
      lineId,
      routeId: r.route_id,
      shortName: r.route_short_name || cfg.label,
      longName:
        r.route_long_name ||
        `${stopsById.get(nbTermId)?.stop_name ?? 'North'} - ${stopsById.get(sbTermId)?.stop_name ?? 'South'}`,
      color: normalizeHex(r.route_color, cfg.defaultColor),
      textColor: normalizeHex(r.route_text_color, cfg.defaultTextColor),
      termini: {
        NB: { stopId: nbTermId, headsign: stopsById.get(nbTermId)?.stop_name ?? 'Northbound' },
        SB: { stopId: sbTermId, headsign: stopsById.get(sbTermId)?.stop_name ?? 'Southbound' },
      },
      stopIds: {
        NB: nbStops,
        SB: sbStops,
      },
      segmentSeconds,
    };
  }

  const orderedIds: string[] = [];
  const seen = new Set<string>();
  for (const id of [...routesOut['1'].stopIds.NB, ...routesOut['2'].stopIds.NB]) {
    if (!seen.has(id)) {
      seen.add(id);
      orderedIds.push(id);
    }
  }

  const stopsOut: StopData[] = orderedIds.map((id) => {
    const row = stopsById.get(id);
    return {
      id,
      name: row?.stop_name ?? id,
      lat: Number.parseFloat(row?.stop_lat ?? '0'),
      lon: Number.parseFloat(row?.stop_lon ?? '0'),
      lineIds: Array.from(stopLineMap.get(id) ?? []),
      sequences: stopSeqMap.get(id) ?? {},
    };
  });

  const parentIds = new Set(orderedIds);
  const childStopToParent: Record<string, string> = {};
  for (const s of stopRows) {
    if (s.stop_id && s.parent_station && parentIds.has(s.parent_station)) {
      childStopToParent[s.stop_id] = s.parent_station;
    }
  }

  return {
    routes: routesOut,
    stops: stopsOut,
    lookup: {
      childStopToParent,
      routeDirectionMap,
    },
  };
}

async function main(): Promise<void> {
  console.log(`Fetching Sound Transit rail GTFS from ${GTFS_RAIL_URL}...`);
  const response = await fetch(GTFS_RAIL_URL);
  if (!response.ok) {
    throw new Error(`GTFS download failed: HTTP ${response.status} ${response.statusText}`);
  }

  const arrayBuffer = await response.arrayBuffer();
  const entries = readZipEntries(Buffer.from(arrayBuffer));
  const { routes, stops, lookup } = buildGtfsOutput(entries);

  await fs.mkdir(OUT_DIR, { recursive: true });
  await Promise.all([
    fs.writeFile(path.join(OUT_DIR, 'routes.json'), `${JSON.stringify(routes, null, 2)}\n`, 'utf8'),
    fs.writeFile(path.join(OUT_DIR, 'stops.json'), `${JSON.stringify(stops, null, 2)}\n`, 'utf8'),
    fs.writeFile(
      path.join(OUT_DIR, 'gtfsLookup.json'),
      `${JSON.stringify(lookup, null, 2)}\n`,
      'utf8',
    ),
  ]);

  console.log(
    `Synced ${Object.keys(routes).length} routes, ${stops.length} parent stops, and ${Object.keys(lookup.childStopToParent).length} child stop aliases into ${OUT_DIR}.`,
  );
}

main().catch((err: unknown) => {
  console.error('[sync-gtfs] Failed:', err);
  process.exitCode = 1;
});

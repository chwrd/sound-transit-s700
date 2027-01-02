import { describe, expect, it } from 'vitest';
import stopsJson from '@/data/generated/stops.json';
import {
  S2_LED_COLS,
  S2_LED_FONT,
  S2_LED_ROWS,
  S2_LED_TICK_MS,
  S2_LED_TIMING,
  S2_VERIFIED_GLYPH_KEYS,
  drawS2LedStaticCentered,
  drawS2LedTextToBuffer,
  formatS2InteriorStationName,
  getS2Glyph,
  getS2ScrollMetrics,
  getS2StaticCenterX,
  measureS2LedText,
} from '@/components/screens/series-2/s2InteriorLedFont';
import {
  S2_DEPARTING_MESSAGE,
  S2_LED_BUFFER_SIZE,
  advanceS2LedState,
  createInitialS2LedState,
  getS2LedSlotPeriodMs,
  getS2LedTextForState,
  reconcileS2LedInput,
  renderS2LedFrame,
} from '@/components/screens/series-2/s2InteriorLedController';
import type { StopData } from '@/lib/types';

const STOPS = stopsJson as StopData[];

function occupiedCols(buf: Uint8Array): [number, number] | null {
  let min = S2_LED_COLS;
  let max = -1;
  for (let r = 0; r < S2_LED_ROWS; r += 1) {
    for (let c = 0; c < S2_LED_COLS; c += 1) {
      if (buf[r * S2_LED_COLS + c]) {
        if (c < min) min = c;
        if (c > max) max = c;
      }
    }
  }
  return max >= 0 ? [min, max] : null;
}

describe('S2 Interior LED v3.0 font metrics and bitmaps', () => {
  it('stores 36 verified non-space glyphs plus space with uniform 14-row geometry', () => {
    expect(S2_VERIFIED_GLYPH_KEYS).toHaveLength(37); // 18 upper + 14 lower + 1 digit + 3 punct + space

    for (const [key, rows] of Object.entries(S2_LED_FONT)) {
      expect(rows, `glyph "${key}" height`).toHaveLength(14);
      const width = rows[0].length;
      expect(width, `glyph "${key}" width`).toBeGreaterThan(0);
      for (let r = 0; r < rows.length; r += 1) {
        expect(rows[r], `glyph "${key}" r${r + 1}`).toHaveLength(width);
        expect(rows[r], `glyph "${key}" valid chars`).toMatch(/^[.#]+$/);
      }
    }
  });

  it('matches all verified v3.0 string widths and static centering columns exactly', () => {
    const idWidth = measureS2LedText('ID/CHINATOWN');
    const stadiumWidth = measureS2LedText('STADIUM');
    const sodoWidth = measureS2LedText('SODO');

    expect(idWidth).toBe(94);
    expect(stadiumWidth).toBe(56);
    expect(sodoWidth).toBe(33);

    expect(measureS2LedText('Now entering: STADIUM')).toBe(149);
    expect(measureS2LedText('1 Line to: FEDERAL WAY')).toBe(157);
    expect(measureS2LedText('Now entering: ID/CHINATOWN')).toBe(187);
    expect(measureS2LedText(S2_DEPARTING_MESSAGE)).toBe(215);

    expect(getS2StaticCenterX(idWidth)).toBe(9);
    expect(getS2StaticCenterX(stadiumWidth)).toBe(28);
    expect(getS2StaticCenterX(sodoWidth)).toBe(39);

    const buf = new Uint8Array(S2_LED_BUFFER_SIZE);
    drawS2LedStaticCentered(buf, 'ID/CHINATOWN');
    expect(occupiedCols(buf)).toEqual([9, 102]);

    buf.fill(0);
    drawS2LedStaticCentered(buf, 'STADIUM');
    expect(occupiedCols(buf)).toEqual([28, 83]);

    buf.fill(0);
    drawS2LedStaticCentered(buf, 'SODO');
    expect(occupiedCols(buf)).toEqual([39, 71]);
  });

  it('keeps r00 and r15 always blank even with descenders', () => {
    const buf = new Uint8Array(S2_LED_BUFFER_SIZE);
    drawS2LedStaticCentered(buf, 'gpjqy,');
    for (let c = 0; c < S2_LED_COLS; c += 1) {
      expect(buf[c], `r00 col ${c}`).toBe(0);
      expect(buf[15 * S2_LED_COLS + c], `r15 col ${c}`).toBe(0);
    }
    // Descenders light r13 or r14
    let descenderLit = 0;
    for (let c = 0; c < S2_LED_COLS; c += 1) {
      descenderLit += buf[13 * S2_LED_COLS + c] + buf[14 * S2_LED_COLS + c];
    }
    expect(descenderLit).toBeGreaterThan(0);
  });

  it('applies verified and default station display-name overrides', () => {
    expect(formatS2InteriorStationName('International District/Chinatown')).toBe('ID/CHINATOWN');
    expect(formatS2InteriorStationName("Int'l District")).toBe('ID/CHINATOWN');
    expect(formatS2InteriorStationName('Federal Way Downtown')).toBe('FEDERAL WAY');
    expect(formatS2InteriorStationName('Stadium Station')).toBe('STADIUM');
    expect(formatS2InteriorStationName('SODO')).toBe('SODO');
    expect(formatS2InteriorStationName('University of Washington')).toBe('UNIV OF WASH');
    expect(formatS2InteriorStationName('Lynnwood City Center')).toBe('LYNNWOOD');
    expect(formatS2InteriorStationName('Beacon Hill Station')).toBe('BEACON HILL');
  });

  it('matches scroll duration formula at 16.0 ms/px (62.5 px/s)', () => {
    const stadium = getS2ScrollMetrics(149, S2_LED_TIMING.dwellEnterSlotMs);
    expect(stadium.totalTicks).toBe(261);
    expect(stadium.scrollMs).toBeCloseTo(4176, 3);
    expect(stadium.blankMs).toBeCloseTo(1824, 3);

    const departing = getS2ScrollMetrics(215, S2_LED_TIMING.departingSlotMs);
    expect(departing.scrollMs).toBeCloseTo(5232, 3);
    expect(departing.blankMs).toBeCloseTo(1068, 3);

    // Very long string enforces the 1000ms minimum inter-pass blank gap
    const veryLong = getS2ScrollMetrics(400, 6000);
    expect(veryLong.totalTicks).toBe(512);
    expect(veryLong.scrollMs).toBe(8192);
    expect(veryLong.blankMs).toBe(S2_LED_TIMING.minInterPassBlankMs);
    expect(veryLong.periodMs).toBe(9192);
  });

  it('covers glyph lookup fallbacks, kerning rules, and edge clipping', () => {
    expect(measureS2LedText('')).toBe(0);
    // Single char has no trailing kerning
    expect(measureS2LedText('I')).toBe(2);
    expect(measureS2LedText('W')).toBe(12);
    // Word space = 1px kerning + 5px space + 1px kerning = 7px total blank gap
    expect(measureS2LedText('I I')).toBe(2 + 7 + 2);
    // Unknown glyph falls back to space (5px)
    expect(getS2Glyph('★')).toBe(S2_LED_FONT[' ']);
    expect(measureS2LedText('★')).toBe(5);

    // Verify every glyph needed for synthesized network text exists directly
    const requiredChars = "BGJKQVXZbcfjkmquvxyz023456789-',!?()&";
    for (const ch of requiredChars) {
      expect(S2_LED_FONT[ch], `missing glyph "${ch}"`).toBeDefined();
    }

    // Left/right clipping and integer truncation on non-integer startX
    const buf = new Uint8Array(S2_LED_BUFFER_SIZE);
    drawS2LedTextToBuffer(buf, 'SODO', -4.9); // truncates to -4
    const clippedLeft = occupiedCols(buf);
    expect(clippedLeft).not.toBeNull();
    expect(clippedLeft![0]).toBe(0);

    buf.fill(0);
    drawS2LedTextToBuffer(buf, 'SODO', S2_LED_COLS);
    expect(occupiedCols(buf)).toBeNull();
  });

  it('formats and renders all 39 Link station names cleanly into 112x16', () => {
    expect(STOPS).toHaveLength(39);
    const buf = new Uint8Array(S2_LED_BUFFER_SIZE);
    const overflowing: string[] = [];

    for (const stop of STOPS) {
      const display = formatS2InteriorStationName(stop.name);
      expect(display.length, stop.id).toBeGreaterThan(0);
      expect(display, stop.id).toBe(display.toUpperCase());

      const width = measureS2LedText(display);
      expect(width, `${stop.id} (${display})`).toBeGreaterThan(0);

      buf.fill(0);
      if (width <= S2_LED_COLS) {
        drawS2LedStaticCentered(buf, display);
      } else {
        overflowing.push(display);
        drawS2LedTextToBuffer(buf, display, 0);
      }
      expect(occupiedCols(buf), `no lit pixels for ${display}`).not.toBeNull();

      // Margins r00 and r15 must remain blank for every station name
      for (let c = 0; c < S2_LED_COLS; c += 1) {
        expect(buf[c], `${display} r00 col ${c}`).toBe(0);
        expect(buf[15 * S2_LED_COLS + c], `${display} r15 col ${c}`).toBe(0);
      }
    }

    // At least one long station name exercises the >112px overflow path
    expect(overflowing.length).toBeGreaterThan(0);
  });

  it('preserves verified font landmarks (colon, period, g/p bowl closure on r11)', () => {
    const colon = S2_LED_FONT[':'];
    // Glyph index 0 maps to r01, so r03..r04 are indices 2..3 and r09..r10 are 8..9
    expect(colon[2]).toBe('##');
    expect(colon[3]).toBe('##');
    expect(colon[4]).toBe('..');
    expect(colon[8]).toBe('##');
    expect(colon[9]).toBe('##');
    expect(colon[10]).toBe('..');

    const period = S2_LED_FONT['.'];
    expect(period[10]).toBe('##'); // r11
    expect(period[11]).toBe('##'); // r12

    // g and p bowls close on r11 (index 10)
    expect(S2_LED_FONT.g[10]).toBe('.#####');
    expect(S2_LED_FONT.p[10]).toBe('#####.');
    // g hook reaches r14 (index 13)
    expect(S2_LED_FONT.g[13]).toBe('.####.');
    expect(S2_LED_FONT.p[13]).toBe('##....');
  });
});

describe('S2 Interior LED v3.0 state machine', () => {
  const baseInput = {
    trainId: 'sim-1-034',
    phase: 'IN_TRANSIT_TO' as const,
    lineId: '1' as const,
    stopId: 'C13',
    stopIndex: 15,
    stationName: 'Stadium',
    terminusName: 'Federal Way Downtown',
    isSimulated: true,
  };

  it('HARD_CUTs from static IN_TRANSIT straight to x=111 on INCOMING_AT', () => {
    const buf = new Uint8Array(S2_LED_BUFFER_SIZE);
    let m = createInitialS2LedState(baseInput);
    expect(m.state).toBe('IN_TRANSIT');
    expect(renderS2LedFrame(buf, m)).toBe('STADIUM');
    expect(occupiedCols(buf)).toEqual([28, 83]);

    // Trigger approach -> HARD_CUT to DWELL_ENTER at tick 1 (col 0 at x=111)
    m = reconcileS2LedInput(m, { ...baseInput, phase: 'INCOMING_AT' });
    expect(m.state).toBe('DWELL_ENTER');
    expect(m.passElapsedMs).toBe(S2_LED_TICK_MS);
    expect(renderS2LedFrame(buf, m)).toBe('Now entering: STADIUM');
    expect(occupiedCols(buf)).toEqual([111, 111]);
  });

  it('finishes active scroll pass before DEPARTING, then PAUSE_3, then IN_TRANSIT', () => {
    let m = createInitialS2LedState({ ...baseInput, phase: 'STOPPED_AT' });
    // Advance mid-pass
    m = advanceS2LedState(m, 1000);
    expect(m.state).toBe('DWELL_ENTER');

    // Departure triggered mid-scroll -> queues DEPARTING until pass clears x=0
    m = reconcileS2LedInput(m, {
      ...baseInput,
      phase: 'IN_TRANSIT_TO',
      stopId: 'C15',
      stopIndex: 16,
      stationName: 'SODO',
    });
    expect(m.state).toBe('DWELL_ENTER');
    expect(m.pendingState).toBe('DEPARTING');

    // Finish active pass (Now entering: STADIUM = 149px -> 4176ms total, 3176ms remaining)
    m = advanceS2LedState(m, 3200);
    expect(m.state).toBe('PAUSE_1');

    // Advance past PAUSE_1 (4500ms) -> DEPARTING
    m = advanceS2LedState(m, S2_LED_TIMING.pause1Ms);
    expect(m.state).toBe('DEPARTING');

    // 2 passes of DEPARTING (6300ms each) -> PAUSE_3
    m = advanceS2LedState(m, 12_600);
    expect(m.state).toBe('PAUSE_3');

    // Advance past PAUSE_3 (4400ms) -> static IN_TRANSIT with new stop SODO
    m = advanceS2LedState(m, S2_LED_TIMING.pause3Ms);
    expect(m.state).toBe('IN_TRANSIT');
    expect(m.stationDisplay).toBe('SODO');
  });

  it('handles skipped INCOMING_AT (2-pass DWELL_ENTER -> PAUSE_1 -> DWELL_ROUTE -> PAUSE_2)', () => {
    let m = createInitialS2LedState(baseInput);
    m = reconcileS2LedInput(m, { ...baseInput, phase: 'STOPPED_AT' });
    expect(m.state).toBe('DWELL_ENTER');
    expect(m.targetPasses).toBe(2);

    // Pass 1 (4176ms) + blank (1824ms) + Pass 2 (4176ms) -> PAUSE_1
    m = advanceS2LedState(m, 6000);
    expect(m.state).toBe('DWELL_ENTER');
    m = advanceS2LedState(m, 4200);
    expect(m.state).toBe('PAUSE_1');

    // PAUSE_1 (4500ms) -> DWELL_ROUTE (2 passes)
    m = advanceS2LedState(m, S2_LED_TIMING.pause1Ms);
    expect(m.state).toBe('DWELL_ROUTE');
    expect(m.targetPasses).toBe(2);

    // 2 passes of "1 Line to: FEDERAL WAY" (157px -> 4304ms + 1896ms blank = 6200ms) -> PAUSE_2
    m = advanceS2LedState(m, 6200);
    expect(m.state).toBe('DWELL_ROUTE');
    m = advanceS2LedState(m, 4350);
    expect(m.state).toBe('PAUSE_2');
  });

  it('applies stop-jump reset and live stale feed hold/blank rules', () => {
    let m = createInitialS2LedState({ ...baseInput, phase: 'STOPPED_AT' });
    m = reconcileS2LedInput(m, {
      ...baseInput,
      phase: 'IN_TRANSIT_TO',
      stopId: 'C19',
      stopIndex: 17,
      stationName: 'Beacon Hill',
    });
    expect(m.state).toBe('IN_TRANSIT');
    expect(m.stationDisplay).toBe('BEACON HILL');

    // Stale > 90s freezes static IN_TRANSIT
    m = reconcileS2LedInput(m, {
      ...baseInput,
      isSimulated: false,
      phase: 'STOPPED_AT',
      feedAgeMs: 120_000,
    });
    expect(m.state).toBe('IN_TRANSIT');
    expect(m.forceBlank).toBe(false);

    // Repeated stale > 90s reconciles are idempotent (never reset overflow passElapsedMs to tick 0)
    const overflowInput = {
      ...baseInput,
      isSimulated: false,
      phase: 'INCOMING_AT' as const,
      stationName: 'Tukwila International Blvd',
      feedAgeMs: 120_000,
    };
    let overflowStale = reconcileS2LedInput(m, overflowInput);
    expect(overflowStale.state).toBe('IN_TRANSIT');
    overflowStale = advanceS2LedState(overflowStale, 320);
    const savedPassElapsed = overflowStale.passElapsedMs;
    expect(savedPassElapsed).toBe(320);
    const repeatedStale = reconcileS2LedInput(overflowStale, overflowInput);
    expect(repeatedStale).toBe(overflowStale);
    expect(repeatedStale.passElapsedMs).toBe(savedPassElapsed);

    // Stale > 300s blanks display (and stays idempotent on repeated calls)
    m = reconcileS2LedInput(m, {
      ...baseInput,
      isSimulated: false,
      feedAgeMs: 310_000,
    });
    expect(m.forceBlank).toBe(true);
    expect(
      reconcileS2LedInput(m, {
        ...baseInput,
        isSimulated: false,
        feedAgeMs: 315_000,
      }),
    ).toBe(m);
    const buf = new Uint8Array(S2_LED_BUFFER_SIZE);
    expect(renderS2LedFrame(buf, m)).toBe('');

    // advanceS2LedState is a no-op while forceBlank or dtMs <= 0
    const frozen = advanceS2LedState(m, 5000);
    expect(frozen).toBe(m);

    // Fresh live feed clears forceBlank
    m = reconcileS2LedInput(m, {
      ...baseInput,
      isSimulated: false,
      feedAgeMs: 1_000,
    });
    expect(m.forceBlank).toBe(false);

    // Simulated trains ignore feedAgeMs
    m = reconcileS2LedInput(m, {
      ...baseInput,
      isSimulated: true,
      feedAgeMs: 999_999,
    });
    expect(m.forceBlank).toBe(false);
  });

  it('handles slot periods, state text, train change reset, and overflow IN_TRANSIT scroll loop', () => {
    const line2 = createInitialS2LedState({
      ...baseInput,
      lineId: '2',
      phase: 'STOPPED_AT',
      terminusName: 'Downtown Redmond',
    });
    expect(line2.state).toBe('DWELL_ENTER');
    expect(line2.targetPasses).toBe(S2_LED_TIMING.dwellEnterStoppedPasses);
    expect(getS2LedTextForState(line2)).toBe('Now entering: STADIUM');
    expect(getS2LedTextForState({ ...line2, state: 'DWELL_ROUTE' })).toBe(
      '2 Line to: DOWNTOWN REDMOND',
    );
    expect(getS2LedTextForState({ ...line2, state: 'PAUSE_1' })).toBe('');
    expect(getS2LedSlotPeriodMs('DWELL_ENTER')).toBe(S2_LED_TIMING.dwellEnterSlotMs);
    expect(getS2LedSlotPeriodMs('DWELL_ROUTE')).toBe(S2_LED_TIMING.dwellRouteSlotMs);
    expect(getS2LedSlotPeriodMs('DEPARTING')).toBe(S2_LED_TIMING.departingSlotMs);
    expect(getS2LedSlotPeriodMs('IN_TRANSIT')).toBe(0);
    expect(getS2LedSlotPeriodMs('PAUSE_2')).toBe(0);

    // Changing trainId performs an immediate clean reset
    const switched = reconcileS2LedInput(line2, {
      ...baseInput,
      trainId: 'sim-2-036',
      lineId: '2',
      phase: 'IN_TRANSIT_TO',
      stationName: 'SODO',
    });
    expect(switched.trainId).toBe('sim-2-036');
    expect(switched.state).toBe('IN_TRANSIT');
    expect(switched.stationDisplay).toBe('SODO');

    // Overflow IN_TRANSIT station (> 112px) scrolls, enters 1800ms blank gap, then loops
    const longStop = createInitialS2LedState({
      ...baseInput,
      phase: 'IN_TRANSIT_TO',
      stationName: 'Tukwila International Blvd',
    });
    const width = measureS2LedText(longStop.stationDisplay);
    expect(width).toBeGreaterThan(S2_LED_COLS);

    const buf = new Uint8Array(S2_LED_BUFFER_SIZE);
    // tick 0 is offscreen right (x = 112)
    expect(renderS2LedFrame(buf, longStop)).toBe("TUKWILA INT'L BLVD");
    expect(occupiedCols(buf)).toBeNull();

    // tick 1 enters col 111
    const tick1 = advanceS2LedState(longStop, S2_LED_TICK_MS);
    renderS2LedFrame(buf, tick1);
    expect(occupiedCols(buf)).toEqual([111, 111]);

    // After full scroll duration -> inter-pass blank gap
    const scrollMs = (S2_LED_COLS + width) * S2_LED_TICK_MS;
    const blankPhase = advanceS2LedState(longStop, scrollMs);
    expect(blankPhase.inInterPassBlank).toBe(true);
    expect(renderS2LedFrame(buf, blankPhase)).toBe('');

    // After 1800ms overflow blank -> loops back to active scroll
    const looped = advanceS2LedState(blankPhase, S2_LED_TIMING.overflowBlankMs);
    expect(looped.inInterPassBlank).toBe(false);
    expect(looped.passElapsedMs).toBe(0);
  });

  it('covers mid-pause, inter-pass blank, and skipped-STOPPED_AT transitions', () => {
    // DEPARTING queued -> INCOMING_AT finishes active pass first
    let m = createInitialS2LedState({ ...baseInput, phase: 'STOPPED_AT' });
    m = reconcileS2LedInput(m, { ...baseInput, phase: 'INCOMING_AT' });
    expect(m.state).toBe('DWELL_ENTER');

    // INCOMING_AT -> STOPPED_AT caps targetPasses at >= 3
    m = advanceS2LedState(m, 4500); // pass 1 (4176ms) finished; now inside 1824ms blank gap
    expect(m.inInterPassBlank).toBe(true);
    m = reconcileS2LedInput(m, { ...baseInput, phase: 'STOPPED_AT' });
    expect(m.targetPasses).toBe(3);

    // STOPPED_AT -> IN_TRANSIT_TO during inter-pass blank enters DEPARTING immediately
    m = reconcileS2LedInput(m, {
      ...baseInput,
      phase: 'IN_TRANSIT_TO',
      stopId: 'C15',
      stopIndex: 16,
      stationName: 'SODO',
    });
    expect(m.state).toBe('DEPARTING');
    expect(m.pendingState).toBeNull();

    // INCOMING_AT arriving during DEPARTING queues DWELL_ENTER instead of hard-cutting
    m = reconcileS2LedInput(m, {
      ...baseInput,
      phase: 'INCOMING_AT',
      stopId: 'C15',
      stopIndex: 16,
      stationName: 'SODO',
    });
    expect(m.state).toBe('DEPARTING');
    expect(m.pendingState).toBe('DWELL_ENTER');

    // Entering DWELL_ENTER from PAUSE_1/2/3 is immediate without hardCutFirstTick
    let paused = createInitialS2LedState({ ...baseInput, phase: 'STOPPED_AT' });
    paused = { ...paused, state: 'PAUSE_2', stateElapsedMs: 0 };
    const fromPauseToDepart = reconcileS2LedInput(paused, {
      ...baseInput,
      phase: 'IN_TRANSIT_TO',
      stopId: 'C15',
      stopIndex: 16,
      stationName: 'SODO',
    });
    expect(fromPauseToDepart.state).toBe('DEPARTING');
    expect(fromPauseToDepart.hardCutFirstTick).toBe(false);

    // PAUSE_2 with no pending transition holds blank indefinitely
    const heldPause2 = advanceS2LedState(paused, 60_000);
    expect(heldPause2.state).toBe('PAUSE_2');
    expect(heldPause2.stateElapsedMs).toBe(60_000);

    // IN_TRANSIT_TO stop change while in DWELL_ENTER (skipped STOPPED_AT) queues IN_TRANSIT via PAUSE_3
    let approach = createInitialS2LedState({ ...baseInput, phase: 'INCOMING_AT' });
    approach = reconcileS2LedInput(approach, {
      ...baseInput,
      phase: 'IN_TRANSIT_TO',
      stopId: 'C15',
      stopIndex: 16,
      stationName: 'SODO',
    });
    expect(approach.pendingState).toBe('IN_TRANSIT');
    approach = advanceS2LedState(approach, 4200);
    expect(approach.state).toBe('PAUSE_3');
    approach = advanceS2LedState(approach, S2_LED_TIMING.pause3Ms);
    expect(approach.state).toBe('IN_TRANSIT');
    expect(approach.stationDisplay).toBe('SODO');

    // Same phase + stop keeps IN_TRANSIT label synced if name changes
    const renamed = reconcileS2LedInput(approach, {
      ...baseInput,
      phase: 'IN_TRANSIT_TO',
      stopId: 'C15',
      stopIndex: 16,
      stationName: 'Stadium',
    });
    expect(renamed.stationDisplay).toBe('STADIUM');
  });
});

import { describe, expect, it } from 'vitest';
import {
  GLYPH_HEIGHT,
  GLYPH_WIDTH,
  LED_LIT_MASK,
  LINE_COLORS,
  drawGlyphToBuffer,
  drawLineBulletToBuffer,
  drawLineSquareToBuffer,
  drawScrollingTextToBuffer,
  drawTextToBuffer,
  hexToPackedRgb,
  measureLedText,
  normalizeLedText,
} from '@/components/screens/shared/ledFont';

function countLitPixels(buffer: Uint32Array): number {
  let count = 0;
  for (let i = 0; i < buffer.length; i += 1) {
    if ((buffer[i] & LED_LIT_MASK) !== 0) count += 1;
  }
  return count;
}

describe('hexToPackedRgb', () => {
  it('packs valid hex strings with or without leading #', () => {
    expect(hexToPackedRgb('#28813f')).toBe(LED_LIT_MASK | 0x28813f);
    expect(hexToPackedRgb('007cad')).toBe(LED_LIT_MASK | 0x007cad);
    expect(hexToPackedRgb('#f5a623')).toBe(LED_LIT_MASK | 0xf5a623);
  });

  it('falls back to amber packed color on invalid input', () => {
    expect(hexToPackedRgb('not-a-color')).toBe(LED_LIT_MASK | 0xffb020);
    expect(hexToPackedRgb('')).toBe(LED_LIT_MASK | 0xffb020);
  });
});

describe('normalizeLedText', () => {
  it('uppercases text by default and replaces unsupported characters with spaces', () => {
    expect(normalizeLedText('Next stop: Westlake')).toBe('NEXT STOP: WESTLAKE');
    expect(normalizeLedText('Hello ★ World~')).toBe('HELLO   WORLD ');
  });

  it('preserves lowercase when preserveCase is true', () => {
    expect(normalizeLedText('Downtown Redmond', true)).toBe('Downtown Redmond');
    expect(normalizeLedText('Next stop: ID/Chinatown', true)).toBe(
      'Next stop: ID/Chinatown',
    );
  });

  it('retains supported punctuation and directional glyphs', () => {
    const symbols = '-/.:,\'!&()+#?_<>←→↑↓◂▸•';
    expect(normalizeLedText(symbols)).toBe(symbols);
  });
});

describe('measureLedText', () => {
  it('returns 0 for empty string and accounts for glyph width and spacing', () => {
    expect(measureLedText('')).toBe(0);
    expect(measureLedText('A')).toBe(GLYPH_WIDTH);
    expect(measureLedText('AB')).toBe(GLYPH_WIDTH * 2 + 1);
    expect(measureLedText('ABC', 2)).toBe(GLYPH_WIDTH * 3 + 4);
  });
});

describe('buffer drawing primitives', () => {
  const AMBER = hexToPackedRgb('#f5a623');

  it('draws a glyph respecting clip bounds and case sensitivity', () => {
    const cols = 12;
    const rows = 9;
    const upperBuf = new Uint32Array(cols * rows);
    const lowerBuf = new Uint32Array(cols * rows);

    drawGlyphToBuffer(upperBuf, cols, rows, 'a', 1, 1, AMBER, 0, cols, false);
    drawGlyphToBuffer(lowerBuf, cols, rows, 'a', 1, 1, AMBER, 0, cols, true);
    expect(countLitPixels(upperBuf)).toBeGreaterThan(0);
    expect(countLitPixels(lowerBuf)).toBeGreaterThan(0);
    expect(upperBuf).not.toEqual(lowerBuf);

    // Clip removes all pixels when clip range excludes glyph x-span
    const clipped = new Uint32Array(cols * rows);
    drawGlyphToBuffer(clipped, cols, rows, 'A', 1, 1, AMBER, 8, cols, false);
    expect(countLitPixels(clipped)).toBe(0);

    // Unknown character falls back cleanly to space (0 lit pixels)
    const unknown = new Uint32Array(cols * rows);
    drawGlyphToBuffer(unknown, cols, rows, '★', 1, 1, AMBER);
    expect(countLitPixels(unknown)).toBe(0);
  });

  it('clips glyphs that extend outside vertical buffer bounds', () => {
    const cols = 10;
    const rows = 5;
    const buf = new Uint32Array(cols * rows);
    drawGlyphToBuffer(buf, cols, rows, 'E', 1, -2, AMBER);
    expect(countLitPixels(buf)).toBeGreaterThan(0);
    expect(countLitPixels(buf)).toBeLessThan(GLYPH_WIDTH * GLYPH_HEIGHT);
  });

  it('draws multi-character strings via drawTextToBuffer and stops at clipMaxX', () => {
    const cols = 20;
    const rows = 9;
    const buf = new Uint32Array(cols * rows);
    drawTextToBuffer(buf, cols, rows, 'HELLO WORLD', 1, 1, AMBER, 1, 0, 12);
    expect(countLitPixels(buf)).toBeGreaterThan(0);

    // Ensure nothing was drawn at or past clipMaxX
    for (let y = 0; y < rows; y += 1) {
      for (let x = 12; x < cols; x += 1) {
        expect(buf[y * cols + x]).toBe(0);
      }
    }
  });

  it('centers short text statically across ticks in drawScrollingTextToBuffer', () => {
    const cols = 60;
    const rows = 9;
    const frame0 = new Uint32Array(cols * rows);
    const frame10 = new Uint32Array(cols * rows);

    drawScrollingTextToBuffer(frame0, cols, rows, 'HI', 1, AMBER, 2, cols - 2, 0);
    drawScrollingTextToBuffer(frame10, cols, rows, 'HI', 1, AMBER, 2, cols - 2, 10);

    expect(countLitPixels(frame0)).toBeGreaterThan(0);
    expect(frame0).toEqual(frame10);
  });

  it('scrolls overflowing text in integer columns and wraps cleanly', () => {
    const cols = 30;
    const rows = 9;
    const text = 'FEDERAL WAY DOWNTOWN';
    const gapCols = 16;
    const cycle = measureLedText(text, 1) + gapCols;

    const frame0 = new Uint32Array(cols * rows);
    const frame5 = new Uint32Array(cols * rows);
    const frameCycle = new Uint32Array(cols * rows);

    drawScrollingTextToBuffer(
      frame0,
      cols,
      rows,
      text,
      1,
      AMBER,
      1,
      cols - 1,
      0,
      1,
      gapCols,
    );
    drawScrollingTextToBuffer(
      frame5,
      cols,
      rows,
      text,
      1,
      AMBER,
      1,
      cols - 1,
      5,
      1,
      gapCols,
    );
    drawScrollingTextToBuffer(
      frameCycle,
      cols,
      rows,
      text,
      1,
      AMBER,
      1,
      cols - 1,
      cycle,
      1,
      gapCols,
    );

    expect(frame0).not.toEqual(frame5);
    expect(frame0).toEqual(frameCycle);

    // Whitespace-only input draws nothing
    const empty = new Uint32Array(cols * rows);
    drawScrollingTextToBuffer(empty, cols, rows, '   ', 1, AMBER, 0, cols, 3);
    expect(countLitPixels(empty)).toBe(0);
  });

  it('draws circular colored line bullets with centered white digits', () => {
    const cols = 24;
    const rows = 16;
    for (const lineId of ['1', '2'] as const) {
      const buf = new Uint32Array(cols * rows);
      drawLineBulletToBuffer(buf, cols, rows, lineId, 8, 7.5, 7);

      const expectedBg = hexToPackedRgb(LINE_COLORS[lineId].bg);
      const expectedFg = hexToPackedRgb(LINE_COLORS[lineId].fg);
      let bgCount = 0;
      let fgCount = 0;
      for (const px of buf) {
        if (px === expectedBg) bgCount += 1;
        if (px === expectedFg) fgCount += 1;
      }
      expect(bgCount, `line ${lineId} bullet bg`).toBeGreaterThan(80);
      expect(fgCount, `line ${lineId} digit fg`).toBeGreaterThan(5);
      // Corners outside radius stay unlit
      expect(buf[0]).toBe(0);
      expect(buf[cols - 1]).toBe(0);
    }
  });

  it('draws solid rectangular line squares with centered white digits', () => {
    const cols = 24;
    const rows = 16;
    const buf = new Uint32Array(cols * rows);
    drawLineSquareToBuffer(buf, cols, rows, '2', 1, 1, 14, 14);

    const expectedBg = hexToPackedRgb(LINE_COLORS['2'].bg);
    const expectedFg = hexToPackedRgb(LINE_COLORS['2'].fg);
    let bgCount = 0;
    let fgCount = 0;
    for (const px of buf) {
      if (px === expectedBg) bgCount += 1;
      if (px === expectedFg) fgCount += 1;
    }
    expect(bgCount + fgCount).toBe(14 * 14);
    expect(fgCount).toBeGreaterThan(5);
    // Outside rectangle remains unlit
    expect(buf[0]).toBe(0);
    expect(buf[15 * cols + 15]).toBe(0);
  });
});

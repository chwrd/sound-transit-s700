import type { LineId } from '@/lib/types';

/**
 * Compact 5x7 bitmap font for Sound Transit S700 LED dot-matrix displays.
 * Each glyph is an array of 7 strings of length 5 ('#' = lit, '.' = unlit).
 */
export const LED_FONT_5X7: Readonly<Record<string, readonly string[]>> = {
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'],
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.####', '#....', '#....', '#....', '#....', '#....', '.####'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.####', '#....', '#....', '#..##', '#...#', '#...#', '.####'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['.###.', '..#..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  J: ['..###', '...#.', '...#.', '...#.', '#..#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
  X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  '0': ['.###.', '#..##', '#.#.#', '#.#.#', '##..#', '#...#', '.###.'],
  '1': ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  '2': ['.###.', '#...#', '....#', '..##.', '.#...', '#....', '#####'],
  '3': ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'],
  '4': ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  '5': ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  '6': ['.###.', '#....', '####.', '#...#', '#...#', '#...#', '.###.'],
  '7': ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
  '8': ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  '9': ['.###.', '#...#', '#...#', '.####', '....#', '...#.', '.##..'],
  '-': ['.....', '.....', '.....', '#####', '.....', '.....', '.....'],
  '/': ['....#', '...#.', '...#.', '..#..', '.#...', '.#...', '#....'],
  '.': ['.....', '.....', '.....', '.....', '.....', '..#..', '..#..'],
  ':': ['.....', '..#..', '..#..', '.....', '..#..', '..#..', '.....'],
  ',': ['.....', '.....', '.....', '.....', '..#..', '..#..', '.#...'],
  '!': ['..#..', '..#..', '..#..', '..#..', '..#..', '.....', '..#..'],
  "'": ['..#..', '..#..', '.#...', '.....', '.....', '.....', '.....'],
  '&': ['.##..', '#..#.', '.##..', '.###.', '#..##', '#...#', '.##.#'],
  '(': ['...#.', '..#..', '.#...', '.#...', '.#...', '..#..', '...#.'],
  ')': ['.#...', '..#..', '...#.', '...#.', '...#.', '..#..', '.#...'],
  '+': ['.....', '..#..', '..#..', '#####', '..#..', '..#..', '.....'],
  '#': ['.#.#.', '.#.#.', '#####', '.#.#.', '#####', '.#.#.', '.#.#.'],
  '?': ['.###.', '#...#', '....#', '..##.', '..#..', '.....', '..#..'],
  '_': ['.....', '.....', '.....', '.....', '.....', '.....', '#####'],
  '<': ['...#.', '..#..', '.#...', '#....', '.#...', '..#..', '...#.'],
  '>': ['.#...', '..#..', '...#.', '....#', '...#.', '..#..', '.#...'],
  '←': ['..#..', '.#...', '#####', '.#...', '..#..', '.....', '.....'],
  '→': ['..#..', '...#.', '#####', '...#.', '..#..', '.....', '.....'],
  '↑': ['..#..', '.###.', '#.#.#', '..#..', '..#..', '..#..', '..#..'],
  '↓': ['..#..', '..#..', '..#..', '..#..', '#.#.#', '.###.', '..#..'],
  '◂': ['...#.', '..##.', '.###.', '####.', '.###.', '..##.', '...#.'],
  '▸': ['.#...', '.##..', '.###.', '.####', '.###.', '.##..', '.#...'],
  '•': ['.....', '.....', '..#..', '.###.', '..#..', '.....', '.....'],
};

export const GLYPH_WIDTH = 5;
export const GLYPH_HEIGHT = 7;

/** High bit marks a lit pixel in a packed Uint32Array matrix buffer. */
export const LED_LIT_MASK = 0x01000000;

/**
 * Sound Transit line colors matching src/data/generated/routes.json.
 */
export const LINE_COLORS: Readonly<Record<LineId, { bg: string; fg: string }>> = {
  '1': { bg: '#28813f', fg: '#ffffff' },
  '2': { bg: '#007cad', fg: '#ffffff' },
};

export const ALERT_COLORS = {
  severe: '#ef4444',
  warning: '#f59e0b',
  info: '#38bdf8',
} as const;

export function hexToPackedRgb(hex: string): number {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  const num = Number.parseInt(clean, 16);
  if (Number.isNaN(num)) return LED_LIT_MASK | 0xffb020;
  return LED_LIT_MASK | (num & 0xffffff);
}

export function normalizeLedText(text: string): string {
  return text.toUpperCase().replace(/[^A-Z0-9\-\/.:,!'&()+#?_<>←→↑↓◂▸• ]/g, ' ');
}

export function measureLedText(text: string, spacing = 1): number {
  if (!text.length) return 0;
  return text.length * GLYPH_WIDTH + Math.max(0, text.length - 1) * spacing;
}

/**
 * Draws a single 5x7 glyph into a packed pixel buffer with optional horizontal clip bounds.
 */
export function drawGlyphToBuffer(
  buffer: Uint32Array,
  cols: number,
  rows: number,
  char: string,
  x: number,
  y: number,
  packedColor: number,
  clipMinX = 0,
  clipMaxX = cols
): void {
  const upper = char.toUpperCase();
  const glyph = LED_FONT_5X7[upper] ?? LED_FONT_5X7[' '];
  for (let row = 0; row < GLYPH_HEIGHT; row += 1) {
    const py = y + row;
    if (py < 0 || py >= rows) continue;
    const rowPattern = glyph[row];
    const rowOffset = py * cols;
    for (let col = 0; col < GLYPH_WIDTH; col += 1) {
      if (rowPattern[col] !== '#') continue;
      const px = x + col;
      if (px < clipMinX || px >= clipMaxX || px < 0 || px >= cols) continue;
      buffer[rowOffset + px] = packedColor;
    }
  }
}

/**
 * Draws a string into a packed pixel buffer using integer coordinates.
 */
export function drawTextToBuffer(
  buffer: Uint32Array,
  cols: number,
  rows: number,
  text: string,
  x: number,
  y: number,
  packedColor: number,
  spacing = 1,
  clipMinX = 0,
  clipMaxX = cols
): void {
  const safe = normalizeLedText(text);
  let cursorX = Math.round(x);
  const baseY = Math.round(y);
  const step = GLYPH_WIDTH + spacing;
  for (let i = 0; i < safe.length; i += 1) {
    if (cursorX >= clipMaxX) break;
    if (cursorX + GLYPH_WIDTH > clipMinX) {
      drawGlyphToBuffer(buffer, cols, rows, safe[i], cursorX, baseY, packedColor, clipMinX, clipMaxX);
    }
    cursorX += step;
  }
}

/**
 * Draws text centered inside [clipMinX, clipMaxX). If it overflows, scrolls cleanly in integer columns.
 */
export function drawScrollingTextToBuffer(
  buffer: Uint32Array,
  cols: number,
  rows: number,
  text: string,
  y: number,
  packedColor: number,
  clipMinX: number,
  clipMaxX: number,
  tick: number,
  spacing = 1,
  gapCols = 24
): void {
  const safe = normalizeLedText(text).trim();
  if (!safe) return;
  const viewWidth = clipMaxX - clipMinX;
  const textWidth = measureLedText(safe, spacing);

  if (textWidth <= viewWidth) {
    const startX = clipMinX + Math.floor((viewWidth - textWidth) / 2);
    drawTextToBuffer(buffer, cols, rows, safe, startX, y, packedColor, spacing, clipMinX, clipMaxX);
    return;
  }

  const cycle = textWidth + gapCols;
  const offset = Math.floor(tick) % cycle;
  const startX = clipMinX - offset;
  drawTextToBuffer(buffer, cols, rows, safe, startX, y, packedColor, spacing, clipMinX, clipMaxX);
  if (startX + textWidth + gapCols < clipMaxX) {
    drawTextToBuffer(
      buffer,
      cols,
      rows,
      safe,
      startX + cycle,
      y,
      packedColor,
      spacing,
      clipMinX,
      clipMaxX
    );
  }
}

/**
 * Draws a filled circular RGB line bullet with centered crisp digit ('1' or '2').
 */
export function drawLineBulletToBuffer(
  buffer: Uint32Array,
  cols: number,
  rows: number,
  lineId: LineId,
  centerX: number,
  centerY: number,
  radius: number
): void {
  const palette = LINE_COLORS[lineId];
  const bg = hexToPackedRgb(palette.bg);
  const fg = hexToPackedRgb(palette.fg);
  const rSq = radius * radius;
  const minX = Math.max(0, Math.floor(centerX - radius - 0.5));
  const maxX = Math.min(cols - 1, Math.ceil(centerX + radius + 0.5));
  const minY = Math.max(0, Math.floor(centerY - radius - 0.5));
  const maxY = Math.min(rows - 1, Math.ceil(centerY + radius + 0.5));

  for (let py = minY; py <= maxY; py += 1) {
    const dy = py - centerY;
    const rowOffset = py * cols;
    for (let px = minX; px <= maxX; px += 1) {
      const dx = px - centerX;
      if (dx * dx + dy * dy <= rSq) {
        buffer[rowOffset + px] = bg;
      }
    }
  }

  const digitX = Math.round(centerX - GLYPH_WIDTH / 2 + 0.5);
  const digitY = Math.round(centerY - GLYPH_HEIGHT / 2 + 0.5);
  drawGlyphToBuffer(buffer, cols, rows, lineId, digitX, digitY, fg, 0, cols);
}

/**
 * Greedy word-wrap into at most maxLines lines that fit maxWidth pixels.
 */
export function wrapLedText(text: string, maxWidth: number, maxLines = 2, spacing = 1): string[] {
  const clean = normalizeLedText(text).replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (measureLedText(clean, spacing) <= maxWidth || maxLines <= 1) return [clean];

  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    const candidate = current ? `${current} ${word}` : word;
    if (!current || measureLedText(candidate, spacing) <= maxWidth) {
      current = candidate;
    } else if (lines.length + 1 < maxLines) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

import { describe, expect, it } from 'vitest';
import {
  MAX_COPY_CELLS,
  buildCopyText,
  clampIndex,
  edgeScrollDelta,
  isInRange,
  normalizeRange,
  rowFromPointerY,
  stepCell,
} from './selection';

describe('normalizeRange', () => {
  it('orders endpoints regardless of drag direction', () => {
    expect(normalizeRange({ i: 5, j: 2 }, { i: 1, j: 0 }, 10, 3)).toEqual({
      top: 1,
      bottom: 5,
      left: 0,
      right: 2,
    });
  });

  it('clamps out-of-bounds endpoints', () => {
    expect(normalizeRange({ i: -4, j: -1 }, { i: 99, j: 99 }, 10, 3)).toEqual({
      top: 0,
      bottom: 9,
      left: 0,
      right: 2,
    });
  });

  it('returns null for an empty table', () => {
    expect(normalizeRange({ i: 0, j: 0 }, { i: 1, j: 1 }, 0, 3)).toBeNull();
    expect(normalizeRange({ i: 0, j: 0 }, { i: 1, j: 1 }, 5, 0)).toBeNull();
  });

  it('collapses a single cell', () => {
    expect(normalizeRange({ i: 3, j: 1 }, { i: 3, j: 1 }, 10, 3)).toEqual({
      top: 3,
      bottom: 3,
      left: 1,
      right: 1,
    });
  });
});

describe('isInRange', () => {
  const r = { top: 1, bottom: 3, left: 0, right: 2 };
  it('matches inclusive bounds', () => {
    expect(isInRange(r, 1, 0)).toBe(true);
    expect(isInRange(r, 3, 2)).toBe(true);
    expect(isInRange(r, 2, 1)).toBe(true);
    expect(isInRange(r, 0, 0)).toBe(false);
    expect(isInRange(r, 4, 0)).toBe(false);
    expect(isInRange(r, 2, 3)).toBe(false);
  });
});

describe('stepCell', () => {
  it('moves without wrapping vertically', () => {
    expect(stepCell(2, 1, -1, 0, 10, 3)).toEqual({ i: 1, j: 1 });
    expect(stepCell(0, 1, -1, 0, 10, 3)).toEqual({ i: 0, j: 1 });
    expect(stepCell(9, 1, 1, 0, 10, 3)).toEqual({ i: 9, j: 1 });
  });

  it('wraps horizontally across rows', () => {
    expect(stepCell(2, 2, 0, 1, 10, 3)).toEqual({ i: 3, j: 0 });
    expect(stepCell(2, 0, 0, -1, 10, 3)).toEqual({ i: 1, j: 2 });
    expect(stepCell(9, 2, 0, 1, 10, 3)).toEqual({ i: 9, j: 0 });
  });
});

describe('edgeScrollDelta', () => {
  it('is zero inside the dead zone', () => {
    expect(edgeScrollDelta(200, 100, 400)).toBe(0);
    expect(edgeScrollDelta(128, 100, 400)).toBe(0);
    expect(edgeScrollDelta(372, 100, 400)).toBe(0);
  });

  it('scrolls up above the top margin, capped at max speed', () => {
    const d = edgeScrollDelta(90, 100, 400);
    expect(d).toBeLessThan(0);
    expect(edgeScrollDelta(-1000, 100, 400)).toBe(-26);
  });

  it('scrolls down below the bottom margin, capped at max speed', () => {
    const d = edgeScrollDelta(410, 100, 400);
    expect(d).toBeGreaterThan(0);
    expect(edgeScrollDelta(5000, 100, 400)).toBe(26);
  });

  it('ramps with overshoot', () => {
    expect(Math.abs(edgeScrollDelta(50, 100, 400))).toBeGreaterThan(
      Math.abs(edgeScrollDelta(120, 100, 400))
    );
  });
});

describe('rowFromPointerY', () => {
  it('accounts for the sticky header', () => {
    // scrollTop 0, container top 0, header 32, rows 30px: y=32 -> row 0.
    expect(rowFromPointerY(0, 32, 0, 32, 30, 10)).toBe(0);
    expect(rowFromPointerY(0, 62, 0, 32, 30, 10)).toBe(1);
    expect(rowFromPointerY(0, 10, 0, 32, 30, 10)).toBe(0);
  });

  it('clamps to the table', () => {
    expect(rowFromPointerY(0, 10000, 0, 32, 30, 10)).toBe(9);
    // Pointer above a scrolled container still resolves into the content.
    expect(rowFromPointerY(300, 0, 100, 32, 30, 10)).toBe(5);
    expect(rowFromPointerY(0, -100, 0, 32, 30, 10)).toBe(0);
  });
});

describe('clampIndex', () => {
  it('clamps both ends', () => {
    expect(clampIndex(-1, 9)).toBe(0);
    expect(clampIndex(10, 9)).toBe(9);
    expect(clampIndex(4, 9)).toBe(4);
  });
});

describe('buildCopyText', () => {
  const get = (i: number, j: number) => `r${i}c${j}`;
  it('joins cells as TSV', () => {
    const { text, truncated } = buildCopyText(get, {
      top: 0,
      bottom: 1,
      left: 0,
      right: 2,
    });
    expect(text).toBe('r0c0\tr0c1\tr0c2\nr1c0\tr1c1\tr1c2');
    expect(truncated).toBe(false);
  });

  it('truncates rows past the cell cap', () => {
    const { text, truncated } = buildCopyText(
      get,
      { top: 0, bottom: 100000, left: 0, right: 0 },
      100
    );
    expect(truncated).toBe(true);
    expect(text.split('\n')).toHaveLength(100);
    expect(text.split('\n')[0]).toBe('r0c0');
  });

  it('cap scales with column count', () => {
    const { text, truncated } = buildCopyText(
      get,
      { top: 0, bottom: 100000, left: 0, right: 9 },
      MAX_COPY_CELLS
    );
    expect(truncated).toBe(true);
    expect(text.split('\n')).toHaveLength(Math.floor(MAX_COPY_CELLS / 10));
  });
});

export interface CellPos {
  i: number;
  j: number;
}

export interface CellRange {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export function clampIndex(v: number, max: number): number {
  return Math.max(0, Math.min(max, v));
}

/** Normalize two endpoints into an inclusive range, clamped to the table. */
export function normalizeRange(
  a: CellPos,
  b: CellPos,
  rowCount: number,
  colCount: number
): CellRange | null {
  if (rowCount <= 0 || colCount <= 0) return null;
  return {
    top: clampIndex(Math.min(a.i, b.i), rowCount - 1),
    bottom: clampIndex(Math.max(a.i, b.i), rowCount - 1),
    left: clampIndex(Math.min(a.j, b.j), colCount - 1),
    right: clampIndex(Math.max(a.j, b.j), colCount - 1),
  };
}

export function isInRange(r: CellRange, i: number, j: number): boolean {
  return i >= r.top && i <= r.bottom && j >= r.left && j <= r.right;
}

/** Arrow-key movement with Excel-style horizontal wrap. */
export function stepCell(
  i: number,
  j: number,
  di: number,
  dj: number,
  rowCount: number,
  colCount: number
): CellPos {
  let ni = i + di;
  let nj = j + dj;
  if (dj !== 0) {
    if (nj >= colCount) {
      nj = 0;
      ni++;
    } else if (nj < 0) {
      nj = colCount - 1;
      ni--;
    }
  }
  return { i: clampIndex(ni, rowCount - 1), j: clampIndex(nj, colCount - 1) };
}

/** Vertical autoscroll speed (px/frame) for drag-selection. */
export function edgeScrollDelta(
  clientY: number,
  rectTop: number,
  rectBottom: number,
  margin = 28,
  maxSpeed = 26
): number {
  if (clientY < rectTop + margin) {
    const over = rectTop + margin - clientY;
    return -Math.min(maxSpeed, 6 + over * 0.35);
  }
  if (clientY > rectBottom - margin) {
    const over = clientY - (rectBottom - margin);
    return Math.min(maxSpeed, 6 + over * 0.35);
  }
  return 0;
}

/** Row index under a client-Y, accounting for the sticky header height. */
export function rowFromPointerY(
  scrollTop: number,
  clientY: number,
  containerTop: number,
  headerH: number,
  rowHeight: number,
  rowCount: number
): number {
  return clampIndex(
    Math.floor((scrollTop + (clientY - containerTop) - headerH) / rowHeight),
    rowCount - 1
  );
}

export const MAX_COPY_CELLS = 50_000;

/** Build TSV text for a range, truncated (rows first) past maxCells. */
export function buildCopyText(
  get: (i: number, j: number) => string,
  r: CellRange,
  maxCells = MAX_COPY_CELLS
): { text: string; truncated: boolean } {
  const cols = r.right - r.left + 1;
  const rows = r.bottom - r.top + 1;
  const maxRows = Math.max(1, Math.floor(maxCells / Math.max(1, cols)));
  const takeRows = Math.min(rows, maxRows);
  const lines: string[] = [];
  for (let k = 0; k < takeRows; k++) {
    const i = r.top + k;
    const row: string[] = [];
    for (let j = r.left; j <= r.right; j++) row.push(get(i, j));
    lines.push(row.join('\t'));
  }
  return { text: lines.join('\n'), truncated: takeRows < rows };
}

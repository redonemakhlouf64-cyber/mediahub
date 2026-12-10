/**
 * Contact-sheet grid layout math (pure).
 *
 * Given a frame count and layout options it returns the exact canvas size
 * and every cell position — no DOM required, so it is fully unit-tested.
 */

export interface GridOptions {
  /** Preferred column count (optional if `rows` is given). */
  columns?: number;
  /** Preferred row count (optional if `columns` is given). */
  rows?: number;
  /** Width of one cell in px. */
  cellWidth: number;
  /** Frame aspect (width / height), default 16/9. */
  aspect?: number;
  /** Padding between/around cells in px. */
  padding?: number;
  /** Height reserved under each cell for the timestamp label. */
  labelHeight?: number;
}

export interface GridCell {
  x: number;
  y: number;
}

export interface GridLayout {
  columns: number;
  rows: number;
  cellWidth: number;
  cellHeight: number;
  padding: number;
  labelHeight: number;
  width: number;
  height: number;
  cells: GridCell[];
}

export function computeGrid(count: number, opts: GridOptions): GridLayout {
  if (!Number.isFinite(count) || count < 1) throw new Error("computeGrid: count must be ≥ 1.");
  if (!(opts.cellWidth > 0)) throw new Error("computeGrid: cellWidth must be > 0.");
  const n = Math.floor(count);
  const padding = Math.max(0, Math.floor(opts.padding ?? 8));
  const labelHeight = Math.max(0, Math.floor(opts.labelHeight ?? 20));
  const aspect = opts.aspect && opts.aspect > 0 ? opts.aspect : 16 / 9;
  const cellWidth = Math.max(1, Math.floor(opts.cellWidth));
  const cellHeight = Math.max(1, Math.round(cellWidth / aspect));

  let columns: number;
  let rows: number;
  if (opts.columns && opts.columns > 0) {
    columns = Math.floor(opts.columns);
    rows = Math.max(1, Math.ceil(n / columns));
  } else if (opts.rows && opts.rows > 0) {
    rows = Math.floor(opts.rows);
    columns = Math.max(1, Math.ceil(n / rows));
  } else {
    columns = Math.ceil(Math.sqrt(n));
    rows = Math.ceil(n / columns);
  }
  // Explicit rows that cannot hold every frame are grown, never truncated.
  if (opts.rows && opts.columns && columns * rows < n) rows = Math.ceil(n / columns);

  const width = padding + columns * (cellWidth + padding);
  const height = padding + rows * (cellHeight + labelHeight + padding);

  const cells: GridCell[] = [];
  for (let i = 0; i < n; i++) {
    const col = i % columns;
    const row = Math.floor(i / columns);
    cells.push({
      x: padding + col * (cellWidth + padding),
      y: padding + row * (cellHeight + labelHeight + padding),
    });
  }

  return { columns, rows, cellWidth, cellHeight, padding, labelHeight, width, height, cells };
}

/**
 * Pure cutout operations for the Sticker Maker: brush/shape erasing,
 * near-color flood removal and a patch-based undo history.
 *
 * Everything works on plain RGBA byte arrays — no canvas — so all of it is
 * unit-tested in `__tests__/cutout.test.ts`.
 */

import { clamp } from "../common/math";

/* ------------------------------------------------------------------ history */

/**
 * A rectangular pixel diff between two image states. Only the bounding box
 * of changed pixels is stored, so undo memory stays proportional to what the
 * user actually touched.
 */
export interface Patch {
  x: number;
  y: number;
  width: number;
  height: number;
  before: Uint8ClampedArray;
  after: Uint8ClampedArray;
}

export interface History {
  /** Most recent patch last. */
  undo: Patch[];
  /** Patches that were undone and can be redone (cleared on a new edit). */
  redo: Patch[];
  /** Maximum number of undo steps kept. */
  limit: number;
}

export function createHistory(limit = 30): History {
  return { undo: [], redo: [], limit: Math.max(1, Math.floor(limit)) };
}

export function canUndo(h: History): boolean {
  return h.undo.length > 0;
}

export function canRedo(h: History): boolean {
  return h.redo.length > 0;
}

/** Push a new edit; a null patch (no actual change) is a no-op. */
export function pushPatch(h: History, p: Patch | null): History {
  if (!p) return h;
  const undo = [...h.undo, p];
  while (undo.length > h.limit) undo.shift();
  return { undo, redo: [], limit: h.limit };
}

/**
 * Undo the last edit: writes its `before` pixels back into `data`
 * (mutating it) and returns the new history plus whether anything moved.
 */
export function undoPatch(
  data: Uint8ClampedArray,
  imageWidth: number,
  h: History,
): { history: History; changed: boolean } {
  const p = h.undo[h.undo.length - 1];
  if (!p) return { history: h, changed: false };
  applyPatch(data, imageWidth, p, "before");
  return {
    history: { undo: h.undo.slice(0, -1), redo: [...h.redo, p], limit: h.limit },
    changed: true,
  };
}

/** Re-apply the most recently undone edit. */
export function redoPatch(
  data: Uint8ClampedArray,
  imageWidth: number,
  h: History,
): { history: History; changed: boolean } {
  const p = h.redo[h.redo.length - 1];
  if (!p) return { history: h, changed: false };
  applyPatch(data, imageWidth, p, "after");
  return {
    history: { undo: [...h.undo, p], redo: h.redo.slice(0, -1), limit: h.limit },
    changed: true,
  };
}

/** Compute the bounding-box diff between two same-sized RGBA buffers. */
export function diffPatch(
  before: Uint8ClampedArray,
  after: Uint8ClampedArray,
  width: number,
  height: number,
): Patch | null {
  if (before.length !== after.length || before.length !== width * height * 4) {
    throw new Error("Buffer lengths must equal width × height × 4.");
  }
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      if (
        before[i] !== after[i] ||
        before[i + 1] !== after[i + 1] ||
        before[i + 2] !== after[i + 2] ||
        before[i + 3] !== after[i + 3]
      ) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  const w = maxX - minX + 1;
  const h = maxY - minY + 1;
  const b = new Uint8ClampedArray(w * h * 4);
  const a = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    const off = ((minY + y) * width + minX) * 4;
    b.set(before.subarray(off, off + w * 4), y * w * 4);
    a.set(after.subarray(off, off + w * 4), y * w * 4);
  }
  return { x: minX, y: minY, width: w, height: h, before: b, after: a };
}

/** Write one side of a patch into the image buffer (mutates `data`). */
export function applyPatch(
  data: Uint8ClampedArray,
  imageWidth: number,
  patch: Patch,
  which: "before" | "after",
): void {
  const src = which === "before" ? patch.before : patch.after;
  if (src.length !== patch.width * patch.height * 4) {
    throw new Error("Patch payload does not match its rectangle.");
  }
  for (let y = 0; y < patch.height; y += 1) {
    const dst = ((patch.y + y) * imageWidth + patch.x) * 4;
    data.set(src.subarray(y * patch.width * 4, (y + 1) * patch.width * 4), dst);
  }
}

/* ------------------------------------------------------------------ erasing */

function setAlpha(data: Uint8ClampedArray, i: number, alpha: number): void {
  data[i + 3] = alpha;
}

/**
 * Feathered circular eraser. `hardness` 0..1 controls the solid core:
 * 1 = hard-edged circle, 0 = linear falloff from centre to rim.
 * Multiplies existing alpha (so partially transparent pixels stay partial).
 */
export function stampEraser(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  cx: number,
  cy: number,
  radius: number,
  hardness: number,
): void {
  const r = Math.max(0, radius);
  if (r === 0 || width <= 0 || height <= 0) return;
  const h = clamp(hardness, 0, 1);
  const core = r * h;
  const x0 = Math.max(0, Math.floor(cx - r));
  const x1 = Math.min(width - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r));
  const y1 = Math.min(height - 1, Math.ceil(cy + r));
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const d = Math.hypot(x - cx, y - cy);
      if (d > r) continue;
      let factor: number;
      if (h >= 1) factor = 1;
      else if (d <= core) factor = 1;
      else factor = 1 - (d - core) / Math.max(1e-9, r - core);
      const i = (y * width + x) * 4;
      setAlpha(data, i, Math.round(data[i + 3] * (1 - clamp(factor, 0, 1))));
    }
  }
}

/** Clear (make fully transparent) an integer rectangle, clipped to bounds. */
export function clearRectArea(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  x: number,
  y: number,
  rectW: number,
  rectH: number,
): number {
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(width, Math.ceil(x + rectW));
  const y1 = Math.min(height, Math.ceil(y + rectH));
  let n = 0;
  for (let yy = y0; yy < y1; yy += 1) {
    for (let xx = x0; xx < x1; xx += 1) {
      const i = (yy * width + xx) * 4;
      if (data[i + 3] !== 0) n += 1;
      setAlpha(data, i, 0);
    }
  }
  return n;
}

/** Clear an ellipse inscribed in (cx±rx, cy±ry). rx/ry ≤ 0 is a no-op. */
export function clearEllipseArea(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
): number {
  if (rx <= 0 || ry <= 0 || width <= 0 || height <= 0) return 0;
  const x0 = Math.max(0, Math.floor(cx - rx));
  const x1 = Math.min(width - 1, Math.ceil(cx + rx));
  const y0 = Math.max(0, Math.floor(cy - ry));
  const y1 = Math.min(height - 1, Math.ceil(cy + ry));
  let n = 0;
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      if (dx * dx + dy * dy > 1) continue;
      const i = (y * width + x) * 4;
      if (data[i + 3] !== 0) n += 1;
      setAlpha(data, i, 0);
    }
  }
  return n;
}

/**
 * "Remove near color": flood-fill from a seed with 4-connectivity,
 * clearing every connected pixel whose RGB distance to the *seed* colour is
 * within `tolerance` (0..100 → 0..√3·255 euclidean).
 * Returns the number of pixels cleared.
 */
export function floodClear(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  startX: number,
  startY: number,
  tolerance: number,
): number {
  const sx = Math.floor(startX);
  const sy = Math.floor(startY);
  if (sx < 0 || sy < 0 || sx >= width || sy >= height) return 0;
  const seedI = (sy * width + sx) * 4;
  if (data[seedI + 3] === 0) return 0;
  const sr = data[seedI];
  const sg = data[seedI + 1];
  const sb = data[seedI + 2];
  const maxDist = 441.6729559300629; // √(3·255²)
  const threshold = (clamp(tolerance, 0, 100) / 100) * maxDist;
  const thr2 = threshold * threshold;

  const visited = new Uint8Array(width * height);
  const queue: number[] = [sy * width + sx];
  visited[queue[0]] = 1;
  let head = 0;
  let cleared = 0;

  while (head < queue.length) {
    const p = queue[head];
    head += 1;
    const i = p * 4;
    const dr = data[i] - sr;
    const dg = data[i + 1] - sg;
    const db = data[i + 2] - sb;
    if (dr * dr + dg * dg + db * db > thr2) continue; // outside tolerance
    setAlpha(data, i, 0);
    cleared += 1;

    const px = p % width;
    const py = (p / width) | 0;
    const neighbours = [
      px > 0 ? p - 1 : -1,
      px < width - 1 ? p + 1 : -1,
      py > 0 ? p - width : -1,
      py < height - 1 ? p + width : -1,
    ];
    for (const np of neighbours) {
      if (np < 0 || visited[np]) continue;
      visited[np] = 1;
      queue.push(np);
    }
  }
  return cleared;
}

/* ------------------------------------------------------------------- strokes */

export interface Point {
  x: number;
  y: number;
}

/** Points along a straight segment, spaced `spacing` px apart (inclusive ends). */
export function interpolateLine(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  spacing: number,
): Point[] {
  if (!(spacing > 0)) throw new Error("Spacing must be positive.");
  const dist = Math.hypot(x1 - x0, y1 - y0);
  if (dist === 0) return [{ x: x0, y: y0 }];
  const steps = Math.max(1, Math.ceil(dist / spacing));
  const pts: Point[] = [];
  for (let s = 0; s <= steps; s += 1) {
    const t = s / steps;
    pts.push({ x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t });
  }
  return pts;
}

/**
 * Perceptual image hashes for the Duplicate Detector.
 *
 * aHash (average), dHash (gradient) and pHash (8×8 DCT-II of a 32×32
 * greyscale) are computed from plain typed arrays — no canvas — so they are
 * unit-tested on synthetic patterns in `__tests__/hash.test.ts`.
 */

import { luma } from "../common/math";

export type Bits = Uint8Array; // packed, 8 bits per byte (bit i → byte[i>>3] & (1 << (i&7)))

/** Greyscale (Rec.709) plane from an RGBA buffer. */
export function toGray(width: number, height: number, rgba: Uint8ClampedArray | Uint8Array): Float64Array {
  if (rgba.length !== width * height * 4) {
    throw new Error("Buffer length must equal width × height × 4.");
  }
  const out = new Float64Array(width * height);
  for (let i = 0, p = 0; p < out.length; p += 1, i += 4) {
    out[p] = luma(rgba[i], rgba[i + 1], rgba[i + 2]);
  }
  return out;
}

/**
 * Area-averaged box resample of a greyscale plane to `dstW × dstH`.
 * Fractional source coverage is weighted correctly, which is what makes the
 * same pattern hash identically at different resolutions.
 */
export function resizeGray(
  src: Float64Array,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
): Float64Array {
  if (src.length !== srcW * srcH) throw new Error("Source plane size mismatch.");
  if (dstW <= 0 || dstH <= 0) throw new Error("Destination size must be positive.");
  const out = new Float64Array(dstW * dstH);
  const sx = srcW / dstW;
  const sy = srcH / dstH;
  for (let y = 0; y < dstH; y += 1) {
    const y0 = y * sy;
    const y1 = (y + 1) * sy;
    for (let x = 0; x < dstW; x += 1) {
      const x0 = x * sx;
      const x1 = (x + 1) * sx;
      let sum = 0;
      let weight = 0;
      for (let yy = Math.floor(y0); yy < Math.min(Math.ceil(y1), srcH); yy += 1) {
        const wy = Math.min(y1, yy + 1) - Math.max(y0, yy);
        for (let xx = Math.floor(x0); xx < Math.min(Math.ceil(x1), srcW); xx += 1) {
          const wx = Math.min(x1, xx + 1) - Math.max(x0, xx);
          sum += src[yy * srcW + xx] * wx * wy;
          weight += wx * wy;
        }
      }
      out[y * dstW + x] = weight > 0 ? sum / weight : 0;
    }
  }
  return out;
}

function setBit(bits: Bits, i: number, on: boolean): void {
  if (on) bits[i >> 3] |= 1 << (i & 7);
}

function getBit(bits: Bits, i: number): boolean {
  return ((bits[i >> 3] >> (i & 7)) & 1) === 1;
}

/**
 * Comparisons tolerate this much float noise. Resampling a pattern at two
 * different resolutions yields values that are mathematically equal but
 * differ by ~1e-13; without an epsilon those borderline ties would flip
 * bits at random and destroy resolution independence.
 */
const EPS = 1e-6;

function mean(plane: Float64Array): number {
  let s = 0;
  for (const v of plane) s += v;
  return s / (plane.length || 1);
}

/** aHash: each cell above the plane mean → 1. Needs a `size×size` plane. */
export function aHashBits(plane: Float64Array, size = 8): Bits {
  if (plane.length !== size * size) throw new Error("aHash plane must be size × size.");
  const bits = new Uint8Array(Math.ceil((size * size) / 8));
  const m = mean(plane);
  for (let i = 0; i < plane.length; i += 1) setBit(bits, i, plane[i] > m + EPS);
  return bits;
}

/** dHash: 9×8 plane, bit = left cell > right cell (horizontal gradient). */
export function dHashBits(plane: Float64Array, width = 9, height = 8): Bits {
  if (plane.length !== width * height) throw new Error("dHash plane must be 9 × 8.");
  const bits = new Uint8Array(Math.ceil((width - 1) * height / 8));
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width - 1; x += 1) {
      setBit(bits, y * (width - 1) + x, plane[y * width + x] > plane[y * width + x + 1] + EPS);
    }
  }
  return bits;
}

/**
 * Naive O(n⁴) DCT-II over an 8×8 block (row-major, 64 values).
 * F(u,v) = ¼·C(u)·C(v)·ΣΣ f(x,y)·cos((2x+1)uπ/16)·cos((2y+1)vπ/16)
 */
export function dct8x8(block: Float64Array): Float64Array {
  if (block.length !== 64) throw new Error("DCT block must have 64 values.");
  const out = new Float64Array(64);
  for (let u = 0; u < 8; u += 1) {
    for (let v = 0; v < 8; v += 1) {
      let sum = 0;
      for (let x = 0; x < 8; x += 1) {
        const cx = Math.cos(((2 * x + 1) * u * Math.PI) / 16);
        for (let y = 0; y < 8; y += 1) {
          sum += block[y * 8 + x] * cx * Math.cos(((2 * y + 1) * v * Math.PI) / 16);
        }
      }
      const cu = u === 0 ? Math.SQRT1_2 : 1;
      const cv = v === 0 ? Math.SQRT1_2 : 1;
      out[v * 8 + u] = 0.25 * cu * cv * sum;
    }
  }
  return out;
}

/**
 * pHash: 32×32 greyscale → DCT-II (manual, separable) → top-left 8×8
 * low-frequency block → bit vs the median of the 63 AC coefficients (the DC
 * term is dropped and forced to 0 so overall brightness cannot dominate).
 */
export function pHashBits(plane: Float64Array): Bits {
  if (plane.length !== 32 * 32) throw new Error("pHash plane must be 32 × 32.");
  const full = dct2d(plane, 32);
  const low = new Float64Array(64);
  for (let y = 0; y < 8; y += 1) {
    for (let x = 0; x < 8; x += 1) low[y * 8 + x] = full[y * 32 + x];
  }
  // median of AC coefficients (skip DC at index 0)
  const ac: number[] = [];
  for (let i = 1; i < 64; i += 1) ac.push(low[i]);
  ac.sort((a, b) => a - b);
  const median = ac[ac.length >> 1];
  const bits = new Uint8Array(8);
  for (let i = 0; i < 64; i += 1) setBit(bits, i, low[i] > median + EPS);
  // DC bit is always 0 by construction (excluded from the median) — force it off
  setBit(bits, 0, false);
  return bits;
}

/** Separable 2D DCT-II for an n×n plane (n must be a power of two ≥ 2). */
export function dct2d(plane: Float64Array, n: number): Float64Array {
  if (plane.length !== n * n) throw new Error("DCT plane size mismatch.");
  if (n < 2 || (n & (n - 1)) !== 0) throw new Error("DCT size must be a power of two ≥ 2.");
  const cos = (i: number, k: number): number => Math.cos(((2 * i + 1) * k * Math.PI) / (2 * n));
  const c = (k: number): number => (k === 0 ? Math.SQRT1_2 : 1);
  const norm = Math.sqrt(2 / n);
  const tmp = new Float64Array(n * n);
  const out = new Float64Array(n * n);

  // rows: F1(x, v) = Σ_y f(x,y) cos((2y+1)vπ/2n) — operate column-wise first
  for (let x = 0; x < n; x += 1) {
    for (let v = 0; v < n; v += 1) {
      let s = 0;
      for (let y = 0; y < n; y += 1) s += plane[y * n + x] * cos(y, v);
      tmp[v * n + x] = s;
    }
  }
  // columns: F(u, v) = Σ_x F1(x,v) cos((2x+1)uπ/2n) · normalization
  for (let v = 0; v < n; v += 1) {
    for (let u = 0; u < n; u += 1) {
      let s = 0;
      for (let x = 0; x < n; x += 1) s += tmp[v * n + x] * cos(x, u);
      out[v * n + u] = norm * norm * c(u) * c(v) * s;
    }
  }
  return out;
}

/** Hamming distance between two equal-length bit arrays (popcount of XOR). */
export function hammingDistance(a: Bits, b: Bits): number {
  if (a.length !== b.length) throw new Error("Hashes must have the same length.");
  let d = 0;
  for (let i = 0; i < a.length; i += 1) {
    let x = a[i] ^ b[i];
    while (x) {
      d += x & 1;
      x >>= 1;
    }
  }
  return d;
}

/** Similarity 0..1 (1 = identical) for a given hash length in bits. */
export function similarity(a: Bits, b: Bits): number {
  const bits = a.length * 8;
  return 1 - hammingDistance(a, b) / bits;
}

/** Binary display string, e.g. "011010…". */
export function binaryString(bits: Bits): string {
  let s = "";
  for (let i = 0; i < bits.length * 8; i += 1) s += getBit(bits, i) ? "1" : "0";
  return s;
}

export type HashKind = "aHash" | "dHash" | "pHash";

export interface ImageHashes {
  aHash: Bits;
  dHash: Bits;
  pHash: Bits;
}

/**
 * Compute all three hashes from an RGBA buffer.
 * Input size is arbitrary — everything is resampled to the hash grids.
 */
export function computeHashes(width: number, height: number, rgba: Uint8ClampedArray | Uint8Array): ImageHashes {
  const gray = toGray(width, height, rgba);
  return {
    aHash: aHashBits(resizeGray(gray, width, height, 8, 8)),
    dHash: dHashBits(resizeGray(gray, width, height, 9, 8)),
    pHash: pHashBits(resizeGray(gray, width, height, 32, 32)),
  };
}

export function hashOf(h: ImageHashes, kind: HashKind): Bits {
  return kind === "aHash" ? h.aHash : kind === "dHash" ? h.dHash : h.pHash;
}

export interface GroupResult {
  /** Clusters of ids where every pair is within `threshold`. */
  groups: string[][];
  /** Ids that matched nothing. */
  unique: string[];
}

/**
 * Union-find grouping: two entries join a group when their Hamming distance
 * ≤ `threshold`. Groups are transitive (A~B, B~C ⇒ one group).
 */
export function groupBySimilarity(
  entries: { id: string; bits: Bits }[],
  threshold: number,
): GroupResult {
  const parent = entries.map((_, i) => i);
  const find = (i: number): number => {
    let r = i;
    while (parent[r] !== r) r = parent[r];
    while (parent[i] !== r) {
      const next = parent[i];
      parent[i] = r;
      i = next;
    }
    return r;
  };
  const union = (a: number, b: number): void => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };

  for (let i = 0; i < entries.length; i += 1) {
    for (let j = i + 1; j < entries.length; j += 1) {
      if (hammingDistance(entries[i].bits, entries[j].bits) <= threshold) union(i, j);
    }
  }

  const byRoot = new Map<number, string[]>();
  entries.forEach((e, i) => {
    const r = find(i);
    const list = byRoot.get(r);
    if (list) list.push(e.id);
    else byRoot.set(r, [e.id]);
  });

  const groups: string[][] = [];
  const unique: string[] = [];
  for (const list of byRoot.values()) {
    if (list.length > 1) groups.push(list);
    else unique.push(list[0]);
  }
  groups.sort((a, b) => b.length - a.length);
  return { groups, unique };
}

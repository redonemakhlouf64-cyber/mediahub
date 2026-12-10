/**
 * Colour quantization for the Color Palette tool.
 *
 * Median-cut and k-means run on plain RGB triplet arrays sampled from the
 * image — pure, deterministic (k-means is seeded) and unit-tested in
 * `__tests__/quantize.test.ts`.
 */

import { mulberry32, rgbToHex } from "../common/math";

export interface Swatch {
  r: number;
  g: number;
  b: number;
  /** How many sampled pixels landed in this bucket (population weight). */
  count: number;
  hex: string;
}

export type Rgb = [number, number, number];

/**
 * Flat-sample an RGBA buffer every `step` pixels, skipping pixels that are
 * mostly transparent (they would pollute the palette with "nothing").
 */
export function samplePixels(
  data: Uint8ClampedArray | Uint8Array,
  step: number,
): number[][] {
  const s = Math.max(1, Math.floor(step));
  const out: number[][] = [];
  for (let i = 0; i + 3 < data.length; i += 4 * s) {
    if (data[i + 3] < 128) continue;
    out.push([data[i], data[i + 1], data[i + 2]]);
  }
  return out;
}

interface Bucket {
  pixels: number[][];
}

function channelRange(pixels: number[][], ch: number): number {
  let min = 255;
  let max = 0;
  for (const p of pixels) {
    if (p[ch] < min) min = p[ch];
    if (p[ch] > max) max = p[ch];
  }
  return max - min;
}

function widestChannel(pixels: number[][]): number {
  let best = 0;
  let bestRange = -1;
  for (let ch = 0; ch < 3; ch += 1) {
    const r = channelRange(pixels, ch);
    if (r > bestRange) {
      bestRange = r;
      best = ch;
    }
  }
  return best;
}

function average(pixels: number[][]): Rgb {
  let r = 0;
  let g = 0;
  let b = 0;
  for (const p of pixels) {
    r += p[0];
    g += p[1];
    b += p[2];
  }
  const n = pixels.length || 1;
  return [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
}

/**
 * Median cut: repeatedly split the bucket with the widest channel range at
 * its median until `maxColors` buckets exist (or no bucket can split).
 * Returns one representative colour per bucket with its population count.
 */
export function medianCut(pixels: number[][], maxColors: number): Swatch[] {
  const k = Math.max(1, Math.floor(maxColors));
  if (pixels.length === 0) return [];
  const buckets: Bucket[] = [{ pixels: pixels.slice() }];

  while (buckets.length < k) {
    // pick the splittable bucket with the widest range × population
    let bi = -1;
    let score = 0;
    for (let i = 0; i < buckets.length; i += 1) {
      const b = buckets[i];
      if (b.pixels.length < 2) continue;
      const range = channelRange(b.pixels, widestChannel(b.pixels));
      if (range === 0) continue; // uniform bucket, cannot split
      const s = range * b.pixels.length;
      if (s > score) {
        score = s;
        bi = i;
      }
    }
    if (bi < 0) break;
    const bucket = buckets[bi];
    const ch = widestChannel(bucket.pixels);
    bucket.pixels.sort((a, b2) => a[ch] - b2[ch]);
    const mid = bucket.pixels.length >> 1;
    buckets.splice(bi, 1, { pixels: bucket.pixels.slice(0, mid) }, { pixels: bucket.pixels.slice(mid) });
  }

  return buckets
    .filter((b) => b.pixels.length > 0)
    .map((b) => {
      const [r, g, bl] = average(b.pixels);
      return { r, g, b: bl, count: b.pixels.length, hex: rgbToHex(r, g, bl) };
    });
}

function dist2(a: number[], c: Rgb): number {
  const dr = a[0] - c[0];
  const dg = a[1] - c[1];
  const db = a[2] - c[2];
  return dr * dr + dg * dg + db * db;
}

/**
 * Seeded k-means++ initialization: first centre random, each next centre is
 * the point with the largest squared distance to its nearest centre.
 */
function initCentroids(pixels: number[][], k: number, seed: number): Rgb[] {
  const rnd = mulberry32(seed >>> 0);
  const centres: Rgb[] = [];
  const first = pixels[Math.floor(rnd() * pixels.length) % pixels.length];
  centres.push([first[0], first[1], first[2]]);

  while (centres.length < k) {
    let bestIdx = 0;
    let bestD = -1;
    for (let i = 0; i < pixels.length; i += 1) {
      let nearest = Infinity;
      for (const c of centres) {
        const d = dist2(pixels[i], c);
        if (d < nearest) nearest = d;
      }
      if (nearest > bestD) {
        bestD = nearest;
        bestIdx = i;
      }
    }
    const p = pixels[bestIdx];
    centres.push([p[0], p[1], p[2]]);
  }
  return centres;
}

/**
 * Lloyd's k-means with seeded k-means++ init. Empty clusters are re-seeded
 * with the point farthest from its assigned centre so `k` colours always
 * come back (when enough distinct pixels exist).
 */
export function kMeans(
  pixels: number[][],
  k: number,
  iterations: number,
  seed = 1,
): Swatch[] {
  const kk = Math.max(1, Math.floor(k));
  if (pixels.length === 0) return [];
  const iters = Math.max(0, Math.floor(iterations));
  let centres = initCentroids(pixels, Math.min(kk, pixels.length), seed);
  const sums = new Float64Array(centres.length * 3);
  const counts = new Uint32Array(centres.length);

  for (let it = 0; it < iters; it += 1) {
    sums.fill(0);
    counts.fill(0);
    // assign
    for (const p of pixels) {
      let best = 0;
      let bestD = Infinity;
      for (let c = 0; c < centres.length; c += 1) {
        const d = dist2(p, centres[c]);
        if (d < bestD) {
          bestD = d;
          best = c;
        }
      }
      sums[best * 3] += p[0];
      sums[best * 3 + 1] += p[1];
      sums[best * 3 + 2] += p[2];
      counts[best] += 1;
    }
    // update (re-seed empty clusters with the worst-fit pixel)
    const next: Rgb[] = [];
    for (let c = 0; c < centres.length; c += 1) {
      if (counts[c] > 0) {
        next.push([
          Math.round(sums[c * 3] / counts[c]),
          Math.round(sums[c * 3 + 1] / counts[c]),
          Math.round(sums[c * 3 + 2] / counts[c]),
        ]);
      } else {
        // farthest pixel from its centre
        let farIdx = 0;
        let farD = -1;
        for (let i = 0; i < pixels.length; i += 1) {
          const p = pixels[i];
          let nearest = Infinity;
          for (const cc of centres) nearest = Math.min(nearest, dist2(p, cc));
          if (nearest > farD) {
            farD = nearest;
            farIdx = i;
          }
        }
        const p = pixels[farIdx];
        next.push([p[0], p[1], p[2]]);
      }
    }
    centres = next;
  }

  // final assignment for counts + hex
  const finalCounts = new Uint32Array(centres.length);
  for (const p of pixels) {
    let best = 0;
    let bestD = Infinity;
    for (let c = 0; c < centres.length; c += 1) {
      const d = dist2(p, centres[c]);
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    finalCounts[best] += 1;
  }

  return centres.map((c, i) => ({
    r: c[0],
    g: c[1],
    b: c[2],
    count: finalCounts[i],
    hex: rgbToHex(c[0], c[1], c[2]),
  }));
}

export type QuantizeMethod = "median-cut" | "k-means";

/** Quantize sampled pixels into up to `count` swatches, sorted by population. */
export function quantize(
  pixels: number[][],
  count: number,
  method: QuantizeMethod,
  seed = 1,
): Swatch[] {
  const swatches =
    method === "k-means"
      ? kMeans(pixels, count, 12, seed)
      : medianCut(pixels, count);
  return swatches
    .filter((s) => s.count > 0)
    .sort((a, b) => b.count - a.count || a.hex.localeCompare(b.hex));
}

/** `#a #b #c` list for copying / saving as text. */
export function hexList(swatches: readonly Swatch[]): string {
  return swatches.map((s) => s.hex).join(" ");
}

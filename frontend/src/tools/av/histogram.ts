/**
 * Frame colour histograms and similarity scoring for scene detection.
 *
 * Pure functions over RGBA byte arrays (as produced by `getImageData`),
 * unit-tested with synthetic frames.
 */

export interface HistogramOptions {
  /** Bins per colour channel (default 32). */
  bins?: number;
  /** Sample every Nth pixel for speed (default 1 = every pixel). */
  step?: number;
}

/**
 * Normalised RGB histogram: `bins × 3` values summing to 1.
 * Bin index for value v (0..255) is `floor(v * bins / 256)`.
 */
export function computeRgbHistogram(rgba: Uint8ClampedArray, opts: HistogramOptions = {}): Float32Array {
  const bins = Math.max(1, Math.floor(opts.bins ?? 32));
  const step = Math.max(1, Math.floor(opts.step ?? 1));
  const hist = new Float32Array(bins * 3);
  const pixels = Math.floor(rgba.length / 4);
  let counted = 0;
  for (let p = 0; p < pixels; p += step) {
    const o = p * 4;
    for (let c = 0; c < 3; c++) {
      const bin = Math.min(bins - 1, Math.floor((rgba[o + c] * bins) / 256));
      hist[c * bins + bin] += 1;
    }
    counted++;
  }
  if (counted > 0) {
    const norm = 1 / (counted * 3);
    for (let i = 0; i < hist.length; i++) hist[i] *= norm;
  }
  return hist;
}

/** Histogram intersection in [0, 1]; identical distributions → 1. */
export function histogramIntersection(a: Float32Array, b: Float32Array): number {
  if (a.length !== b.length) throw new Error("histogramIntersection: length mismatch.");
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.min(a[i], b[i]);
  return Math.max(0, Math.min(1, sum));
}

/** 1 − intersection: 0 = identical, 1 = disjoint. */
export function histogramDifference(a: Float32Array, b: Float32Array): number {
  return 1 - histogramIntersection(a, b);
}

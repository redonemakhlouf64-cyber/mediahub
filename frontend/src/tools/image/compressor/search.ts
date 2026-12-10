/**
 * Pure logic for the Image Compressor.
 *
 * The quality search is verified against *actual* encoded blob sizes: the
 * caller supplies a `measure` callback that really encodes at a given
 * quality and reports the resulting byte length. Nothing here guesses a
 * bitrate — every number that reaches the UI was measured.
 */

export interface SearchOptions {
  /** Lowest quality tried (default 0.05). */
  min?: number;
  /** Highest quality tried (default 0.95). */
  max?: number;
  /** Maximum real encodes (default 8 → ≤256× granularity is irrelevant, 8 is plenty). */
  iterations?: number;
}

export interface QualityProbe<Q> {
  size: number;
  payload: Q;
}

export interface SearchResult<Q> {
  /** Chosen quality (0..1). */
  quality: number;
  /** Measured size in bytes of the payload at that quality. */
  size: number;
  /** The actual encoded payload from the final accepted measurement. */
  payload: Q;
  /** True when the measured size is ≤ targetBytes. */
  reached: boolean;
  /** How many real encodes were performed. */
  iterations: number;
}

/**
 * Binary search for the highest quality whose *measured* output stays under
 * `targetBytes`. Assumes encoding size grows monotonically with quality —
 * true for JPEG/WebP/AVIF encoders in practice; if a browser's encoder
 * behaves oddly the search still returns a real measurement, just possibly
 * not the optimum.
 *
 * Never returns a payload larger than `targetBytes` unless even the minimum
 * quality cannot get under it, in which case `reached` is false and the
 * smallest real measurement is returned.
 */
export async function findQualityForSize<Q>(
  measure: (quality: number) => Promise<QualityProbe<Q>>,
  targetBytes: number,
  opts: SearchOptions = {},
): Promise<SearchResult<Q>> {
  const min = opts.min ?? 0.05;
  const max = opts.max ?? 0.95;
  const maxIter = Math.max(1, opts.iterations ?? 8);

  if (!(targetBytes > 0)) throw new Error("Target size must be greater than zero.");
  if (!(min > 0 && min < max && max <= 1)) {
    throw new Error("Quality bounds must satisfy 0 < min < max ≤ 1.");
  }

  let iterations = 0;
  const at = async (q: number): Promise<QualityProbe<Q>> => {
    iterations += 1;
    return measure(q);
  };

  // Already under target at maximum quality → nothing to search.
  const top = await at(max);
  if (top.size <= targetBytes) {
    return { quality: max, size: top.size, payload: top.payload, reached: true, iterations };
  }

  // Not reachable even at minimum quality → report honestly.
  const bottom = await at(min);
  if (bottom.size > targetBytes) {
    return {
      quality: min,
      size: bottom.size,
      payload: bottom.payload,
      reached: false,
      iterations,
    };
  }

  let lo = min;
  let hi = max;
  let best = bottom; // invariant: best.size <= targetBytes
  let bestQ = min;

  while (iterations < maxIter) {
    const q = (lo + hi) / 2;
    const probe = await at(q);
    if (probe.size <= targetBytes) {
      best = probe;
      bestQ = q;
      lo = q;
    } else {
      hi = q;
    }
  }

  return { quality: bestQ, size: best.size, payload: best.payload, reached: true, iterations };
}

export interface Dims {
  width: number;
  height: number;
}

/** Scale `w×h` down so both sides fit inside `maxW×maxH` (never enlarges). */
export function fitWithin(w: number, h: number, maxW: number, maxH: number): Dims {
  if (w <= 0 || h <= 0) throw new Error("Source dimensions must be positive.");
  const scale = Math.min(1, maxW / w, maxH / h);
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
}

/** Scale so the longest side equals `maxDim` (never enlarges). */
export function fitLongestSide(w: number, h: number, maxDim: number): Dims {
  return fitWithin(w, h, maxDim, maxDim);
}

/** Saved percentage (0..100) of going from `before` to `after` bytes. */
export function savedPercent(before: number, after: number): number {
  if (before <= 0) return 0;
  return ((before - after) / before) * 100;
}

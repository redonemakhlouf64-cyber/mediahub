/**
 * Audio DSP: level statistics and waveform envelope computation.
 *
 * All functions are pure over typed arrays — no Web Audio / canvas needed —
 * so they are unit-testable with synthetic signals.
 */

export interface AudioStats {
  /** Sample peak, dBFS. */
  peakDb: number;
  /** 4× linearly oversampled peak (a practical true-peak estimate), dBFS. */
  truePeakDb: number;
  /** Overall RMS level, dBFS. */
  rmsDb: number;
  /** Mean sample value (DC bias), linear. */
  dcOffset: number;
}

export function peakLinear(samples: Float32Array): number {
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = Math.abs(samples[i]);
    if (v > peak) peak = v;
  }
  return peak;
}

export function rmsLinear(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  return Math.sqrt(sum / samples.length);
}

export function meanLinear(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i];
  return sum / samples.length;
}

/** Linear amplitude → decibels. Silence maps to −Infinity. */
export function toDb(linear: number): number {
  if (!(linear > 0)) return Number.NEGATIVE_INFINITY;
  return 20 * Math.log10(linear);
}

const SINC_HALFWIDTH = 8; // window half-width in input samples

function sinc(u: number): number {
  if (u === 0) return 1;
  const x = Math.PI * u;
  return Math.sin(x) / x;
}

/**
 * Estimated true peak via 4× band-limited (windowed-sinc) interpolation.
 *
 * Linear interpolation can never exceed the sample peak, so a proper
 * true-peak estimate uses a Hann-windowed sinc kernel to reconstruct the
 * continuous waveform between samples and takes its largest magnitude.
 */
export function truePeakLinear(samples: Float32Array, oversample = 4): number {
  const n = samples.length;
  let peak = peakLinear(samples);
  if (n < 2 || oversample < 2) return peak;
  const L = Math.max(2, Math.floor(oversample));
  const T = SINC_HALFWIDTH;
  // Interpolate only where the full kernel fits: near the edges the kernel
  // would be truncated against zero-padding and ring (Gibbs), producing
  // bogus overshoot. The outer T samples are covered by the plain peak.
  for (let i = T; i <= n - 1 - T; i++) {
    for (let k = 0; k < L; k++) {
      const t = i + k / L;
      if (t > n - 1 - T) break;
      let acc = 0;
      const center = Math.floor(t);
      for (let j = center - T; j <= center + T; j++) {
        if (j < 0 || j >= n) continue;
        const u = t - j;
        const win = 0.5 * (1 + Math.cos((Math.PI * u) / T));
        acc += samples[j] * sinc(u) * win;
      }
      const v = Math.abs(acc);
      if (v > peak) peak = v;
    }
  }
  return peak;
}

/** Level statistics across all channels of a buffer. */
export function computeStats(channels: Float32Array[]): AudioStats {
  let peak = 0;
  let truePeak = 0;
  let sumSq = 0;
  let total = 0;
  let dcSum = 0;
  for (const ch of channels) {
    peak = Math.max(peak, peakLinear(ch));
    truePeak = Math.max(truePeak, truePeakLinear(ch));
    dcSum += meanLinear(ch) * ch.length;
    total += ch.length;
    for (let i = 0; i < ch.length; i++) sumSq += ch[i] * ch[i];
  }
  const rms = total > 0 ? Math.sqrt(sumSq / total) : 0;
  return {
    peakDb: toDb(peak),
    truePeakDb: toDb(truePeak),
    rmsDb: toDb(rms),
    dcOffset: total > 0 ? dcSum / total : 0,
  };
}

export interface Envelope {
  /** Per-pixel minimum sample value. */
  min: Float32Array;
  /** Per-pixel maximum sample value. */
  max: Float32Array;
  /** Per-pixel RMS across all channels. */
  rms: Float32Array;
}

/**
 * Min/max peak + RMS envelope for samples `[start, end)` rendered into
 * `pixels` columns across all channels. The visible window is scanned
 * directly, so any zoom level shows true sample detail.
 */
export function computeEnvelopeRange(
  channels: Float32Array[],
  start: number,
  end: number,
  pixels: number,
): Envelope {
  const px = Math.max(1, Math.floor(pixels));
  const min = new Float32Array(px);
  const max = new Float32Array(px);
  const rms = new Float32Array(px);
  if (channels.length === 0) return { min, max, rms };

  const totalFrames = channels[0].length;
  const from = Math.max(0, Math.floor(start));
  const to = Math.min(totalFrames, Math.ceil(end));
  if (to <= from) return { min, max, rms };
  const span = to - from;

  for (let p = 0; p < px; p++) {
    const s0 = from + Math.floor((p * span) / px);
    const s1 = Math.max(s0 + 1, from + Math.floor(((p + 1) * span) / px));
    let lo = Number.POSITIVE_INFINITY;
    let hi = Number.NEGATIVE_INFINITY;
    let sumSq = 0;
    let n = 0;
    for (const ch of channels) {
      const limit = Math.min(s1, ch.length);
      for (let i = s0; i < limit; i++) {
        const v = ch[i];
        if (v < lo) lo = v;
        if (v > hi) hi = v;
        sumSq += v * v;
        n++;
      }
    }
    if (n === 0) continue;
    min[p] = lo;
    max[p] = hi;
    rms[p] = Math.sqrt(sumSq / n);
  }
  return { min, max, rms };
}

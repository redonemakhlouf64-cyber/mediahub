/**
 * Sample-rate conversion via linear interpolation.
 *
 * Pure and dependency-free so it can be unit-tested with synthetic arrays.
 * (Quality note: linear interpolation is fine for speech/general preview use;
 * high-ratio conversions sound better with a windowed-sinc resampler.)
 */

/** Resample a mono signal from `fromRate` Hz to `toRate` Hz. */
export function resampleLinear(input: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (!Number.isFinite(fromRate) || !Number.isFinite(toRate) || fromRate <= 0 || toRate <= 0) {
    throw new Error("resampleLinear: sample rates must be positive numbers.");
  }
  if (input.length === 0 || fromRate === toRate) return input.slice();
  const ratio = fromRate / toRate;
  const outLength = Math.max(1, Math.round(input.length * toRate / fromRate));
  const out = new Float32Array(outLength);
  const last = input.length - 1;
  for (let i = 0; i < outLength; i++) {
    const pos = i * ratio;
    const i0 = Math.floor(pos);
    if (i0 >= last) {
      out[i] = input[last];
    } else {
      const frac = pos - i0;
      out[i] = input[i0] * (1 - frac) + input[i0 + 1] * frac;
    }
  }
  return out;
}

/** Resample every channel of a multichannel buffer. */
export function resampleChannels(channels: Float32Array[], fromRate: number, toRate: number): Float32Array[] {
  if (fromRate === toRate) return channels.map((c) => c.slice());
  return channels.map((c) => resampleLinear(c, fromRate, toRate));
}

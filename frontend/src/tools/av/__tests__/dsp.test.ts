import { describe, it, expect } from "vitest";
import {
  peakLinear,
  rmsLinear,
  meanLinear,
  toDb,
  truePeakLinear,
  computeStats,
  computeEnvelopeRange,
} from "../dsp";

describe("dsp statistics", () => {
  it("computes peak, RMS, mean and dB", () => {
    const s = new Float32Array([1, -0.5, 0.25]);
    expect(peakLinear(s)).toBe(1);
    expect(meanLinear(s)).toBeCloseTo((1 - 0.5 + 0.25) / 3, 6);
    expect(rmsLinear(s)).toBeCloseTo(Math.sqrt((1 + 0.25 + 0.0625) / 3), 6);
    expect(toDb(1)).toBeCloseTo(0, 6);
    expect(toDb(0.5)).toBeCloseTo(-6.0206, 3);
    expect(toDb(0)).toBe(Number.NEGATIVE_INFINITY);
  });

  it("computes RMS of a full-scale sine as ≈ −3.01 dBFS", () => {
    const n = 4000;
    const sine = new Float32Array(n);
    for (let i = 0; i < n; i++) sine[i] = Math.sin((2 * Math.PI * i) / 100);
    const stats = computeStats([sine]);
    expect(stats.peakDb).toBeCloseTo(0, 2);
    expect(stats.rmsDb).toBeCloseTo(-3.01, 1);
    expect(stats.dcOffset).toBeCloseTo(0, 3);
    expect(stats.truePeakDb).toBeGreaterThanOrEqual(stats.peakDb - 1e-9);
  });

  it("detects DC offset", () => {
    const s = new Float32Array(100).fill(0.1);
    expect(meanLinear(s)).toBeCloseTo(0.1, 6);
    expect(computeStats([s]).dcOffset).toBeCloseTo(0.1, 6);
    expect(computeStats([s]).peakDb).toBeCloseTo(toDb(0.1), 6);
  });

  it("true peak exceeds the sample peak for inter-sample peaks", () => {
    const s = new Float32Array([0, 1, 0, -1, 0]);
    // Band-limited reconstruction of this near-impulse slightly overshoots
    // (Gibbs) — a true-peak meter reports >0 dBFS here too.
    expect(truePeakLinear(s, 4)).toBeCloseTo(1, 1);
    // Sine whose maximum falls between samples 2 and 3: sampled peak is
    // 0.9877 but the continuous waveform reaches 1.0.
    const n = 64;
    const omega = (2 * Math.PI) / 10;
    const sine = new Float32Array(n);
    for (let i = 0; i < n; i++) sine[i] = Math.sin(omega * i + omega / 4);
    const sampled = peakLinear(sine);
    const tp = truePeakLinear(sine, 4);
    expect(sampled).toBeLessThan(0.99);
    expect(tp).toBeGreaterThan(sampled);
    expect(tp).toBeGreaterThan(0.99);
    expect(tp).toBeLessThan(1.02);
    expect(truePeakLinear(new Float32Array([0.5]))).toBeCloseTo(0.5, 6);
  });

  it("handles empty buffers without throwing", () => {
    const stats = computeStats([new Float32Array(0)]);
    expect(stats.peakDb).toBe(Number.NEGATIVE_INFINITY);
    expect(stats.rmsDb).toBe(Number.NEGATIVE_INFINITY);
    expect(stats.dcOffset).toBe(0);
    expect(computeStats([]).rmsDb).toBe(Number.NEGATIVE_INFINITY);
  });
});

describe("computeEnvelopeRange", () => {
  it("returns per-pixel min/max/rms over the requested window", () => {
    const ch = new Float32Array([1, -1, 0.5, -0.5, 0.25, -0.25, 0, 0]);
    const env = computeEnvelopeRange([ch], 0, 8, 4);
    expect(env.min).toHaveLength(4);
    expect(env.max).toHaveLength(4);
    expect(env.rms).toHaveLength(4);
    // pixel 0 covers samples 0..1
    expect(env.max[0]).toBe(1);
    expect(env.min[0]).toBe(-1);
    expect(env.rms[0]).toBeCloseTo(1, 6);
    // pixel 2 covers samples 4..5
    expect(env.max[2]).toBeCloseTo(0.25, 6);
    expect(env.min[2]).toBeCloseTo(-0.25, 6);
    expect(env.rms[2]).toBeCloseTo(0.25, 6);
  });

  it("aggregates across channels", () => {
    const a = new Float32Array([1, 1, 1, 1]);
    const b = new Float32Array([-1, -1, -1, -1]);
    const env = computeEnvelopeRange([a, b], 0, 4, 2);
    expect(env.max[0]).toBe(1);
    expect(env.min[0]).toBe(-1);
    expect(env.rms[0]).toBeCloseTo(1, 6);
  });

  it("clamps windows to the buffer and handles degenerate ranges", () => {
    const ch = new Float32Array([1, 2, 3]);
    const env = computeEnvelopeRange([ch], -10, 100, 3);
    expect(env.max[0]).toBe(1);
    expect(env.max[2]).toBe(3);
    const empty = computeEnvelopeRange([ch], 5, 6, 4);
    expect(Array.from(empty.max)).toEqual([0, 0, 0, 0]);
    const none = computeEnvelopeRange([], 0, 10, 4);
    expect(none.max).toHaveLength(4);
    expect(none.min.every((v) => v === 0)).toBe(true);
  });
});

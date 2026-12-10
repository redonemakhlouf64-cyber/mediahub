import { describe, it, expect } from "vitest";
import { resampleLinear, resampleChannels } from "../resample";

describe("resampleLinear", () => {
  it("returns a copy when rates match", () => {
    const input = new Float32Array([1, 2, 3]);
    const out = resampleLinear(input, 44100, 44100);
    expect(out).not.toBe(input);
    expect(Array.from(out)).toEqual([1, 2, 3]);
  });

  it("produces the expected output length when downsampling", () => {
    const input = new Float32Array(44100).fill(0.5);
    const out = resampleLinear(input, 44100, 22050);
    expect(out.length).toBe(22050);
  });

  it("produces the expected output length when upsampling", () => {
    const input = new Float32Array(1000);
    const out = resampleLinear(input, 8000, 48000);
    expect(out.length).toBe(6000);
  });

  it("preserves a DC signal exactly", () => {
    const input = new Float32Array(5000).fill(0.7);
    const out = resampleLinear(input, 44100, 32000);
    for (let i = 0; i < out.length; i++) expect(out[i]).toBeCloseTo(0.7, 6);
  });

  it("interpolates linearly between samples", () => {
    const input = new Float32Array([0, 1, 2, 3]);
    // Upsample ×2: positions 0, 0.5, 1, 1.5 …
    const out = resampleLinear(input, 1, 2);
    expect(out.length).toBe(8);
    expect(out[0]).toBeCloseTo(0, 6);
    expect(out[1]).toBeCloseTo(0.5, 6);
    expect(out[2]).toBeCloseTo(1, 6);
    expect(out[3]).toBeCloseTo(1.5, 6);
    expect(out[7]).toBeCloseTo(3, 6); // clamps to last sample
  });

  it("rejects invalid rates and handles empty input", () => {
    expect(() => resampleLinear(new Float32Array(4), 0, 44100)).toThrow();
    expect(() => resampleLinear(new Float32Array(4), 44100, -1)).toThrow();
    expect(resampleLinear(new Float32Array(0), 44100, 8000).length).toBe(0);
  });

  it("resamples every channel of a multichannel buffer", () => {
    const a = new Float32Array(100).fill(1);
    const b = new Float32Array(100).fill(-1);
    const [x, y] = resampleChannels([a, b], 100, 50);
    expect(x.length).toBe(50);
    expect(y.length).toBe(50);
    expect(y[10]).toBeCloseTo(-1, 6);
    const same = resampleChannels([a], 44100, 44100);
    expect(same[0].length).toBe(100);
  });
});

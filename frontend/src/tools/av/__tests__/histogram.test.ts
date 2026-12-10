import { describe, it, expect } from "vitest";
import { computeRgbHistogram, histogramIntersection, histogramDifference } from "../histogram";

/** Build an RGBA buffer of solid colour pixels. */
function solidFrame(color: [number, number, number], pixels: number): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(pixels * 4);
  for (let i = 0; i < pixels; i++) {
    rgba[i * 4] = color[0];
    rgba[i * 4 + 1] = color[1];
    rgba[i * 4 + 2] = color[2];
    rgba[i * 4 + 3] = 255;
  }
  return rgba;
}

describe("computeRgbHistogram", () => {
  it("produces bins × 3 values summing to 1", () => {
    const h = computeRgbHistogram(solidFrame([255, 0, 0], 10));
    expect(h).toHaveLength(96);
    let sum = 0;
    for (const v of h) sum += v;
    expect(sum).toBeCloseTo(1, 6);
    // Pure red lands in the top bin of channel 0 only.
    expect(h[31]).toBeCloseTo(1 / 3, 6);
    expect(h[0]).toBe(0); // R=0 bin empty
    expect(h[32 + 0]).toBeCloseTo(1 / 3, 6); // G=0 → channel 1 bin 0
    expect(h[64 + 31]).toBe(0); // B=255 top bin empty
  });

  it("maps values to bins deterministically", () => {
    const h = computeRgbHistogram(solidFrame([0, 128, 255], 1), { bins: 32 });
    expect(h[0]).toBeCloseTo(1 / 3, 6); // R=0 → bin 0
    expect(h[32 + 16]).toBeCloseTo(1 / 3, 6); // G=128 → bin 16
    expect(h[64 + 31]).toBeCloseTo(1 / 3, 6); // B=255 → bin 31
  });

  it("supports sampling every Nth pixel", () => {
    const frame = solidFrame([10, 20, 30], 100);
    const full = computeRgbHistogram(frame, { bins: 32, step: 1 });
    const sampled = computeRgbHistogram(frame, { bins: 32, step: 7 });
    expect(Array.from(sampled)).toEqual(Array.from(full));
  });

  it("returns zeros for empty input", () => {
    const h = computeRgbHistogram(new Uint8ClampedArray(0));
    expect(h.every((v) => v === 0)).toBe(true);
  });
});

describe("histogram similarity", () => {
  it("identical distributions intersect at 1", () => {
    const a = computeRgbHistogram(solidFrame([100, 150, 200], 64));
    const b = computeRgbHistogram(solidFrame([100, 150, 200], 64));
    expect(histogramIntersection(a, b)).toBeCloseTo(1, 6);
    expect(histogramDifference(a, b)).toBeCloseTo(0, 6);
  });

  it("disjoint distributions intersect at 0", () => {
    // Different bin in every channel: red (255,0,0) vs cyan (0,255,255).
    const red = computeRgbHistogram(solidFrame([255, 0, 0], 64));
    const cyan = computeRgbHistogram(solidFrame([0, 255, 255], 64));
    expect(histogramIntersection(red, cyan)).toBe(0);
    expect(histogramDifference(red, cyan)).toBe(1);
  });

  it("partially overlapping distributions score between the extremes", () => {
    const gray = solidFrame([120, 120, 120], 64);
    const mixed = new Uint8ClampedArray(64 * 4);
    mixed.set(solidFrame([120, 120, 120], 48), 0);
    mixed.set(solidFrame([255, 0, 0], 16), 48 * 4);
    const d = histogramDifference(computeRgbHistogram(gray), computeRgbHistogram(mixed));
    expect(d).toBeCloseTo(0.25, 6);
  });

  it("rejects mismatched lengths", () => {
    expect(() => histogramIntersection(new Float32Array(3), new Float32Array(4))).toThrow();
  });
});

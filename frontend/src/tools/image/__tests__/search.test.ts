import { describe, it, expect } from "vitest";
import {
  findQualityForSize,
  fitWithin,
  fitLongestSide,
  savedPercent,
} from "../compressor/search";

/** Synthetic encoder: bytes grow quadratically with quality, floored. */
function fakeEncode(q: number) {
  const size = Math.round(400_000 * q * q) + 5_000;
  return Promise.resolve({ size, payload: `blob@q=${q.toFixed(4)}` });
}

describe("findQualityForSize", () => {
  it("finds a quality whose measured size is under the target", async () => {
    const target = 100_000;
    const res = await findQualityForSize(fakeEncode, target, { iterations: 8 });
    expect(res.reached).toBe(true);
    expect(res.size).toBeLessThanOrEqual(target);
    expect(res.payload).toContain(`q=${res.quality.toFixed(4)}`);
    // monotone encoder: one step higher would exceed the target
    const above = await fakeEncode(Math.min(1, res.quality + 0.02));
    expect(above.size).toBeGreaterThan(target);
    expect(res.iterations).toBeLessThanOrEqual(9);
  });

  it("returns max quality untouched when even max quality is small enough", async () => {
    const res = await findQualityForSize(fakeEncode, 10_000_000, { max: 0.95 });
    expect(res.reached).toBe(true);
    expect(res.quality).toBe(0.95);
    expect(res.iterations).toBe(1); // no wasted encodes
  });

  it("reports honestly when the target is unreachable", async () => {
    const res = await findQualityForSize(fakeEncode, 100); // below the 5 000-byte floor
    expect(res.reached).toBe(false);
    expect(res.quality).toBe(0.05);
    expect(res.size).toBe(await fakeEncode(0.05).then((p) => p.size));
  });

  it("never exceeds the target while searching a reachable size", async () => {
    for (const target of [60_000, 120_000, 250_000, 390_000]) {
      const res = await findQualityForSize(fakeEncode, target, { iterations: 10 });
      expect(res.reached).toBe(true);
      expect(res.size).toBeLessThanOrEqual(target);
    }
  });

  it("rejects invalid inputs", async () => {
    await expect(findQualityForSize(fakeEncode, 0)).rejects.toThrow(/greater than zero/);
    await expect(findQualityForSize(fakeEncode, 1000, { min: 0.9, max: 0.2 })).rejects.toThrow(
      /bounds/,
    );
  });
});

describe("resize math", () => {
  it("fits inside bounds without enlarging", () => {
    expect(fitWithin(4000, 3000, 1920, 1080)).toEqual({ width: 1440, height: 1080 });
    expect(fitWithin(800, 600, 1920, 1080)).toEqual({ width: 800, height: 600 });
    expect(fitLongestSide(3000, 1000, 1500)).toEqual({ width: 1500, height: 500 });
  });

  it("keeps at least 1px and rejects nonsense input", () => {
    expect(fitWithin(1, 10_000, 100, 100)).toEqual({ width: 1, height: 100 });
    expect(() => fitWithin(0, 10, 100, 100)).toThrow(/positive/);
  });

  it("reports saved percentage", () => {
    expect(savedPercent(1000, 400)).toBe(60);
    expect(savedPercent(1000, 2000)).toBe(-100);
    expect(savedPercent(0, 10)).toBe(0);
  });
});

import { describe, it, expect } from "vitest";
import {
  clamp,
  clamp255,
  lerp,
  smoothstep,
  mulberry32,
  rgbToHex,
  hexToRgb,
} from "../common/math";

describe("math helpers", () => {
  it("clamps values into range", () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-1, 0, 10)).toBe(0);
    expect(clamp(99, 0, 10)).toBe(10);
  });

  it("clamps and rounds bytes", () => {
    expect(clamp255(255.6)).toBe(255);
    expect(clamp255(-3)).toBe(0);
    expect(clamp255(12.4)).toBe(12);
  });

  it("lerps and smoothsteps", () => {
    expect(lerp(0, 100, 0.25)).toBe(25);
    expect(smoothstep(0, 1, -1)).toBe(0);
    expect(smoothstep(0, 1, 2)).toBe(1);
    expect(smoothstep(0, 1, 0.5)).toBeCloseTo(0.5, 5);
  });

  it("mulberry32 is deterministic for a seed and differs across seeds", () => {
    const a1 = mulberry32(1234);
    const a2 = mulberry32(1234);
    const b = mulberry32(99);
    const s1 = [a1(), a1(), a1()];
    const s2 = [a2(), a2(), a2()];
    expect(s1).toEqual(s2);
    expect(b()).not.toBe(s1[0]);
    for (const v of s1) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it("converts rgb to hex and back", () => {
    expect(rgbToHex(255, 0, 128)).toBe("#ff0080");
    expect(rgbToHex(0, 0, 0)).toBe("#000000");
    expect(hexToRgb("#ff0080")).toEqual({ r: 255, g: 0, b: 128 });
    expect(hexToRgb("f00")).toEqual({ r: 255, g: 0, b: 0 });
    expect(hexToRgb("not-a-color")).toBeNull();
  });
});

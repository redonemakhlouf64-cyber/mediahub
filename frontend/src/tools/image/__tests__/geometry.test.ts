import { describe, it, expect } from "vitest";
import {
  RATIO_PRESETS,
  parseRatio,
  targetDims,
  fitBox,
  coverBox,
  coverRect,
  focusCropRect,
  planCompose,
} from "../aspect/geometry";

describe("ratio presets and parsing", () => {
  it("ships the required preset ratios", () => {
    const ids = RATIO_PRESETS.map((p) => p.id);
    for (const want of ["1:1", "4:5", "16:9", "9:16", "3:4", "21:9"]) {
      expect(ids).toContain(want);
    }
    for (const p of RATIO_PRESETS) expect(p.w / p.h).toBeGreaterThan(0);
  });

  it("parses colon, slash and decimal forms", () => {
    expect(parseRatio("16:9")).toEqual({ w: 16, h: 9 });
    expect(parseRatio(" 4 / 5 ")).toEqual({ w: 4, h: 5 });
    expect(parseRatio("1.78")).toEqual({ w: 1.78, h: 1 });
  });

  it("rejects empty, zero and garbage input", () => {
    expect(parseRatio("")).toBeNull();
    expect(parseRatio("   ")).toBeNull();
    expect(parseRatio("0:5")).toBeNull();
    expect(parseRatio("5:0")).toBeNull();
    expect(parseRatio("sixteen:9")).toBeNull();
    expect(parseRatio("-16:9")).toBeNull();
    expect(parseRatio("abc")).toBeNull();
  });
});

describe("targetDims", () => {
  it("derives height from the ratio", () => {
    expect(targetDims(16, 9, 1920)).toEqual({ width: 1920, height: 1080 });
    expect(targetDims(1, 1, 1080)).toEqual({ width: 1080, height: 1080 });
    expect(targetDims(9, 16, 1080)).toEqual({ width: 1080, height: 1920 });
    expect(targetDims(21, 9, 1080)).toEqual({ width: 1080, height: 463 });
  });

  it("rejects non-positive input", () => {
    expect(() => targetDims(0, 1, 100)).toThrow(/positive/);
    expect(() => targetDims(16, 9, 0)).toThrow(/positive/);
  });
});

describe("fit / cover / crop rectangles", () => {
  it("fitBox letterboxes a landscape source", () => {
    expect(fitBox(1000, 500, 500, 500)).toEqual({ x: 0, y: 125, width: 500, height: 250 });
    expect(fitBox(500, 1000, 500, 500)).toEqual({ x: 125, y: 0, width: 250, height: 500 });
    // exact aspect → fills the box width, centred vertically
    expect(fitBox(1600, 900, 500, 500)).toEqual({ x: 0, y: 109.375, width: 500, height: 281.25 });
  });

  it("coverBox scales to cover and may overflow", () => {
    const r = coverBox(1000, 500, 500, 500);
    expect(r.width).toBe(1000);
    expect(r.height).toBe(500);
    expect(r.x).toBe(-250);
    expect(r.y).toBe(0);
  });

  it("coverRect crops the source to the box ratio with focus control", () => {
    // 1000×500 into a square box → keeps a 500×500 slice
    expect(coverRect(1000, 500, 500, 500, 0, 0.5)).toEqual({
      x: 0,
      y: 0,
      width: 500,
      height: 500,
    });
    expect(coverRect(1000, 500, 500, 500, 1, 0.5).x).toBe(500);
    expect(coverRect(1000, 500, 500, 500, 0.5, 0.5).x).toBe(250);
    // focus is clamped into range
    expect(coverRect(1000, 500, 500, 500, 9, 9)).toEqual({
      x: 500,
      y: 0,
      width: 500,
      height: 500,
    });
    // portrait source crops vertically instead
    const p = coverRect(500, 1000, 500, 500, 0.5, 1);
    expect(p).toEqual({ x: 0, y: 500, width: 500, height: 500 });
  });

  it("focusCropRect returns the largest in-ratio slice of the source", () => {
    const square = focusCropRect(1000, 500, 1, 1, 0.5, 0.5);
    expect(square).toEqual({ x: 250, y: 0, width: 500, height: 500 });

    const portrait = focusCropRect(500, 1000, 1, 1, 0.5, 1);
    expect(portrait).toEqual({ x: 0, y: 500, width: 500, height: 500 });

    const wide = focusCropRect(1000, 500, 16, 9, 0, 0.5);
    expect(wide.x).toBe(0);
    expect(wide.width / wide.height).toBeCloseTo(16 / 9, 5);
    expect(wide.width).toBeCloseTo(888.888, 2);
  });

  it("planCompose maps each mode to draw + source rectangles", () => {
    const fit = planCompose(1000, 500, "fit", 1000, 1, 1);
    expect(fit.out).toEqual({ width: 1000, height: 1000 });
    expect(fit.source).toEqual({ x: 0, y: 0, width: 1000, height: 500 });
    expect(fit.draw).toEqual({ x: 0, y: 250, width: 1000, height: 500 });

    const pad = planCompose(1000, 500, "pad", 1000, 1, 1);
    expect(pad).toEqual(fit); // pad = fit + background

    const fill = planCompose(1000, 500, "fill", 1000, 1, 1, 1, 0.5);
    expect(fill.draw).toEqual({ x: 0, y: 0, width: 1000, height: 1000 });
    expect(fill.source.width).toBe(500);
    expect(fill.source.x).toBe(500);

    const crop = planCompose(1000, 500, "crop", 1000, 1, 1, 0.5, 0.5);
    expect(crop.source).toEqual({ x: 250, y: 0, width: 500, height: 500 });
    expect(crop.source.width / crop.source.height).toBeCloseTo(1, 6);
  });

  it("rejects invalid dimensions", () => {
    expect(() => fitBox(0, 10, 10, 10)).toThrow(/positive/);
    expect(() => coverRect(10, 10, 0, 10)).toThrow(/positive/);
    expect(() => focusCropRect(10, 10, 0, 1)).toThrow(/positive/);
  });
});

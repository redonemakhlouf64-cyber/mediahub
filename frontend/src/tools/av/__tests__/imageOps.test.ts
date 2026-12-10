import { describe, it, expect } from "vitest";
import { computeTargetSize, swapExtension, clampQuality } from "../imageOps";

describe("computeTargetSize", () => {
  it("scales by percentage preserving aspect", () => {
    expect(computeTargetSize(1920, 1080, "scale", 50)).toEqual({ width: 960, height: 540 });
    expect(computeTargetSize(1000, 1000, "scale", 200, { allowUpscale: true })).toEqual({
      width: 2000,
      height: 2000,
    });
  });

  it("never upscales unless allowed", () => {
    expect(computeTargetSize(100, 50, "scale", 400)).toEqual({ width: 100, height: 50 });
    expect(computeTargetSize(100, 50, "scale", 400, { allowUpscale: true })).toEqual({
      width: 400,
      height: 200,
    });
  });

  it("resizes by explicit width", () => {
    expect(computeTargetSize(1920, 1080, "width", 640)).toEqual({ width: 640, height: 360 });
    expect(computeTargetSize(1000, 1000, "width", 500)).toEqual({ width: 500, height: 500 });
  });

  it("resizes by explicit height", () => {
    expect(computeTargetSize(1920, 1080, "height", 720)).toEqual({ width: 1280, height: 720 });
  });

  it("fits inside a bounding box", () => {
    expect(computeTargetSize(4000, 3000, "fit", 0, { maxWidth: 1000, maxHeight: 1000 })).toEqual({
      width: 1000,
      height: 750,
    });
    expect(computeTargetSize(3000, 4000, "fit", 0, { maxWidth: 1000, maxHeight: 1000 })).toEqual({
      width: 750,
      height: 1000,
    });
    // Fit without limits is the source size.
    expect(computeTargetSize(640, 480, "fit", 0)).toEqual({ width: 640, height: 480 });
  });

  it("rounds and never drops below 1 px", () => {
    const size = computeTargetSize(1000, 3, "width", 1);
    expect(size.width).toBe(1);
    expect(size.height).toBeGreaterThanOrEqual(1);
  });

  it("rejects invalid input", () => {
    expect(() => computeTargetSize(0, 100, "scale", 50)).toThrow();
    expect(() => computeTargetSize(100, 100, "scale", -1)).toThrow();
    expect(() => computeTargetSize(100, 100, "width", 0)).toThrow();
    expect(() => computeTargetSize(100, 100, "height", 0)).toThrow();
  });
});

describe("swapExtension", () => {
  it("replaces an existing extension", () => {
    expect(swapExtension("photo.JPEG", "png")).toBe("photo.png");
    expect(swapExtension("a.b.c.webp", "jpg")).toBe("a.b.c.jpg");
  });
  it("appends when there is none", () => {
    expect(swapExtension("README", "png")).toBe("README.png");
    expect(swapExtension(".hidden", "png")).toBe(".hidden.png");
  });
});

describe("clampQuality", () => {
  it("clamps to 1..100", () => {
    expect(clampQuality(80)).toBe(80);
    expect(clampQuality(0)).toBe(1);
    expect(clampQuality(150)).toBe(100);
    expect(clampQuality(Number.NaN)).toBe(80);
    expect(clampQuality(76.6)).toBe(77);
  });
});

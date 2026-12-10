import { describe, it, expect } from "vitest";
import { samplePixels, medianCut, kMeans, quantize, hexList } from "../palette/quantize";

function fill(n: number, r: number, g: number, b: number): number[][] {
  return Array.from({ length: n }, () => [r, g, b]);
}

describe("samplePixels", () => {
  const data = new Uint8ClampedArray([
    255, 0, 0, 255, // opaque red
    0, 255, 0, 0, // transparent → skipped
    0, 0, 255, 255, // opaque blue
    9, 9, 9, 255, // opaque grey
  ]);

  it("samples every pixel and skips transparent ones", () => {
    expect(samplePixels(data, 1)).toEqual([
      [255, 0, 0],
      [0, 0, 255],
      [9, 9, 9],
    ]);
  });

  it("honours the step and floors invalid steps to 1", () => {
    expect(samplePixels(data, 2)).toEqual([
      [255, 0, 0],
      [0, 0, 255],
    ]);
    expect(samplePixels(data, 0)).toEqual(samplePixels(data, 1));
  });
});

describe("medianCut", () => {
  const pixels = [
    ...fill(8, 255, 0, 0), // red ×8
    ...fill(4, 0, 255, 0), // green ×4
    ...fill(4, 0, 0, 255), // blue ×4
  ];

  it("isolates distinct colour clusters with correct populations", () => {
    const sw = medianCut(pixels, 3);
    expect(sw).toHaveLength(3);
    const byHex = new Map(sw.map((s) => [s.hex, s.count]));
    expect(byHex.get("#ff0000")).toBe(8);
    expect(byHex.get("#00ff00")).toBe(4);
    expect(byHex.get("#0000ff")).toBe(4);
  });

  it("respects the colour budget", () => {
    expect(medianCut(pixels, 2)).toHaveLength(2);
    expect(medianCut(pixels, 1)).toHaveLength(1);
    expect(medianCut(pixels, 64)).toHaveLength(3); // can't split uniform buckets
  });

  it("handles degenerate inputs", () => {
    expect(medianCut([], 8)).toEqual([]);
    const uniform = medianCut(fill(5, 128, 128, 128), 8);
    expect(uniform).toHaveLength(1);
    expect(uniform[0].hex).toBe("#808080");
    expect(uniform[0].count).toBe(5);
  });
});

describe("kMeans", () => {
  const tight = [...fill(20, 10, 10, 10), ...fill(10, 240, 240, 240)];

  it("finds two well-separated cluster centres", () => {
    const sw = kMeans(tight, 2, 12, 7);
    expect(sw).toHaveLength(2);
    const sorted = [...sw].sort((a, b) => a.count - b.count); // 10 then 20
    expect(sorted[0].count).toBe(10);
    expect([sorted[0].r, sorted[0].g, sorted[0].b]).toEqual([240, 240, 240]);
    expect(sorted[1].count).toBe(20);
    expect([sorted[1].r, sorted[1].g, sorted[1].b]).toEqual([10, 10, 10]);
  });

  it("is deterministic for a seed and accounts for every pixel", () => {
    const a = kMeans(tight, 2, 12, 99);
    const b = kMeans(tight, 2, 12, 99);
    expect(a).toEqual(b);
    expect(a.reduce((s, x) => s + x.count, 0)).toBe(tight.length);
  });

  it("returns one swatch for k=1 and never more swatches than pixels", () => {
    const one = kMeans(tight, 1, 5, 3);
    expect(one).toHaveLength(1);
    expect(one[0].count).toBe(tight.length);
    // mean of 20×10 and 10×240 → (200 + 2400)/30 = 86.67 → 87
    expect(one[0].r).toBe(87);
    expect(kMeans([], 4, 5, 1)).toEqual([]);
    const many = kMeans([1, 2].map((v) => [v, v, v]), 50, 3, 1);
    expect(many.length).toBeLessThanOrEqual(2);
  });
});

describe("quantize + hexList", () => {
  const pixels = [...fill(6, 255, 0, 0), ...fill(3, 0, 255, 0), ...fill(1, 0, 0, 255)];

  it("sorts by population and carries hex codes", () => {
    const sw = quantize(pixels, 3, "median-cut");
    // Skewed populations: median cut isolates the dominant red bucket and
    // splits the mixed remainder — totals must still account for every pixel.
    expect(sw).toHaveLength(3);
    expect(sw.map((s) => s.count)).toEqual([5, 3, 2]);
    expect(sw.reduce((s, x) => s + x.count, 0)).toBe(pixels.length);
    expect(sw[0].hex).toBe("#ff0000");
    expect(sw.every((s) => /^#[0-9a-f]{6}$/.test(s.hex))).toBe(true);
    expect(hexList(sw)).toBe("#ff0000 #555555 #00ff00");
  });

  it("produces valid hex output for k-means too", () => {
    const sw = quantize(pixels, 2, "k-means", 5);
    expect(sw.length).toBeGreaterThan(0);
    expect(sw.length).toBeLessThanOrEqual(2);
    expect(sw.reduce((s, x) => s + x.count, 0)).toBe(pixels.length);
    expect(hexList(sw).split(" ").every((h) => /^#[0-9a-f]{6}$/.test(h))).toBe(true);
  });
});

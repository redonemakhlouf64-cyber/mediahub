import { describe, it, expect } from "vitest";
import {
  toGray,
  resizeGray,
  aHashBits,
  dHashBits,
  dct8x8,
  dct2d,
  pHashBits,
  hammingDistance,
  similarity,
  binaryString,
  computeHashes,
  hashOf,
  groupBySimilarity,
} from "../duplicates/hash";

/* ---------------------------------------------------------- synthetic images */

function rgba(w: number, h: number, f: (x: number, y: number) => number): Uint8ClampedArray {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const v = f(x, y);
      const i = (y * w + x) * 4;
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
      d[i + 3] = 255;
    }
  }
  return d;
}

function invert(d: Uint8ClampedArray): Uint8ClampedArray {
  const out = new Uint8ClampedArray(d.length);
  for (let i = 0; i < d.length; i += 4) {
    out[i] = 255 - d[i];
    out[i + 1] = 255 - d[i + 1];
    out[i + 2] = 255 - d[i + 2];
    out[i + 3] = d[i + 3];
  }
  return out;
}

/** Four quadrants (XOR pattern) — proportional at any resolution. */
function quadrant(w: number, h: number): Uint8ClampedArray {
  return rgba(w, h, (x, y) => (x < w / 2 !== y < h / 2 ? 255 : 0));
}

/** Strictly increasing ramp: 4x + y (fits 0..255 for w ≤ 64). */
function ramp(w: number, h: number): Uint8ClampedArray {
  return rgba(w, h, (x, y) => Math.min(255, 4 * x + y));
}

describe("toGray + resizeGray", () => {
  it("converts RGBA to Rec.709 luma", () => {
    const g = toGray(2, 1, new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255]));
    expect(g.length).toBe(2);
    expect(g[0]).toBeCloseTo(255, 5);
    expect(g[1]).toBe(0);
    expect(() => toGray(2, 2, new Uint8ClampedArray(4))).toThrow(/width × height/);
  });

  it("box-resamples a flat plane to a flat plane at any size", () => {
    const src = new Float64Array(16 * 16).fill(77);
    const up = resizeGray(src, 16, 16, 32, 32);
    const down = resizeGray(src, 16, 16, 8, 8);
    expect(up.every((v) => v === 77)).toBe(true);
    expect(down.every((v) => v === 77)).toBe(true);
    expect(() => resizeGray(src, 16, 16, 0, 8)).toThrow(/positive/);
    expect(() => resizeGray(new Float64Array(5), 2, 2, 4, 4)).toThrow(/mismatch/);
  });

  it("preserves a linear ramp's mean when downsampling", () => {
    const src = new Float64Array(8 * 8);
    for (let y = 0; y < 8; y += 1) for (let x = 0; x < 8; x += 1) src[y * 8 + x] = 8 * y + x;
    const mean = (p: Float64Array): number => p.reduce((s, v) => s + v, 0) / p.length;
    expect(mean(resizeGray(src, 8, 8, 4, 4))).toBeCloseTo(mean(src), 5);
  });
});

describe("DCT-II (manual)", () => {
  it("dct8x8 puts a constant block entirely in the DC term", () => {
    const block = new Float64Array(64).fill(100);
    const out = dct8x8(block);
    expect(out[0]).toBeCloseTo(800, 6); // 0.25 · (1/√2)² · 6400
    for (let i = 1; i < 64; i += 1) expect(Math.abs(out[i])).toBeLessThan(1e-6);
    expect(() => dct8x8(new Float64Array(10))).toThrow(/64 values/);
  });

  it("dct2d puts a constant plane entirely in the DC term", () => {
    const plane = new Float64Array(32 * 32).fill(42);
    const out = dct2d(plane, 32);
    expect(out[0]).toBeCloseTo(42 * 32, 4); // DC scales with n for a constant
    for (let i = 1; i < out.length; i += 1) expect(Math.abs(out[i])).toBeLessThan(1e-6);
    expect(() => dct2d(new Float64Array(9), 3)).toThrow(/power of two/);
    expect(() => dct2d(new Float64Array(10), 4)).toThrow(/mismatch/);
  });
});

describe("hash properties on synthetic patterns", () => {
  it("identical images hash to distance 0 for all three algorithms", () => {
    const a = computeHashes(64, 64, quadrant(64, 64));
    const b = computeHashes(64, 64, quadrant(64, 64));
    expect(hammingDistance(a.aHash, b.aHash)).toBe(0);
    expect(hammingDistance(a.dHash, b.dHash)).toBe(0);
    expect(hammingDistance(a.pHash, b.pHash)).toBe(0);
    expect(similarity(a.aHash, b.aHash)).toBe(1);
  });

  it("inverted images have high distance", () => {
    const base = computeHashes(64, 64, ramp(64, 64));
    const inv = computeHashes(64, 64, invert(ramp(64, 64)));

    // aHash: every cell flips around the (non-integer) mean → all 64 bits
    expect(hammingDistance(base.aHash, inv.aHash)).toBe(64);
    // dHash: strictly increasing ramp → all comparisons flip
    expect(hammingDistance(base.dHash, inv.dHash)).toBe(64);
    // pHash: AC coefficients negate around the median → most bits flip
    expect(hammingDistance(base.pHash, inv.pHash)).toBeGreaterThanOrEqual(48);
  });

  it("hashes are resolution independent (same pattern, different size)", () => {
    const small = computeHashes(16, 16, quadrant(16, 16));
    const large = computeHashes(64, 64, quadrant(64, 64));
    expect(hammingDistance(small.aHash, large.aHash)).toBe(0);
    expect(hammingDistance(small.dHash, large.dHash)).toBe(0);
    expect(hammingDistance(small.pHash, large.pHash)).toBe(0);
  });

  it("different patterns are far apart", () => {
    const q = computeHashes(64, 64, quadrant(64, 64));
    const r = computeHashes(64, 64, ramp(64, 64));
    expect(hammingDistance(q.aHash, r.aHash)).toBeGreaterThan(8);
    // dHash only sees horizontal gradients: a quadrant pattern vs an
    // increasing ramp differs in exactly the 4 straddling-column bits ×
    // 4 flipped rows.
    expect(hammingDistance(q.dHash, r.dHash)).toBeGreaterThanOrEqual(8);
    expect(hammingDistance(q.aHash, r.aHash) + hammingDistance(q.dHash, r.dHash)).toBeGreaterThan(16);
  });

  it("exposes raw bit helpers", () => {
    const bits = new Uint8Array([0b10000000]);
    expect(binaryString(bits)).toBe("00000001");
    expect(hammingDistance(bits, bits)).toBe(0);
    expect(hammingDistance(bits, new Uint8Array([0]))).toBe(1);
    expect(similarity(bits, new Uint8Array([0]))).toBeCloseTo(1 - 1 / 8, 6);
    expect(() => hammingDistance(bits, new Uint8Array([0, 0]))).toThrow(/same length/);

    const gray = toGray(4, 4, quadrant(4, 4));
    const plane8 = resizeGray(gray, 4, 4, 8, 8);
    expect(aHashBits(plane8, 8).length).toBe(8);
    expect(dHashBits(resizeGray(gray, 4, 4, 9, 8)).length).toBe(8);
    expect(() => aHashBits(new Float64Array(10), 8)).toThrow(/size × size/);
    expect(() => dHashBits(new Float64Array(10))).toThrow(/9 × 8/);
    expect(() => pHashBits(new Float64Array(10))).toThrow(/32 × 32/);
  });

  it("hashOf picks the requested algorithm", () => {
    const h = computeHashes(32, 32, ramp(32, 32));
    expect(hashOf(h, "aHash")).toBe(h.aHash);
    expect(hashOf(h, "dHash")).toBe(h.dHash);
    expect(hashOf(h, "pHash")).toBe(h.pHash);
  });
});

describe("grouping", () => {
  const bits = (v: number) => new Uint8Array([v]);

  it("clusters entries within the threshold and lists the rest as unique", () => {
    const res = groupBySimilarity(
      [
        { id: "a", bits: bits(0b00000000) },
        { id: "b", bits: bits(0b00000001) }, // d(a,b)=1
        { id: "d", bits: bits(0b00000011) }, // d(a,d)=2, d(b,d)=1
        { id: "c", bits: bits(0b11111111) }, // far from everything
      ],
      2,
    );
    expect(res.groups).toEqual([["a", "b", "d"]]);
    expect(res.unique).toEqual(["c"]);
  });

  it("groups are transitive (union-find, not greedy pairs)", () => {
    const res = groupBySimilarity(
      [
        { id: "x", bits: bits(0b00000000) },
        { id: "y", bits: bits(0b00001111) }, // d(x,y)=4
        { id: "z", bits: bits(0b11111111) }, // d(y,z)=4 but d(x,z)=8
      ],
      4,
    );
    expect(res.groups).toEqual([["x", "y", "z"]]);
    expect(res.unique).toEqual([]);
  });

  it("returns no groups when everything is distinct", () => {
    const res = groupBySimilarity(
      [
        { id: "p", bits: bits(0b00000000) },
        { id: "q", bits: bits(0b11111111) },
      ],
      3,
    );
    expect(res.groups).toEqual([]);
    expect(res.unique.sort()).toEqual(["p", "q"]);
  });

  it("orders groups by size", () => {
    const res = groupBySimilarity(
      [
        { id: "a1", bits: bits(0) },
        { id: "a2", bits: bits(1) },
        { id: "b1", bits: bits(0b11110000) },
        { id: "b2", bits: bits(0b11110001) },
        { id: "b3", bits: bits(0b11110011) },
      ],
      2,
    );
    expect(res.groups.map((g) => g.length)).toEqual([3, 2]);
  });
});

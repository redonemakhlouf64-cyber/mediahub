import { describe, it, expect } from "vitest";
import {
  DEFAULT_ADJUSTMENTS,
  isNeutral,
  luma,
  adjustBrightness,
  adjustContrast,
  adjustSaturation,
  rotateHue,
  applyTemperature,
  applyTone,
  applyGrayscale,
  applySepia,
  applyInvert,
  boxBlur,
  convolve3x3,
  sharpenKernel,
  applyVignette,
  applyGrain,
  applyAdjustments,
  type Adjustments,
} from "../filters/adjustments";

/** Build a synthetic RGBA buffer of a flat colour. */
function flat(w: number, h: number, r: number, g: number, b: number, a = 255): Uint8ClampedArray {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < d.length; i += 4) {
    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = b;
    d[i + 3] = a;
  }
  return d;
}

/** Horizontal gradient: value ramps across columns (ties avoided via *1.5 step). */
function gradient(w: number, h: number): Uint8ClampedArray {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const v = Math.round((x / (w - 1)) * 255);
      const i = (y * w + x) * 4;
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
      d[i + 3] = 255;
    }
  }
  return d;
}

function px(d: Uint8ClampedArray, w: number, x: number, y: number): [number, number, number, number] {
  const i = (y * w + x) * 4;
  return [d[i], d[i + 1], d[i + 2], d[i + 3]];
}

describe("colour primitives", () => {
  it("computes Rec.709 luma", () => {
    expect(luma(255, 255, 255)).toBeCloseTo(255, 5);
    expect(luma(0, 0, 0)).toBe(0);
    expect(luma(255, 0, 0)).toBeCloseTo(54.2, 1);
  });

  it("brightness is multiplicative and clamped", () => {
    expect(adjustBrightness(100, 0)).toBe(100);
    expect(adjustBrightness(100, 50)).toBe(150);
    expect(adjustBrightness(100, -100)).toBe(0);
    expect(adjustBrightness(200, 100)).toBe(255); // clamped
  });

  it("contrast pivots around mid-grey", () => {
    expect(adjustContrast(128, 100)).toBe(128);
    expect(adjustContrast(128, -50)).toBe(128);
    expect(adjustContrast(200, 100)).toBeGreaterThan(200);
    expect(adjustContrast(60, 100)).toBeLessThan(60);
    expect(adjustContrast(200, -100)).toBeLessThan(200);
  });

  it("saturation -100 is greyscale, +100 exaggerates distance from luma", () => {
    const [r0, g0, b0] = adjustSaturation(200, 100, 50, -100);
    expect(r0).toBe(g0);
    expect(g0).toBe(b0);
    expect(r0).toBe(Math.round(luma(200, 100, 50)));
    const [r1] = adjustSaturation(200, 100, 50, 100);
    expect(r1).toBeGreaterThan(200);
  });

  it("hue rotation: identity at 0/360 and round-trips", () => {
    expect(rotateHue(120, 60, 30, 0)).toEqual([120, 60, 30]);
    const [r360, g360, b360] = rotateHue(120, 60, 30, 360);
    expect(Math.abs(r360 - 120)).toBeLessThanOrEqual(1);
    expect(Math.abs(g360 - 60)).toBeLessThanOrEqual(1);
    expect(Math.abs(b360 - 30)).toBeLessThanOrEqual(1);

    const once = rotateHue(100, 150, 200, 90);
    const back = rotateHue(once[0], once[1], once[2], 270);
    expect(Math.abs(back[0] - 100)).toBeLessThanOrEqual(2);
    expect(Math.abs(back[1] - 150)).toBeLessThanOrEqual(2);
    expect(Math.abs(back[2] - 200)).toBeLessThanOrEqual(2);
  });

  it("hue rotation approximately preserves luma", () => {
    const [r, g, b] = rotateHue(200, 80, 40, 123);
    expect(Math.abs(luma(r, g, b) - luma(200, 80, 40))).toBeLessThan(5);
  });

  it("temperature warms and cools via red/blue channels", () => {
    expect(applyTemperature(100, 100, 100, 0)).toEqual([100, 100, 100]);
    const warm = applyTemperature(100, 100, 100, 50);
    expect(warm[0]).toBeGreaterThan(100);
    expect(warm[2]).toBeLessThan(100);
    expect(warm[1]).toBe(100);
    const cool = applyTemperature(100, 100, 100, -50);
    expect(cool[0]).toBeLessThan(100);
    expect(cool[2]).toBeGreaterThan(100);
  });

  it("tone curve: shadows lift dark pixels, highlights lift bright ones", () => {
    expect(applyTone(50, 50, 50, 0, 0)).toEqual([50, 50, 50]);
    const liftedShadow = applyTone(30, 30, 30, 0, 80);
    expect(liftedShadow[0]).toBeGreaterThan(30);
    const liftedHigh = applyTone(230, 230, 230, 80, 0);
    expect(liftedHigh[0]).toBeGreaterThan(230);
    // highlights barely touch shadows and vice versa
    const darkWithHighlights = applyTone(20, 20, 20, 80, 0);
    expect(darkWithHighlights[0]).toBeLessThan(20 + 20);
    // negative amounts crush instead
    const crushed = applyTone(30, 30, 30, 0, -80);
    expect(crushed[0]).toBeLessThan(30);
  });

  it("greyscale, sepia and invert behave as specified", () => {
    expect(applyGrayscale(0, 0, 0)).toBe(0);
    expect(applyGrayscale(255, 255, 255)).toBe(255);
    const sep = applySepia(255, 0, 0);
    expect(sep[0]).toBe(100);
    expect(sep[1]).toBe(89);
    expect(sep[2]).toBe(69);
    expect(applyInvert(0)).toBe(255);
    expect(applyInvert(255)).toBe(0);
    expect(applyInvert(100)).toBe(155);
  });
});

describe("spatial filters", () => {
  it("box blur leaves flat images untouched and spreads impulses", () => {
    const flatImg = flat(9, 9, 40, 80, 120);
    const blurredFlat = boxBlur(flatImg, 9, 9, 2);
    expect([...blurredFlat]).toEqual([...flatImg]);

    const impulse = flat(9, 9, 0, 0, 0);
    impulse[(4 * 9 + 4) * 4] = 255;
    const out = boxBlur(impulse, 9, 9, 1);
    expect(px(out, 9, 4, 4)[0]).toBeLessThan(255); // centre dimmed
    expect(px(out, 9, 5, 4)[0]).toBeGreaterThan(0); // neighbour lit
    expect(px(out, 9, 0, 0)[0]).toBe(0); // far corner untouched
    expect([...out].every((v) => v >= 0 && v <= 255)).toBe(true);
  });

  it("box blur with radius 0 is a copy and preserves alpha", () => {
    const src = gradient(6, 4);
    const out = boxBlur(src, 6, 4, 0);
    expect([...out]).toEqual([...src]);
    expect(out).not.toBe(src);
    expect(px(out, 6, 3, 1)[3]).toBe(255);
  });

  it("convolve3x3 identity kernel is a no-op, edges clamped", () => {
    const src = gradient(5, 5);
    const out = convolve3x3(src, 5, 5, [0, 0, 0, 0, 1, 0, 0, 0, 0], 1, 0);
    expect([...out]).toEqual([...src]);
  });

  it("convolve3x3 rejects bad kernels and applies offset", () => {
    const src = flat(3, 3, 10, 10, 10);
    expect(() => convolve3x3(src, 3, 3, [1, 2, 3])).toThrow(/9 values/);
    const out = convolve3x3(src, 3, 3, [0, 0, 0, 0, 0, 0, 0, 0, 0], 1, 5);
    expect(px(out, 3, 1, 1)).toEqual([5, 5, 5, 255]);
  });

  it("sharpen kernel: amount 0 is identity, higher amounts boost the centre", () => {
    expect(sharpenKernel(0).kernel).toEqual([0, 0, 0, 0, 1, 0, 0, 0, 0]);
    const k = sharpenKernel(50).kernel;
    expect(k[4]).toBeCloseTo(1 + 4 * 0.5, 6);
    expect(k[1]).toBeCloseTo(-0.5, 6);
    // sharpening a step edge increases the difference across it
    const step = flat(7, 7, 40, 40, 40);
    for (let y = 0; y < 7; y += 1) {
      for (let x = 4; x < 7; x += 1) {
        const i = (y * 7 + x) * 4;
        step[i] = step[i + 1] = step[i + 2] = 200;
      }
    }
    const out = convolve3x3(step, 7, 7, sharpenKernel(100).kernel, 1, 0);
    expect(px(out, 7, 4, 3)[0]).toBeGreaterThan(200); // overshoot on bright side
    expect(px(out, 7, 3, 3)[0]).toBeLessThan(40); // undershoot on dark side
  });

  it("vignette darkens corners but not the centre", () => {
    const src = flat(11, 11, 200, 200, 200);
    const out = applyVignette(src, 11, 11, 80);
    expect(px(out, 11, 5, 5)[0]).toBe(200); // centre untouched
    expect(px(out, 11, 0, 0)[0]).toBeLessThan(200); // corner darkened
    const off = applyVignette(src, 11, 11, 0);
    expect([...off]).toEqual([...src]);
  });

  it("film grain is seeded-deterministic, amount-sensitive and alpha-safe", () => {
    const src = flat(8, 8, 128, 128, 128, 200);
    const a = applyGrain(src, 8, 8, 60, 42);
    const b = applyGrain(src, 8, 8, 60, 42);
    const c = applyGrain(src, 8, 8, 60, 43);
    const none = applyGrain(src, 8, 8, 0, 42);
    expect([...a]).toEqual([...b]); // same seed → same noise
    expect([...a]).not.toEqual([...c]); // different seed → different noise
    expect([...none]).toEqual([...src]);
    expect(px(a, 8, 2, 2)[3]).toBe(200); // alpha preserved
    expect(px(a, 8, 2, 2)[0]).not.toBe(128); // noise actually applied
  });
});

describe("applyAdjustments pipeline", () => {
  it("defaults are neutral and copy the source untouched", () => {
    expect(isNeutral(DEFAULT_ADJUSTMENTS)).toBe(true);
    expect(isNeutral({ ...DEFAULT_ADJUSTMENTS, brightness: 10 })).toBe(false);
    expect(isNeutral({ ...DEFAULT_ADJUSTMENTS, grayscale: true })).toBe(false);

    const src = gradient(7, 5);
    const out = applyAdjustments(src, 7, 5, DEFAULT_ADJUSTMENTS);
    expect([...out]).toEqual([...src]);
    expect(out).not.toBe(src); // never aliases the input
    expect([...src]).toEqual([...gradient(7, 5)]); // src not mutated
  });

  it("rejects mismatched buffer sizes", () => {
    expect(() => applyAdjustments(new Uint8ClampedArray(10), 3, 3, DEFAULT_ADJUSTMENTS)).toThrow(
      /width × height/,
    );
  });

  it("applies brightness and grayscale through the full pipeline", () => {
    const src = flat(4, 4, 100, 100, 100);
    const bright = applyAdjustments(src, 4, 4, { ...DEFAULT_ADJUSTMENTS, brightness: 50 });
    expect(px(bright, 4, 1, 1)[0]).toBe(150);

    const grey = applyAdjustments(src, 4, 4, {
      ...DEFAULT_ADJUSTMENTS,
      grayscale: true,
    });
    expect(px(grey, 4, 1, 1)).toEqual([100, 100, 100, 255]);
  });

  it("invert + saturation -100 combine coherently", () => {
    const src = flat(3, 3, 100, 150, 200);
    const out = applyAdjustments(src, 3, 3, {
      ...DEFAULT_ADJUSTMENTS,
      saturation: -100,
      invert: true,
    });
    const [r, g, b] = px(out, 3, 1, 1);
    expect(r).toBe(g);
    expect(g).toBe(b);
    expect(r).toBe(255 - Math.round(luma(100, 150, 200)));
  });

  it("grain after invert still adds noise on top", () => {
    const src = flat(4, 4, 0, 0, 0);
    const out = applyAdjustments(src, 4, 4, {
      ...DEFAULT_ADJUSTMENTS,
      invert: true,
      grain: 50,
      grainSeed: 7,
    });
    const [r] = px(out, 4, 2, 2);
    // white base (255) ± grain amplitude 24 → clamped into [231, 255]
    expect(r).toBeGreaterThanOrEqual(231);
    expect(r).toBeLessThanOrEqual(255);
    // noise was really applied: not every pixel stayed pure white
    const reds: number[] = [];
    for (let i = 0; i < out.length; i += 4) reds.push(out[i]);
    expect(reds.some((v) => v < 255)).toBe(true);
  });

  it("runs with spatial + colour + finishing combined", () => {
    const src = gradient(16, 16);
    const p: Adjustments = {
      ...DEFAULT_ADJUSTMENTS,
      blur: 1,
      sharpen: 40,
      brightness: 10,
      contrast: 20,
      saturation: 30,
      hue: 15,
      temperature: 20,
      highlights: 10,
      shadows: -10,
      vignette: 30,
      grain: 20,
      grainSeed: 3,
      sepia: 25,
    };
    const out = applyAdjustments(src, 16, 16, p);
    expect(out.length).toBe(src.length);
    expect([...out].every((v) => v >= 0 && v <= 255)).toBe(true);
    expect([...out]).not.toEqual([...src]);
  });
});

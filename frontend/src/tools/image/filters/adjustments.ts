/**
 * Pure pixel adjustments for the Filters tool.
 *
 * All functions operate on plain RGBA byte arrays (`Uint8ClampedArray`) and
 * are deterministic — no canvas, no DOM — so they are unit-tested against
 * synthetic images in `__tests__/adjustments.test.ts`.
 *
 * Pipeline order used by `applyAdjustments` (documented so results are
 * reproducible):
 *   blur → sharpen → brightness → contrast → saturation → hue →
 *   temperature → highlights/shadows → grayscale → sepia → invert →
 *   vignette → grain
 */

import { clamp, clamp255, lerp, luma, mulberry32, smoothstep } from "../common/math";

export { luma };

export interface Adjustments {
  /** -100..100 (0 = neutral), multiplicative like CSS `brightness`. */
  brightness: number;
  /** -100..100, contrast around mid-grey. */
  contrast: number;
  /** -100..100 (-100 = grayscale, 0 = neutral). */
  saturation: number;
  /** Hue rotation in degrees (-180..180), YIQ matrix like CSS `hue-rotate`. */
  hue: number;
  /** -100..100 (negative = cool, positive = warm) channel shift. */
  temperature: number;
  /** -100..100 tone-curve lift/crush of bright areas. */
  highlights: number;
  /** -100..100 tone-curve lift/crush of dark areas. */
  shadows: number;
  /** 0..100 amount of unsharp convolution. */
  sharpen: number;
  /** 0..20 blur radius in px (3 box passes ≈ gaussian). */
  blur: number;
  /** 0..100 edge darkening. */
  vignette: number;
  /** 0..100 additive seeded film grain. */
  grain: number;
  /** Seed for the grain noise — same seed ⇒ same noise. */
  grainSeed: number;
  grayscale: boolean;
  /** 0..100 amount of sepia tone. */
  sepia: number;
  invert: boolean;
}

export const DEFAULT_ADJUSTMENTS: Adjustments = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  hue: 0,
  temperature: 0,
  highlights: 0,
  shadows: 0,
  sharpen: 0,
  blur: 0,
  vignette: 0,
  grain: 0,
  grainSeed: 1,
  grayscale: false,
  sepia: 0,
  invert: false,
};

export function isNeutral(a: Adjustments): boolean {
  return (
    a.brightness === 0 &&
    a.contrast === 0 &&
    a.saturation === 0 &&
    a.hue === 0 &&
    a.temperature === 0 &&
    a.highlights === 0 &&
    a.shadows === 0 &&
    a.sharpen === 0 &&
    a.blur === 0 &&
    a.vignette === 0 &&
    a.grain === 0 &&
    !a.grayscale &&
    a.sepia === 0 &&
    !a.invert
  );
}

/** Rec.709 luma of a pixel — re-exported from common/math for convenience. */

/** CSS-style brightness: v × (1 + amount/100), clamped. */
export function adjustBrightness(v: number, amount: number): number {
  return clamp255(v * (1 + amount / 100));
}

/** CSS-style contrast around 128. `amount` -100..100. */
export function adjustContrast(v: number, amount: number): number {
  const c = (amount / 100) * 255;
  const f = (259 * (c + 255)) / (255 * (259 - c));
  return clamp255(f * (v - 128) + 128);
}

/** Saturation mix toward luma. `amount` -100 (grey) .. 100 (vivid). */
export function adjustSaturation(
  r: number,
  g: number,
  b: number,
  amount: number,
): [number, number, number] {
  const L = luma(r, g, b);
  const f = 1 + amount / 100;
  return [clamp255(L + (r - L) * f), clamp255(L + (g - L) * f), clamp255(L + (b - L) * f)];
}

/**
 * Hue rotation via the YIQ matrix used by CSS `hue-rotate`.
 * M(θ) is a rotation in YIQ space, so rotating by θ then −θ returns the
 * original colour (within rounding).
 */
export function rotateHue(r: number, g: number, b: number, deg: number): [number, number, number] {
  const t = (deg * Math.PI) / 180;
  const cos = Math.cos(t);
  const sin = Math.sin(t);
  const rr =
    (0.213 + cos * 0.787 - sin * 0.213) * r +
    (0.715 - cos * 0.715 - sin * 0.715) * g +
    (0.072 - cos * 0.072 + sin * 0.928) * b;
  const gg =
    (0.213 - cos * 0.213 + sin * 0.143) * r +
    (0.715 + cos * 0.285 + sin * 0.14) * g +
    (0.072 - cos * 0.072 - sin * 0.283) * b;
  const bb =
    (0.213 - cos * 0.213 - sin * 0.787) * r +
    (0.715 - cos * 0.715 + sin * 0.715) * g +
    (0.072 + cos * 0.928 + sin * 0.072) * b;
  return [clamp255(rr), clamp255(gg), clamp255(bb)];
}

/**
 * Warm/cool channel curve: positive `amount` pushes red up and blue down
 * (warm), negative does the reverse (cool). `amount` -100..100.
 */
export function applyTemperature(
  r: number,
  g: number,
  b: number,
  amount: number,
): [number, number, number] {
  const shift = (amount / 100) * 48;
  if (shift === 0) return [clamp255(r), clamp255(g), clamp255(b)];
  return [clamp255(r + shift), clamp255(g), clamp255(b - shift)];
}

/**
 * Highlights/shadows tone curve. Works on luminance with quadratic masks
 * (shadows weight dark pixels, highlights weight bright pixels) and scales
 * the RGB channels together to preserve hue.
 * `highlights` / `shadows` are -100..100 (positive = brighter).
 */
export function applyTone(
  r: number,
  g: number,
  b: number,
  highlights: number,
  shadows: number,
): [number, number, number] {
  if (highlights === 0 && shadows === 0) return [clamp255(r), clamp255(g), clamp255(b)];
  const L = luma(r, g, b);
  const t = L / 255;
  const shadowMask = (1 - t) * (1 - t);
  const highlightMask = t * t;
  const delta = (shadows / 100) * shadowMask * 72 + (highlights / 100) * highlightMask * 72;
  const newL = clamp(L + delta, 0, 255);
  if (L < 0.5) {
    // Black/near-black: add the luminance lift directly to every channel.
    return [clamp255(r + delta), clamp255(g + delta), clamp255(b + delta)];
  }
  const scale = newL / L;
  return [clamp255(r * scale), clamp255(g * scale), clamp255(b * scale)];
}

/** Rec.709 greyscale value. */
export function applyGrayscale(r: number, g: number, b: number): number {
  return clamp255(luma(r, g, b));
}

/** Standard sepia tone matrix. */
export function applySepia(r: number, g: number, b: number): [number, number, number] {
  return [
    clamp255(0.393 * r + 0.769 * g + 0.189 * b),
    clamp255(0.349 * r + 0.686 * g + 0.168 * b),
    clamp255(0.272 * r + 0.534 * g + 0.131 * b),
  ];
}

/** Invert a single channel. */
export function applyInvert(v: number): number {
  return 255 - clamp255(v);
}

/* ------------------------------------------------------------------ spatial */

function copyWithAlpha(src: Uint8ClampedArray): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  out.set(src);
  return out;
}

/**
 * Separable box blur run three times — a cheap but convincing gaussian
 * approximation. Radius 0 returns a copy. Alpha is preserved.
 */
export function boxBlur(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number,
): Uint8ClampedArray {
  const r = Math.max(0, Math.round(radius));
  if (r === 0 || width <= 0 || height <= 0) return copyWithAlpha(src);
  const buf = copyWithAlpha(src);
  const tmp = new Uint8ClampedArray(buf.length);
  const wInBox = 2 * r + 1;

  for (let pass = 0; pass < 3; pass += 1) {
    // horizontal: src buf → tmp
    for (let y = 0; y < height; y += 1) {
      const row = y * width;
      for (let x = 0; x < width; x += 1) {
        let sr = 0;
        let sg = 0;
        let sb = 0;
        for (let k = -r; k <= r; k += 1) {
          const xx = clamp(x + k, 0, width - 1);
          const i = (row + xx) * 4;
          sr += buf[i];
          sg += buf[i + 1];
          sb += buf[i + 2];
        }
        const o = (row + x) * 4;
        tmp[o] = sr / wInBox;
        tmp[o + 1] = sg / wInBox;
        tmp[o + 2] = sb / wInBox;
        tmp[o + 3] = buf[o + 3];
      }
    }
    // vertical: src tmp → buf
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        let sr = 0;
        let sg = 0;
        let sb = 0;
        for (let k = -r; k <= r; k += 1) {
          const yy = clamp(y + k, 0, height - 1);
          const i = (yy * width + x) * 4;
          sr += tmp[i];
          sg += tmp[i + 1];
          sb += tmp[i + 2];
        }
        const o = (y * width + x) * 4;
        buf[o] = sr / wInBox;
        buf[o + 1] = sg / wInBox;
        buf[o + 2] = sb / wInBox;
        buf[o + 3] = tmp[o + 3];
      }
    }
  }
  return buf;
}

/**
 * 3×3 convolution with edge clamping. `kernel` is row-major (9 values),
 * divided by `divisor` and offset by `offset`. Alpha is preserved.
 */
export function convolve3x3(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  kernel: readonly number[],
  divisor = 1,
  offset = 0,
): Uint8ClampedArray {
  if (kernel.length !== 9) throw new Error("Kernel must have exactly 9 values.");
  const out = copyWithAlpha(src);
  const div = divisor === 0 ? 1 : divisor;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let sr = 0;
      let sg = 0;
      let sb = 0;
      for (let ky = -1; ky <= 1; ky += 1) {
        const yy = clamp(y + ky, 0, height - 1);
        for (let kx = -1; kx <= 1; kx += 1) {
          const xx = clamp(x + kx, 0, width - 1);
          const k = kernel[(ky + 1) * 3 + (kx + 1)];
          const i = (yy * width + xx) * 4;
          sr += src[i] * k;
          sg += src[i + 1] * k;
          sb += src[i + 2] * k;
        }
      }
      const o = (y * width + x) * 4;
      out[o] = clamp255(sr / div + offset);
      out[o + 1] = clamp255(sg / div + offset);
      out[o + 2] = clamp255(sb / div + offset);
    }
  }
  return out;
}

/** Unsharp kernel for `amount` 0..100 (0 = identity). */
export function sharpenKernel(amount: number): { kernel: number[]; divisor: number } {
  const a = clamp(amount, 0, 100) / 100;
  if (a === 0) return { kernel: [0, 0, 0, 0, 1, 0, 0, 0, 0], divisor: 1 };
  return { kernel: [0, -a, 0, -a, 1 + 4 * a, -a, 0, -a, 0], divisor: 1 };
}

/**
 * Radial vignette: multiplies RGB toward black toward the corners.
 * `amount` 0..100; the centre stays untouched.
 */
export function applyVignette(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  amount: number,
): Uint8ClampedArray {
  const strength = (clamp(amount, 0, 100) / 100) * 0.85;
  if (strength === 0 || width <= 0 || height <= 0) return copyWithAlpha(data);
  const out = copyWithAlpha(data);
  const maxD = Math.SQRT2;
  for (let y = 0; y < height; y += 1) {
    const ny = ((y + 0.5) / height) * 2 - 1;
    for (let x = 0; x < width; x += 1) {
      const nx = ((x + 0.5) / width) * 2 - 1;
      const d = Math.sqrt(nx * nx + ny * ny) / maxD; // 0 centre → 1 corner
      const factor = 1 - strength * smoothstep(0.3, 1, d);
      const i = (y * width + x) * 4;
      out[i] = clamp255(out[i] * factor);
      out[i + 1] = clamp255(out[i + 1] * factor);
      out[i + 2] = clamp255(out[i + 2] * factor);
    }
  }
  return out;
}

/**
 * Additive film grain from a seeded PRNG — identical seed and size always
 * produce identical noise. `amount` 0..100.
 */
export function applyGrain(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  amount: number,
  seed: number,
): Uint8ClampedArray {
  const amp = (clamp(amount, 0, 100) / 100) * 48;
  if (amp === 0 || width <= 0 || height <= 0) return copyWithAlpha(data);
  const out = copyWithAlpha(data);
  const rnd = mulberry32(seed >>> 0);
  const px = (width * height) | 0;
  for (let p = 0; p < px; p += 1) {
    const n = (rnd() - 0.5) * 2 * amp;
    const i = p * 4;
    out[i] = clamp255(out[i] + n);
    out[i + 1] = clamp255(out[i + 1] + n);
    out[i + 2] = clamp255(out[i + 2] + n);
  }
  return out;
}

/* ----------------------------------------------------------------- pipeline */

/**
 * Run the full adjustment pipeline over an RGBA buffer.
 * Returns a NEW buffer; `src` is never mutated.
 */
export function applyAdjustments(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  p: Adjustments,
): Uint8ClampedArray {
  if (width <= 0 || height <= 0 || src.length !== width * height * 4) {
    throw new Error("Buffer length must equal width × height × 4.");
  }
  let data = copyWithAlpha(src);

  // 1. spatial
  if (p.blur > 0) data = boxBlur(data, width, height, p.blur);
  if (p.sharpen > 0) {
    const { kernel, divisor } = sharpenKernel(p.sharpen);
    data = convolve3x3(data, width, height, kernel, divisor, 0);
  }

  // 2. colour ops
  const needsColor =
    p.brightness !== 0 ||
    p.contrast !== 0 ||
    p.saturation !== 0 ||
    p.hue !== 0 ||
    p.temperature !== 0 ||
    p.highlights !== 0 ||
    p.shadows !== 0 ||
    p.grayscale ||
    p.sepia !== 0 ||
    p.invert;
  if (needsColor) {
    for (let i = 0; i < data.length; i += 4) {
      let r = data[i];
      let g = data[i + 1];
      let b = data[i + 2];
      if (p.brightness !== 0) {
        r = adjustBrightness(r, p.brightness);
        g = adjustBrightness(g, p.brightness);
        b = adjustBrightness(b, p.brightness);
      }
      if (p.contrast !== 0) {
        r = adjustContrast(r, p.contrast);
        g = adjustContrast(g, p.contrast);
        b = adjustContrast(b, p.contrast);
      }
      if (p.saturation !== 0) [r, g, b] = adjustSaturation(r, g, b, p.saturation);
      if (p.hue !== 0) [r, g, b] = rotateHue(r, g, b, p.hue);
      if (p.temperature !== 0) [r, g, b] = applyTemperature(r, g, b, p.temperature);
      if (p.highlights !== 0 || p.shadows !== 0) {
        [r, g, b] = applyTone(r, g, b, p.highlights, p.shadows);
      }
      if (p.grayscale) {
        const v = applyGrayscale(r, g, b);
        r = v;
        g = v;
        b = v;
      }
      if (p.sepia !== 0) {
        const [sr, sg, sb] = applySepia(r, g, b);
        const t = clamp(p.sepia, 0, 100) / 100;
        r = lerp(r, sr, t);
        g = lerp(g, sg, t);
        b = lerp(b, sb, t);
      }
      if (p.invert) {
        r = applyInvert(r);
        g = applyInvert(g);
        b = applyInvert(b);
      }
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
    }
  }

  // 3. finishing
  if (p.vignette !== 0) data = applyVignette(data, width, height, p.vignette);
  if (p.grain !== 0) data = applyGrain(data, width, height, p.grain, p.grainSeed);

  return data;
}

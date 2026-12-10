/**
 * Shared numeric helpers for the image tools.
 *
 * Everything here is pure — no DOM, no canvas — so it is unit-tested
 * against synthetic values in `__tests__/math.test.ts`.
 */

/** Clamp `v` into [lo, hi]. */
export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Round and clamp into the 0..255 byte range. */
export function clamp255(v: number): number {
  return clamp(Math.round(v), 0, 255);
}

/** Linear interpolation between a and b at t (unclamped t). */
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Rec.709 luma of an RGB triple. */
export function luma(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Hermite smoothstep between edges; returns 0..1. */
export function smoothstep(e0: number, e1: number, x: number): number {
  const d = e1 - e0;
  if (d === 0) return x < e0 ? 0 : 1;
  const t = clamp((x - e0) / d, 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Deterministic 32-bit PRNG (mulberry32). Used for film grain and k-means
 * initialization so results are reproducible across runs.
 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hex2(n: number): string {
  return clamp(Math.round(n), 0, 255).toString(16).padStart(2, "0");
}

/** `#rrggbb` from 0..255 channels. */
export function rgbToHex(r: number, g: number, b: number): string {
  return `#${hex2(r)}${hex2(g)}${hex2(b)}`;
}

/** Parse `#rgb` / `#rrggbb` (case-insensitive) into channels; null when invalid. */
export function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const h = m[1];
  const full =
    h.length === 3
      ? `${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}`
      : h;
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
  };
}

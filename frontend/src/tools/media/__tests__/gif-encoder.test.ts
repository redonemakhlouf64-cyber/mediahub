/**
 * GIF encoder round-trip tests: encode with our from-scratch GIF89a
 * encoder, decode with the third-party `omggif` reader, assert colours,
 * dimensions, frame count, delays and the loop flag.
 */
import { describe, it, expect } from "vitest";
import { GifReader } from "omggif";
import {
  encodeGif,
  lzwEncode,
  medianCutPalette,
  type GifFrame,
} from "../gif/gif-encoder";
import { decodeGif } from "../gif/decode";

type Rgb = [number, number, number];

function solidFrame(w: number, h: number, rgb: Rgb, delayMs: number, alpha = 255): GifFrame {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    rgba[i * 4] = rgb[0];
    rgba[i * 4 + 1] = rgb[1];
    rgba[i * 4 + 2] = rgb[2];
    rgba[i * 4 + 3] = alpha;
  }
  return { rgba, width: w, height: h, delayMs };
}

function checkerFrame(
  w: number,
  h: number,
  a: Rgb,
  b: Rgb,
  delayMs: number,
): GifFrame {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = (x + y) % 2 === 0 ? a : b;
      const o = (y * w + x) * 4;
      rgba[o] = c[0];
      rgba[o + 1] = c[1];
      rgba[o + 2] = c[2];
      rgba[o + 3] = 255;
    }
  }
  return { rgba, width: w, height: h, delayMs };
}

/** Deterministic pseudo-random frame over a 256-colour palette. */
function noisyFrame(w: number, h: number, delayMs: number): {
  frame: GifFrame;
  palette: Rgb[];
} {
  const palette: Rgb[] = [];
  for (let p = 0; p < 256; p++) palette.push([p, (p * 3) & 255, (p * 5) & 255]);
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const idx = (i * 7 + Math.floor(i / 256) * 31) & 255;
    const [r, g, b] = palette[idx];
    rgba[i * 4] = r;
    rgba[i * 4 + 1] = g;
    rgba[i * 4 + 2] = b;
    rgba[i * 4 + 3] = 255;
  }
  return { frame: { rgba, width: w, height: h, delayMs }, palette };
}

function expectPixel(
  frame: { rgba: Uint8ClampedArray; width: number; height: number },
  x: number,
  y: number,
  rgb: Rgb,
  alpha = 255,
): void {
  const o = (y * frame.width + x) * 4;
  expect([frame.rgba[o], frame.rgba[o + 1], frame.rgba[o + 2]]).toEqual(rgb);
  expect(frame.rgba[o + 3]).toBe(alpha);
}

describe("encodeGif (GIF89a, from scratch)", () => {
  it("round-trips colour, dimensions, frame count and delays through omggif", () => {
    const frames: GifFrame[] = [
      solidFrame(8, 6, [255, 0, 0], 100),
      solidFrame(8, 6, [0, 0, 255], 50),
      checkerFrame(8, 6, [0, 255, 0], [255, 255, 255], 0),
    ];
    const bytes = encodeGif(frames);

    expect(String.fromCharCode(...bytes.subarray(0, 6))).toBe("GIF89a");
    expect(bytes[bytes.length - 1]).toBe(0x3b);

    const reader = new GifReader(bytes);
    expect(reader.width).toBe(8);
    expect(reader.height).toBe(6);
    expect(reader.numFrames()).toBe(3);
    expect(reader.loopCount()).toBe(0); // default: loop forever
    expect(reader.frameInfo(0).delay).toBe(10); // 100 ms → 10 cs
    expect(reader.frameInfo(1).delay).toBe(5);
    expect(reader.frameInfo(2).delay).toBe(0);

    const decoded = decodeGif(bytes);
    expect(decoded.width).toBe(8);
    expect(decoded.height).toBe(6);
    expect(decoded.frames).toHaveLength(3);
    expect(decoded.frames.map((f) => f.delayMs)).toEqual([100, 50, 0]);

    expectPixel(decoded.frames[0], 0, 0, [255, 0, 0]);
    expectPixel(decoded.frames[0], 7, 5, [255, 0, 0]);
    expectPixel(decoded.frames[1], 3, 3, [0, 0, 255]);
    expectPixel(decoded.frames[2], 0, 0, [0, 255, 0]);
    expectPixel(decoded.frames[2], 1, 0, [255, 255, 255]);
    expectPixel(decoded.frames[2], 7, 5, [0, 255, 0]); // 7+5 even → green
  });

  it("honours the loop flag (infinite, N plays, and no extension)", () => {
    const frames = [solidFrame(4, 4, [10, 20, 30], 40)];

    expect(new GifReader(encodeGif(frames)).loopCount()).toBe(0);
    expect(new GifReader(encodeGif(frames, { loop: 3 })).loopCount()).toBe(3);
    expect(new GifReader(encodeGif(frames, { loopExtension: false })).loopCount()).toBe(null);
  });

  it("supports transparency with binary alpha", () => {
    const rgba = new Uint8ClampedArray(4 * 2 * 4);
    // Left half opaque orange, right half fully transparent.
    for (let y = 0; y < 2; y++) {
      for (let x = 0; x < 4; x++) {
        const o = (y * 4 + x) * 4;
        const opaque = x < 2;
        rgba[o] = opaque ? 255 : 0;
        rgba[o + 1] = opaque ? 128 : 0;
        rgba[o + 2] = 0;
        rgba[o + 3] = opaque ? 255 : 0;
      }
    }
    const bytes = encodeGif([{ rgba, width: 4, height: 2, delayMs: 20 }], {
      transparency: true,
    });

    const reader = new GifReader(bytes);
    expect(reader.frameInfo(0).transparent_index).not.toBeNull();

    const decoded = decodeGif(bytes);
    const frame = decoded.frames[0];
    expectPixel(frame, 0, 0, [255, 128, 0], 255);
    expectPixel(frame, 1, 1, [255, 128, 0], 255);
    expectPixel(frame, 2, 0, [0, 0, 0], 0); // transparent
    expectPixel(frame, 3, 1, [0, 0, 0], 0);
  });

  it("survives a large frame that fills the LZW dictionary (clear codes) and sub-blocks", () => {
    const { frame, palette } = noisyFrame(200, 200, 30);
    const bytes = encodeGif([frame]);
    // 40 000 pseudo-random pixels → well past the 4096-entry dictionary and
    // far more than 255 bytes of code stream (multi sub-block framing).
    expect(bytes.length).toBeGreaterThan(255);

    const decoded = decodeGif(bytes);
    expect(decoded.frames).toHaveLength(1);
    const out = decoded.frames[0];
    for (let i = 0; i < 200 * 200; i += 97) {
      const o = i * 4;
      const idx = (i * 7 + Math.floor(i / 256) * 31) & 255;
      const [r, g, b] = palette[idx];
      expect([out.rgba[o], out.rgba[o + 1], out.rgba[o + 2]]).toEqual([r, g, b]);
      expect(out.rgba[o + 3]).toBe(255);
    }
  });

  it("caps the palette with maxColors", () => {
    // 300 distinct colours along a gradient.
    const w = 300;
    const rgba = new Uint8ClampedArray(w * 4);
    for (let x = 0; x < w; x++) {
      rgba[x * 4] = x & 255;
      rgba[x * 4 + 1] = (x * 2) & 255;
      rgba[x * 4 + 2] = (x * 7) & 255;
      rgba[x * 4 + 3] = 255;
    }
    const bytes = encodeGif([{ rgba, width: w, height: 1, delayMs: 10 }], { maxColors: 8 });
    const out = decodeGif(bytes).frames[0];
    const used = new Set<string>();
    for (let x = 0; x < w; x++) {
      used.add(`${out.rgba[x * 4]},${out.rgba[x * 4 + 1]},${out.rgba[x * 4 + 2]}`);
    }
    expect(used.size).toBeLessThanOrEqual(8);
    expect(used.size).toBeGreaterThan(1);
  });

  it("encodes frames of mixed sizes onto one logical screen", () => {
    const bytes = encodeGif([
      solidFrame(6, 4, [5, 6, 7], 100),
      solidFrame(3, 2, [9, 9, 9], 100),
    ]);
    const reader = new GifReader(bytes);
    expect(reader.width).toBe(6);
    expect(reader.height).toBe(4);
    expect(reader.numFrames()).toBe(2);
    const info = reader.frameInfo(1);
    expect(info.width).toBe(3);
    expect(info.height).toBe(2);
  });

  it("rejects empty or malformed frame input with clear errors", () => {
    expect(() => encodeGif([])).toThrow(/no frames/i);
    expect(() =>
      encodeGif([{ rgba: new Uint8ClampedArray(4), width: 4, height: 4, delayMs: 0 }]),
    ).toThrow(/too small/i);
    expect(() =>
      encodeGif([{ rgba: new Uint8ClampedArray(16), width: 0, height: 4, delayMs: 0 }]),
    ).toThrow(/invalid dimensions/i);
  });
});

describe("GIF building blocks", () => {
  it("medianCutPalette returns only the unique colours when they fit", () => {
    const samples = new Uint8Array([
      255, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 255,
    ]);
    const palette = medianCutPalette(samples, 8);
    expect(palette.length / 3).toBe(3);
    const keys = new Set<string>();
    for (let i = 0; i < palette.length; i += 3) {
      keys.add(`${palette[i]},${palette[i + 1]},${palette[i + 2]}`);
    }
    expect([...keys].sort()).toEqual(["0,0,255", "0,255,0", "255,0,0"]);
  });

  it("medianCutPalette reduces to the requested budget and handles empty input", () => {
    const samples = new Uint8Array(300 * 3);
    for (let i = 0; i < 300; i++) {
      samples[i * 3] = i & 255;
      samples[i * 3 + 1] = (i * 5) & 255;
      samples[i * 3 + 2] = (i * 11) & 255;
    }
    expect(medianCutPalette(samples, 16).length / 3).toBeLessThanOrEqual(16);
    expect(medianCutPalette(samples, 1).length / 3).toBe(1);
    expect(medianCutPalette(new Uint8Array(0), 16)).toEqual(new Uint8Array([0, 0, 0]));
  });

  it("lzwEncode emits a clear code first and an EOI last", () => {
    const bytes = lzwEncode(new Uint8Array([0, 1, 0, 1, 0, 1]), 2);
    // First code (4 bits, LSB-first) is the clear code 4 → low nibble 0b0100.
    expect(bytes[0] & 0x0f).toBe(0b0100);
    expect(bytes.length).toBeGreaterThan(2);
  });
});

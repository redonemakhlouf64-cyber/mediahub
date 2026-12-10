/**
 * GIF89a encoder written from scratch.
 *
 * Pipeline:
 *   1. one global palette for the whole animation, built with median-cut
 *      quantization over a stride sample of every frame's pixels
 *   2. every frame is mapped to palette indices (exact-match cache first,
 *      then nearest colour by squared RGB distance)
 *   3. each frame is compressed with variable-width LZW (2–12 bit codes,
 *      clear code when the dictionary fills at 4096 entries) and framed
 *      into ≤255 byte sub-blocks
 *   4. container: header, logical screen descriptor, global colour table,
 *      optional Netscape loop extension, per-frame graphic control
 *      extension (delay in 1/100 s, optional transparency), image
 *      descriptor, trailer
 *
 * Round-trip correctness is verified in tests by decoding the output with
 * the third-party `omggif` reader.
 */

/** One RGBA frame of the animation. */
export interface GifFrame {
  /** width × height × 4 bytes, row-major, non-premultiplied. */
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
  /** Frame delay in milliseconds (written as 1/100 s units, rounded). */
  delayMs: number;
}

export interface EncodeGifOptions {
  /**
   * Play count written to the Netscape loop extension: 0 = loop forever
   * (default), N = play N times.
   */
  loop?: number;
  /**
   * Emit the Netscape loop extension at all. `false` → no extension →
   * decoders play the animation once (default `true`).
   */
  loopExtension?: boolean;
  /** Palette budget, 1–256 (default 256). */
  maxColors?: number;
  /**
   * Honour per-pixel alpha: pixels with alpha < 128 become a transparent
   * palette index (GIF alpha is binary — half-transparent pixels are
   * flattened to opaque). Default `false`.
   */
  transparency?: boolean;
}

// ---------------------------------------------------------------------------
// Growable byte writer
// ---------------------------------------------------------------------------

class ByteWriter {
  private buf: Uint8Array;
  private len = 0;

  constructor(initial = 4096) {
    this.buf = new Uint8Array(Math.max(16, initial));
  }

  private ensure(extra: number): void {
    if (this.len + extra <= this.buf.length) return;
    let cap = this.buf.length * 2;
    while (cap < this.len + extra) cap *= 2;
    const next = new Uint8Array(cap);
    next.set(this.buf.subarray(0, this.len));
    this.buf = next;
  }

  u8(v: number): void {
    this.ensure(1);
    this.buf[this.len++] = v & 0xff;
  }

  u16le(v: number): void {
    this.ensure(2);
    this.buf[this.len++] = v & 0xff;
    this.buf[this.len++] = (v >>> 8) & 0xff;
  }

  u32be(v: number): void {
    this.ensure(4);
    this.buf[this.len++] = (v >>> 24) & 0xff;
    this.buf[this.len++] = (v >>> 16) & 0xff;
    this.buf[this.len++] = (v >>> 8) & 0xff;
    this.buf[this.len++] = v & 0xff;
  }

  bytes(data: ArrayLike<number>): void {
    this.ensure(data.length);
    for (let i = 0; i < data.length; i++) this.buf[this.len++] = data[i] & 0xff;
  }

  ascii(s: string): void {
    this.ensure(s.length);
    for (let i = 0; i < s.length; i++) this.buf[this.len++] = s.charCodeAt(i) & 0xff;
  }

  finish(): Uint8Array {
    return this.buf.slice(0, this.len);
  }
}

// ---------------------------------------------------------------------------
// LZW compression (GIF variant)
// ---------------------------------------------------------------------------

/**
 * Compress a stream of palette indices into raw LZW code bytes
 * (no sub-block framing yet).
 *
 * Code-size timing follows the GIF decoder's expectations: a code is
 * emitted with the current width, then — when a new dictionary entry would
 * not fit — the width grows before the entry is inserted; a full table
 * (4096 entries) triggers a clear code instead.
 */
export function lzwEncode(indices: Uint8Array, minCodeSize: number): Uint8Array {
  const out = new ByteWriter(Math.max(64, indices.length >> 1));
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;

  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;
  let dict = new Map<number, number>();

  let cur = 0;
  let curBits = 0;
  const emit = (code: number): void => {
    cur |= code << curBits;
    curBits += codeSize;
    while (curBits >= 8) {
      out.u8(cur & 0xff);
      cur >>>= 8;
      curBits -= 8;
    }
  };

  emit(clearCode);
  if (indices.length === 0) {
    emit(eoiCode);
    if (curBits > 0) out.u8(cur & 0xff);
    return out.finish();
  }

  let prefix = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = (prefix << 8) | k;
    const found = dict.get(key);
    if (found !== undefined) {
      prefix = found;
      continue;
    }
    emit(prefix);
    if (nextCode === 4096) {
      // Table full — the decoder expects a clear code at the current width.
      emit(clearCode);
      dict = new Map();
      nextCode = eoiCode + 1;
      codeSize = minCodeSize + 1;
    } else {
      if (nextCode >= 1 << codeSize) codeSize++;
      dict.set(key, nextCode++);
    }
    prefix = k;
  }
  emit(prefix);
  emit(eoiCode);
  if (curBits > 0) out.u8(cur & 0xff);
  return out.finish();
}

/** Frame raw LZW bytes into ≤255 byte sub-blocks terminated by a 0 block. */
function writeSubBlocks(out: ByteWriter, data: Uint8Array): void {
  let i = 0;
  while (i < data.length) {
    const n = Math.min(255, data.length - i);
    out.u8(n);
    out.bytes(data.subarray(i, i + n));
    i += n;
  }
  out.u8(0);
}

// ---------------------------------------------------------------------------
// Median-cut quantization
// ---------------------------------------------------------------------------

/**
 * Build a palette (RGB triplets) from sampled pixels with median-cut.
 *
 * Unique colours are kept with their occurrence counts; boxes are split
 * along their widest channel at the count-weighted median until `maxColors`
 * boxes exist or no box has a channel range left.
 */
export function medianCutPalette(samples: Uint8Array, maxColors: number): Uint8Array {
  const budget = Math.max(1, Math.min(256, Math.floor(maxColors)));
  const colorCount = Math.floor(samples.length / 3);
  if (colorCount === 0) return new Uint8Array([0, 0, 0]);

  // Unique colours + counts.
  const seen = new Map<number, number>();
  for (let i = 0; i < colorCount; i++) {
    const key = (samples[i * 3] << 16) | (samples[i * 3 + 1] << 8) | samples[i * 3 + 2];
    seen.set(key, (seen.get(key) ?? 0) + 1);
  }
  const unique = new Uint8Array(seen.size * 3);
  const counts = new Uint32Array(seen.size);
  let i = 0;
  for (const [key, count] of seen) {
    unique[i * 3] = (key >>> 16) & 0xff;
    unique[i * 3 + 1] = (key >>> 8) & 0xff;
    unique[i * 3 + 2] = key & 0xff;
    counts[i] = count;
    i++;
  }

  // order[] indexes into unique/counts; boxes are [start, end) ranges.
  const order = new Uint32Array(unique.length / 3);
  for (let j = 0; j < order.length; j++) order[j] = j;
  const boxes: Array<{ start: number; end: number }> = [{ start: 0, end: order.length }];

  const channelRange = (box: { start: number; end: number }, ch: number): number => {
    let min = 255;
    let max = 0;
    for (let k = box.start; k < box.end; k++) {
      const v = unique[order[k] * 3 + ch];
      if (v < min) min = v;
      if (v > max) max = v;
    }
    return max - min;
  };
  const boxTotal = (box: { start: number; end: number }): number => {
    let total = 0;
    for (let k = box.start; k < box.end; k++) total += counts[order[k]];
    return total;
  };

  while (boxes.length < budget) {
    // Pick the box that gains the most from splitting: pixel count weighted
    // by its widest channel range; boxes with a single colour are skipped.
    let bestIdx = -1;
    let bestScore = 0;
    let bestCh = 0;
    let bestRange = 0;
    for (let b = 0; b < boxes.length; b++) {
      const box = boxes[b];
      if (box.end - box.start < 2) continue;
      let ch = 0;
      let range = -1;
      for (let c = 0; c < 3; c++) {
        const r = channelRange(box, c);
        if (r > range) {
          range = r;
          ch = c;
        }
      }
      if (range <= 0) continue;
      const score = range * boxTotal(box);
      if (score > bestScore) {
        bestScore = score;
        bestIdx = b;
        bestCh = ch;
        bestRange = range;
      }
    }
    if (bestIdx < 0 || bestRange <= 0) break; // nothing left to split

    const box = boxes[bestIdx];
    const seg = Array.from(order.subarray(box.start, box.end));
    seg.sort((a, b) => unique[a * 3 + bestCh] - unique[b * 3 + bestCh]);
    order.set(seg, box.start);

    // Split at the median by pixel count.
    const total = boxTotal(box);
    let acc = 0;
    let cut = box.start + 1;
    for (let k = box.start; k < box.end - 1; k++) {
      acc += counts[order[k]];
      if (acc >= total / 2) {
        cut = k + 1;
        break;
      }
      cut = k + 2;
    }
    if (cut <= box.start) cut = box.start + 1;
    if (cut >= box.end) cut = box.end - 1;
    boxes[bestIdx] = { start: box.start, end: cut };
    boxes.push({ start: cut, end: box.end });
  }

  // Palette entry per box: count-weighted mean.
  const palette = new Uint8Array(boxes.length * 3);
  for (let b = 0; b < boxes.length; b++) {
    const box = boxes[b];
    let r = 0;
    let g = 0;
    let bl = 0;
    let total = 0;
    for (let k = box.start; k < box.end; k++) {
      const idx = order[k];
      const c = counts[idx];
      r += unique[idx * 3] * c;
      g += unique[idx * 3 + 1] * c;
      bl += unique[idx * 3 + 2] * c;
      total += c;
    }
    if (total === 0) total = 1;
    palette[b * 3] = Math.round(r / total);
    palette[b * 3 + 1] = Math.round(g / total);
    palette[b * 3 + 2] = Math.round(bl / total);
  }
  return palette;
}

/** Nearest-palette-index lookup with an exact-match cache. */
export function makeColorMapper(palette: Uint8Array): (r: number, g: number, b: number) => number {
  const cache = new Map<number, number>();
  const n = palette.length / 3;
  return (r: number, g: number, b: number): number => {
    const key = (r << 16) | (g << 8) | b;
    const hit = cache.get(key);
    if (hit !== undefined) return hit;
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < n; i++) {
      const dr = r - palette[i * 3];
      const dg = g - palette[i * 3 + 1];
      const db = b - palette[i * 3 + 2];
      const dist = dr * dr + dg * dg + db * db;
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
        if (dist === 0) break;
      }
    }
    cache.set(key, best);
    return best;
  };
}

// ---------------------------------------------------------------------------
// Container assembly
// ---------------------------------------------------------------------------

function nextPowerOfTwoAtLeast(min: number): number {
  let p = 1;
  while (p < min) p *= 2;
  return p;
}

/** Stride-sample pixels (RGB) for palette building, capped by `budget`. */
function collectSamples(frames: readonly GifFrame[], budget: number, skipTransparent: boolean): Uint8Array {
  let total = 0;
  for (const f of frames) total += f.width * f.height;
  const stride = Math.max(1, Math.ceil(total / Math.max(1, budget)));
  const out: number[] = [];
  let seen = 0;
  for (const f of frames) {
    const pixels = f.width * f.height;
    for (let p = 0; p < pixels; p++) {
      if (seen++ % stride !== 0) continue;
      const o = p * 4;
      if (skipTransparent && f.rgba[o + 3] < 128) continue;
      out.push(f.rgba[o], f.rgba[o + 1], f.rgba[o + 2]);
    }
  }
  return new Uint8Array(out);
}

/**
 * Encode frames as an animated GIF89a.
 *
 * All frames share one global palette; the logical screen is the maximum
 * frame size (each frame is placed at 0,0). Delays are rounded to the
 * GIF resolution of 10 ms.
 */
export function encodeGif(
  frames: readonly GifFrame[],
  opts: EncodeGifOptions = {},
): Uint8Array {
  if (!Array.isArray(frames) || frames.length === 0) {
    throw new Error("No frames to encode — add at least one frame.");
  }
  for (const [i, f] of frames.entries()) {
    if (!Number.isFinite(f.width) || !Number.isFinite(f.height) || f.width < 1 || f.height < 1) {
      throw new Error(`Frame ${i} has invalid dimensions (${f.width}×${f.height}).`);
    }
    if (f.rgba.length < f.width * f.height * 4) {
      throw new Error(
        `Frame ${i} pixel buffer is too small (${f.rgba.length} bytes for ${f.width}×${f.height}).`,
      );
    }
  }

  const maxColors = Math.max(1, Math.min(256, Math.floor(opts.maxColors ?? 256)));
  const transparency = opts.transparency === true;
  const loopExtension = opts.loopExtension !== false;
  const loop = Math.max(0, Math.min(65535, Math.floor(opts.loop ?? 0)));

  const screenW = Math.min(65535, Math.max(...frames.map((f) => f.width)));
  const screenH = Math.min(65535, Math.max(...frames.map((f) => f.height)));

  // Palette: one budget slot is reserved for the transparent index.
  const colorBudget = transparency ? Math.max(1, maxColors - 1) : maxColors;
  const palette = medianCutPalette(collectSamples(frames, 100_000, transparency), colorBudget);
  const realColors = palette.length / 3;
  const transparentIndex = transparency ? realColors : -1;

  // GIF colour tables are power-of-two sized and min code size is ≥ 2.
  const tableSize = nextPowerOfTwoAtLeast(Math.max(4, realColors + (transparency ? 1 : 0)));
  const tablePow2 = Math.log2(tableSize) - 1; // size field of the GCT flag
  const minCodeSize = Math.max(2, Math.min(8, Math.log2(tableSize)));
  const mapColor = makeColorMapper(palette);

  const out = new ByteWriter(1024 + frames.length * 256);
  out.ascii("GIF89a");
  out.u16le(screenW);
  out.u16le(screenH);
  // Global colour table flag | colour resolution (8 bits) | sort | table size.
  out.u8(0x80 | 0x70 | tablePow2);
  out.u8(0); // background colour index
  out.u8(0); // pixel aspect ratio (0 = unspecified)

  for (let i = 0; i < tableSize; i++) {
    const c = i < realColors ? i : realColors - 1;
    out.u8(palette[c * 3]);
    out.u8(palette[c * 3 + 1]);
    out.u8(palette[c * 3 + 2]);
  }

  if (loopExtension) {
    out.u8(0x21);
    out.u8(0xff);
    out.u8(0x0b);
    out.ascii("NETSCAPE2.0");
    out.u8(0x03);
    out.u8(0x01);
    out.u16le(loop);
    out.u8(0x00);
  }

  const indices = new Uint8Array(screenW * screenH);
  for (const [fi, frame] of frames.entries()) {
    const delayCs = Math.max(0, Math.min(65535, Math.round(frame.delayMs / 10)));

    // Graphic control extension — written for every frame so a decoder
    // never inherits the previous frame's delay.
    out.u8(0x21);
    out.u8(0xf9);
    out.u8(0x04);
    out.u8(transparency ? 0x01 : 0x00); // disposal 0 (none) | transparent flag
    out.u16le(delayCs);
    out.u8(transparency ? transparentIndex : 0);
    out.u8(0x00);

    // Image descriptor (full frame at 0,0, global palette).
    out.u8(0x2c);
    out.u16le(0);
    out.u16le(0);
    out.u16le(frame.width);
    out.u16le(frame.height);
    out.u8(0x00);

    // Map pixels → palette indices (reuse the scratch buffer).
    const count = frame.width * frame.height;
    for (let p = 0; p < count; p++) {
      const o = p * 4;
      if (transparency && frame.rgba[o + 3] < 128) {
        indices[p] = transparentIndex; // GIF alpha is binary: < 128 → transparent
      } else {
        indices[p] = mapColor(frame.rgba[o], frame.rgba[o + 1], frame.rgba[o + 2]);
      }
    }

    out.u8(minCodeSize);
    writeSubBlocks(out, lzwEncode(indices.subarray(0, count), minCodeSize));
    if (fi === frames.length - 1) break;
  }

  out.u8(0x3b); // trailer
  return out.finish();
}

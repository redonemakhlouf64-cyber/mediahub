/**
 * QR code encoder written from scratch — byte mode, versions 1–8,
 * error correction levels L/M/Q/H.
 *
 * Pipeline (ISO/IEC 18004):
 *   1. bit stream: mode indicator (0100) + character count (8 bits) + UTF-8
 *      bytes + terminator + pad codewords (0xEC/0x11 alternating)
 *   2. Reed–Solomon error correction over GF(256) per block, blocks split
 *      into the group-1/group-2 structure of the version/level table
 *   3. interleave data + EC codewords
 *   4. place function patterns (finders, timing, alignment, format/version
 *      reserved areas) then zig-zag the codeword bits
 *   5. try all 8 mask patterns, keep the one with the lowest penalty score,
 *      write format info (BCH) and, for v7+, version info (BCH)
 *
 * The output is verified in tests by decoding the rendered matrix with the
 * third-party `jsqr` decoder.
 */

export type EcLevel = "L" | "M" | "Q" | "H";

export interface QrMatrix {
  /** 1–8 (only versions implemented here). */
  version: number;
  /** Side length in modules (= 17 + 4 * version). */
  size: number;
  ecLevel: EcLevel;
  /** Mask pattern actually applied (0–7). */
  mask: number;
  /** modules[y][x] === true → dark. */
  modules: boolean[][];
}

export const EC_LEVELS: readonly EcLevel[] = ["L", "M", "Q", "H"] as const;

/** Maximum UTF-8 byte length accepted (version 8, level L: 194 - 2). */
export const MAX_BYTE_LENGTH = 192;

/**
 * Error-correction block structure per (level, version):
 * [ecCodewordsPerBlock, group1Blocks, group1DataCodewords,
 *  group2Blocks, group2DataCodewords]
 * Values from the standard tables (total data codewords = g1*d1 + g2*d2).
 */
const EC_TABLE: Record<EcLevel, Record<number, readonly [number, number, number, number, number]>> = {
  L: {
    1: [7, 1, 19, 0, 0],
    2: [10, 1, 34, 0, 0],
    3: [15, 1, 55, 0, 0],
    4: [20, 1, 80, 0, 0],
    5: [26, 1, 108, 0, 0],
    6: [18, 2, 68, 0, 0],
    7: [20, 2, 78, 0, 0],
    8: [24, 2, 97, 0, 0],
  },
  M: {
    1: [10, 1, 16, 0, 0],
    2: [16, 1, 28, 0, 0],
    3: [26, 1, 44, 0, 0],
    4: [18, 2, 32, 0, 0],
    5: [24, 2, 43, 0, 0],
    6: [16, 4, 27, 0, 0],
    7: [18, 4, 31, 0, 0],
    8: [22, 2, 38, 2, 39],
  },
  Q: {
    1: [13, 1, 13, 0, 0],
    2: [22, 1, 22, 0, 0],
    3: [18, 2, 17, 0, 0],
    4: [26, 2, 24, 0, 0],
    5: [18, 2, 15, 2, 16],
    6: [24, 4, 19, 0, 0],
    7: [18, 2, 14, 4, 15],
    8: [22, 4, 18, 2, 19],
  },
  H: {
    1: [17, 1, 9, 0, 0],
    2: [28, 1, 16, 0, 0],
    3: [22, 2, 13, 0, 0],
    4: [16, 4, 9, 0, 0],
    5: [22, 2, 11, 2, 12],
    6: [28, 4, 15, 0, 0],
    7: [26, 4, 13, 1, 14],
    8: [26, 4, 14, 2, 15],
  },
};

/** Alignment pattern centre coordinates per version (empty for v1). */
const ALIGN: Record<number, readonly number[]> = {
  1: [],
  2: [6, 18],
  3: [6, 22],
  4: [6, 26],
  5: [6, 30],
  6: [6, 34],
  7: [6, 22, 38],
  8: [6, 24, 42],
};

/** 2-bit format indicator per EC level (spec Table 25). */
const FORMAT_BITS: Record<EcLevel, number> = { L: 1, M: 0, Q: 3, H: 2 };

// ---------------------------------------------------------------------------
// GF(256) arithmetic for Reed–Solomon (primitive polynomial 0x11D)
// ---------------------------------------------------------------------------

function buildGfTables(): { exp: Uint8Array; log: Uint8Array } {
  const exp = new Uint8Array(512); // doubled so exp[i + 255] === exp[i] (no wraparound)
  const log = new Uint8Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) {
    exp[i] = x;
    log[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d; // reduce modulo the primitive polynomial
  }
  for (let i = 255; i < 512; i++) exp[i] = exp[i - 255];
  return { exp, log };
}

const GF = buildGfTables();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF.exp[GF.log[a] + GF.log[b]];
}

/** Generator polynomial ∏(x − α^i), coefficients high→low, length degree+1. */
const genCache = new Map<number, Uint8Array>();
function rsGenerator(degree: number): Uint8Array {
  const cached = genCache.get(degree);
  if (cached) return cached;
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j]; // multiply by x
      next[j + 1] ^= gfMul(poly[j], GF.exp[i]); // …and by α^i
    }
    poly = next;
  }
  genCache.set(degree, poly);
  return poly;
}

/** Polynomial division remainder — the `ecLen` error-correction codewords. */
function rsEncode(data: Uint8Array, ecLen: number): Uint8Array {
  const gen = rsGenerator(ecLen);
  const buf = new Uint8Array(data.length + ecLen);
  buf.set(data);
  for (let i = 0; i < data.length; i++) {
    const factor = buf[i];
    if (factor === 0) continue;
    // gen[0] === 1, so buf[i] is zeroed by the first term.
    for (let j = 0; j < gen.length; j++) buf[i + j] ^= gfMul(gen[j], factor);
  }
  return buf.slice(data.length);
}

// ---------------------------------------------------------------------------
// Bit stream helpers
// ---------------------------------------------------------------------------

/** Simple MSB-first bit accumulator (QR data streams are read MSB first). */
class BitBuffer {
  private bits: number[] = [];

  get length(): number {
    return this.bits.length;
  }

  push(value: number, count: number): void {
    for (let i = count - 1; i >= 0; i--) this.bits.push((value >>> i) & 1);
  }

  toBytes(): Uint8Array {
    const out = new Uint8Array(Math.ceil(this.bits.length / 8));
    for (let i = 0; i < this.bits.length; i++) {
      if (this.bits[i]) out[i >> 3] |= 0x80 >>> (i & 7);
    }
    return out;
  }
}

function dataCodewordCount(level: EcLevel, version: number): number {
  const [, g1, d1, g2, d2] = EC_TABLE[level][version];
  return g1 * d1 + g2 * d2;
}

function chooseVersion(byteLength: number, level: EcLevel): number {
  for (let v = 1; v <= 8; v++) {
    // 4-bit mode + 8-bit count + 8 bits/byte must fit the data codewords.
    if (4 + 8 + 8 * byteLength <= 8 * dataCodewordCount(level, v)) return v;
  }
  throw new Error(
    `Text is too long for a version 1–8 QR code at level ${level} ` +
      `(${byteLength} bytes, max ${MAX_BYTE_LENGTH}). Shorten the text or pick a lower EC level.`,
  );
}

// ---------------------------------------------------------------------------
// Matrix construction
// ---------------------------------------------------------------------------

interface Scaffold {
  size: number;
  modules: boolean[][];
  isFunction: boolean[][];
}

function setFn(s: Scaffold, x: number, y: number, dark: boolean): void {
  s.modules[y][x] = dark;
  s.isFunction[y][x] = true;
}

function drawFinder(s: Scaffold, x0: number, y0: number): void {
  for (let dy = -1; dy <= 7; dy++) {
    for (let dx = -1; dx <= 7; dx++) {
      const x = x0 + dx;
      const y = y0 + dy;
      if (x < 0 || y < 0 || x >= s.size || y >= s.size) continue;
      const inner = dx >= 0 && dx <= 6 && dy >= 0 && dy <= 6;
      let dark = false;
      if (inner) {
        // 7×7 ring + 3×3 centre: dark when on the border of the 7×7 or in the middle.
        const edge = dx === 0 || dx === 6 || dy === 0 || dy === 6;
        const centre = dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4;
        dark = edge || centre;
      }
      setFn(s, x, y, dark);
    }
  }
}

function drawAlignment(s: Scaffold, cx: number, cy: number): void {
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const dist = Math.max(Math.abs(dx), Math.abs(dy));
      setFn(s, cx + dx, cy + dy, dist !== 1); // dark ring + dark centre, light ring between
    }
  }
}

/** Build the scaffold: all function modules placed, data areas left light. */
function buildScaffold(version: number, size: number): Scaffold {
  const modules: boolean[][] = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const isFunction: boolean[][] = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const s: Scaffold = { size, modules, isFunction };

  // Finder patterns + 1-module light separators (drawn as part of the loop).
  drawFinder(s, 0, 0);
  drawFinder(s, size - 7, 0);
  drawFinder(s, 0, size - 7);

  // Timing patterns (row/column 6), already partly covered by finders.
  for (let i = 8; i < size - 8; i++) {
    setFn(s, i, 6, i % 2 === 0);
    setFn(s, 6, i, i % 2 === 0);
  }

  // Alignment patterns — skip the three that would overlap the finders.
  const centres = ALIGN[version];
  for (const cy of centres) {
    for (const cx of centres) {
      const nearFinder =
        (cx <= 8 && cy <= 8) || (cx <= 8 && cy >= size - 9) || (cx >= size - 9 && cy <= 8);
      if (nearFinder) continue;
      drawAlignment(s, cx, cy);
    }
  }

  // Reserve format-info areas (both copies) — values written after masking.
  for (let i = 0; i <= 5; i++) setFn(s, 8, i, false);
  setFn(s, 8, 7, false);
  setFn(s, 8, 8, false);
  setFn(s, 7, 8, false);
  for (let i = 9; i < 15; i++) setFn(s, 14 - i, 8, false);
  for (let i = 0; i < 8; i++) setFn(s, size - 1 - i, 8, false);
  for (let i = 8; i < 15; i++) setFn(s, 8, size - 15 + i, false);
  setFn(s, 8, size - 8, true); // always-dark module

  // Version info blocks (v7+) — values written later.
  if (version >= 7) {
    for (let i = 0; i < 18; i++) {
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      setFn(s, a, b, false);
      setFn(s, b, a, false);
    }
  }

  return s;
}

/** Place interleaved codeword bits in the zig-zag order (spec §7.7.3). */
function drawCodewords(s: Scaffold, data: Uint8Array): void {
  const { size, modules, isFunction } = s;
  let i = 0;
  const totalBits = data.length * 8;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5; // skip the vertical timing column
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vert : vert;
        if (!isFunction[y][x] && i < totalBits) {
          modules[y][x] = ((data[i >> 3] >>> (7 - (i & 7))) & 1) === 1;
          i++;
        }
      }
    }
  }
}

/** Format info: 5 data bits (2 EC + 3 mask) + 10 BCH bits, XOR 0x5412. */
function formatBits(level: EcLevel, mask: number): number {
  const data = (FORMAT_BITS[level] << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  return ((data << 10) | rem) ^ 0x5412;
}

function getBit(value: number, i: number): boolean {
  return ((value >>> i) & 1) === 1;
}

function drawFormat(s: Scaffold, level: EcLevel, mask: number): void {
  const bits = formatBits(level, mask);
  const { size } = s;
  // Copy 1 (around the top-left finder).
  for (let i = 0; i <= 5; i++) setFn(s, 8, i, getBit(bits, i));
  setFn(s, 8, 7, getBit(bits, 6));
  setFn(s, 8, 8, getBit(bits, 7));
  setFn(s, 7, 8, getBit(bits, 8));
  for (let i = 9; i < 15; i++) setFn(s, 14 - i, 8, getBit(bits, i));
  // Copy 2 (right column + bottom row of row/column 8).
  for (let i = 0; i < 8; i++) setFn(s, size - 1 - i, 8, getBit(bits, i));
  for (let i = 8; i < 15; i++) setFn(s, 8, size - 15 + i, getBit(bits, i));
}

/** Version info: 6 data bits (version) + 12 BCH bits (generator 0x1F25). */
function drawVersion(s: Scaffold, version: number): void {
  if (version < 7) return;
  let rem = version;
  for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
  const bits = (version << 12) | rem;
  const { size } = s;
  for (let i = 0; i < 18; i++) {
    const bit = getBit(bits, i);
    const a = size - 11 + (i % 3);
    const b = Math.floor(i / 3);
    setFn(s, a, b, bit);
    setFn(s, b, a, bit);
  }
}

function applyMask(s: Scaffold, mask: number): void {
  const { size, modules, isFunction } = s;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (isFunction[y][x]) continue;
      let invert: boolean;
      switch (mask) {
        case 0:
          invert = (x + y) % 2 === 0;
          break;
        case 1:
          invert = y % 2 === 0;
          break;
        case 2:
          invert = x % 3 === 0;
          break;
        case 3:
          invert = (x + y) % 3 === 0;
          break;
        case 4:
          invert = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
          break;
        case 5:
          invert = ((x * y) % 2) + ((x * y) % 3) === 0;
          break;
        case 6:
          invert = (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
          break;
        default:
          invert = (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
      }
      if (invert) modules[y][x] = !modules[y][x];
    }
  }
}

/**
 * Penalty score (spec §8.8.2). Rule 3 uses the straightforward 11-module
 * window check (10111010000 / 00001011101) — an equivalent simplification
 * of the ratio rule that only affects mask optimality, never decodability.
 */
function penalty(modules: boolean[][]): number {
  const size = modules.length;
  let score = 0;

  const scanLine = (get: (i: number) => boolean): void => {
    // Rule 1: runs of ≥5 same-coloured modules.
    let run = 1;
    for (let i = 1; i <= size; i++) {
      if (i < size && get(i) === get(i - 1)) {
        run++;
        if (run === 5) score += 3;
        else if (run > 5) score += 1;
      } else {
        run = 1;
      }
    }
    // Rule 3: finder-like 11-module patterns.
    for (let i = 0; i + 10 < size; i++) {
      const w = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((k) => get(i + k));
      const dark = (k: number): number => (w[k] ? 1 : 0);
      const patA = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
      const patB = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
      let matchA = true;
      let matchB = true;
      for (let k = 0; k < 11; k++) {
        if (dark(k) !== patA[k]) matchA = false;
        if (dark(k) !== patB[k]) matchB = false;
      }
      if (matchA) score += 40;
      if (matchB) score += 40;
    }
  };

  for (let y = 0; y < size; y++) scanLine((x) => modules[y][x]);
  for (let x = 0; x < size; x++) scanLine((y) => modules[y][x]);

  // Rule 2: 2×2 blocks of the same colour.
  for (let y = 0; y < size - 1; y++) {
    for (let x = 0; x < size - 1; x++) {
      const c = modules[y][x];
      if (c === modules[y][x + 1] && c === modules[y + 1][x] && c === modules[y + 1][x + 1]) {
        score += 3;
      }
    }
  }

  // Rule 4: deviation of the dark-module ratio from 50% in 5% steps.
  let dark = 0;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (modules[y][x]) dark++;
  const percent = (dark * 100) / (size * size);
  score += Math.floor(Math.abs(percent - 50) / 5) * 10;

  return score;
}

function cloneModules(s: Scaffold): boolean[][] {
  return s.modules.map((row) => row.slice());
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Encode `text` as a QR matrix. UTF-8 byte mode, versions 1–8 auto-selected
 * (smallest that fits at the requested EC level).
 */
export function encodeQr(text: string, ecLevel: EcLevel = "M"): QrMatrix {
  const bytes = new TextEncoder().encode(text);
  if (bytes.length === 0) throw new Error("Text is empty — enter some text or a URL to encode.");
  if (bytes.length > MAX_BYTE_LENGTH) {
    throw new Error(`Text is too long (${bytes.length} bytes, max ${MAX_BYTE_LENGTH}).`);
  }

  const version = chooseVersion(bytes.length, ecLevel);
  const size = 17 + 4 * version;
  const [ecPerBlock, g1, d1, g2, d2] = EC_TABLE[ecLevel][version];

  // 1. data codewords -------------------------------------------------------
  const stream = new BitBuffer();
  stream.push(0b0100, 4); // byte mode
  stream.push(bytes.length, 8); // character count (8 bits for versions 1–9)
  for (const b of bytes) stream.push(b, 8);

  const totalData = g1 * d1 + g2 * d2;
  const capacityBits = totalData * 8;
  // Terminator: up to four zero bits, then pad to a byte boundary.
  for (let i = 0; i < 4 && stream.length < capacityBits; i++) stream.push(0, 1);
  while (stream.length % 8 !== 0) stream.push(0, 1);
  const dataCodewords = stream.toBytes();
  const padded = new Uint8Array(totalData);
  padded.set(dataCodewords.subarray(0, Math.min(dataCodewords.length, totalData)));
  // Pad codewords alternate 0xEC / 0x11 (spec §7.4.9).
  for (let i = dataCodewords.length; i < totalData; i++) {
    padded[i] = i % 2 === 0 ? 0xec : 0x11;
  }

  // 2. error correction per block ------------------------------------------
  const blocks: { data: Uint8Array; ec: Uint8Array }[] = [];
  let offset = 0;
  for (let i = 0; i < g1; i++) {
    const data = padded.slice(offset, offset + d1);
    offset += d1;
    blocks.push({ data, ec: rsEncode(data, ecPerBlock) });
  }
  for (let i = 0; i < g2; i++) {
    const data = padded.slice(offset, offset + d2);
    offset += d2;
    blocks.push({ data, ec: rsEncode(data, ecPerBlock) });
  }

  // 3. interleave -----------------------------------------------------------
  const interleaved: number[] = [];
  const maxData = Math.max(d1, d2);
  for (let i = 0; i < maxData; i++) {
    for (const b of blocks) if (i < b.data.length) interleaved.push(b.data[i]);
  }
  for (let i = 0; i < ecPerBlock; i++) {
    for (const b of blocks) interleaved.push(b.ec[i]);
  }

  // 4. place + mask ---------------------------------------------------------
  const scaffold = buildScaffold(version, size);
  drawCodewords(scaffold, new Uint8Array(interleaved));

  let best: { mask: number; score: number; modules: boolean[][] } | null = null;
  for (let mask = 0; mask < 8; mask++) {
    const candidate: Scaffold = {
      size: scaffold.size,
      modules: cloneModules(scaffold),
      isFunction: scaffold.isFunction,
    };
    applyMask(candidate, mask);
    drawFormat(candidate, ecLevel, mask);
    drawVersion(candidate, version);
    const score = penalty(candidate.modules);
    if (!best || score < best.score) best = { mask, score, modules: candidate.modules };
  }

  return { version, size, ecLevel, mask: best!.mask, modules: best!.modules };
}

/** Render a matrix to an RGBA buffer (dark = black) — used by tests and previews. */
export function qrToRgba(
  qr: QrMatrix,
  scale = 1,
  quietZone = 4,
): { width: number; height: number; data: Uint8ClampedArray } {
  const width = (qr.size + quietZone * 2) * scale;
  const data = new Uint8ClampedArray(width * width * 4).fill(255);
  for (let y = 0; y < qr.size; y++) {
    for (let x = 0; x < qr.size; x++) {
      if (!qr.modules[y][x]) continue;
      for (let sy = 0; sy < scale; sy++) {
        for (let sx = 0; sx < scale; sx++) {
          const px = (x + quietZone) * scale + sx;
          const py = (y + quietZone) * scale + sy;
          const i = (py * width + px) * 4;
          data[i] = 0;
          data[i + 1] = 0;
          data[i + 2] = 0;
        }
      }
    }
  }
  return { width, height: width, data };
}

/** Serialise a matrix to a standalone SVG document (one rect per dark module). */
export function qrToSvg(qr: QrMatrix, quietZone = 4, moduleSize = 8): string {
  const total = qr.size + quietZone * 2;
  const parts: string[] = [];
  for (let y = 0; y < qr.size; y++) {
    for (let x = 0; x < qr.size; x++) {
      if (qr.modules[y][x]) parts.push(`M${x + quietZone} ${y + quietZone}h1v1h-1z`);
    }
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" ` +
    `width="${total * moduleSize}" height="${total * moduleSize}" shape-rendering="crispEdges">` +
    `<rect width="${total}" height="${total}" fill="#ffffff"/>` +
    `<path fill="#000000" d="${parts.join("")}"/></svg>`
  );
}

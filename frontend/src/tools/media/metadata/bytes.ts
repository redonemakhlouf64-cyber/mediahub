/**
 * Bounded byte readers shared by the container parsers.
 *
 * Every helper returns `undefined` instead of throwing when the read would
 * leave the buffer, so truncated or hostile files degrade into warnings
 * rather than RangeErrors.
 */

export function readU8(b: Uint8Array, off: number): number | undefined {
  return off >= 0 && off < b.length ? b[off] : undefined;
}

export function readU16BE(b: Uint8Array, off: number): number | undefined {
  if (off < 0 || off + 2 > b.length) return undefined;
  return (b[off] << 8) | b[off + 1];
}

export function readU16LE(b: Uint8Array, off: number): number | undefined {
  if (off < 0 || off + 2 > b.length) return undefined;
  return b[off] | (b[off + 1] << 8);
}

export function readU32BE(b: Uint8Array, off: number): number | undefined {
  if (off < 0 || off + 4 > b.length) return undefined;
  return (
    ((b[off] << 24) >>> 0) + (b[off + 1] << 16) + (b[off + 2] << 8) + b[off + 3]
  );
}

export function readU32LE(b: Uint8Array, off: number): number | undefined {
  if (off < 0 || off + 4 > b.length) return undefined;
  return (
    b[off] + (b[off + 1] << 8) + (b[off + 2] << 16) + ((b[off + 3] << 24) >>> 0)
  );
}

/** 64-bit big-endian as a JS number (safe up to 2^53 — plenty for sizes). */
export function readU64BE(b: Uint8Array, off: number): number | undefined {
  const hi = readU32BE(b, off);
  const lo = readU32BE(b, off + 4);
  if (hi === undefined || lo === undefined) return undefined;
  return hi * 0x1_0000_0000 + lo;
}

/** ASCII slice (fourccs etc.); returns what fits inside the buffer. */
export function readAscii(b: Uint8Array, off: number, len: number): string | undefined {
  if (off < 0 || off + len > b.length) return undefined;
  let s = "";
  for (let i = 0; i < len; i++) s += String.fromCharCode(b[off + i]);
  return s;
}

/** Big-endian IEEE-754 float of 4 or 8 bytes. */
export function readFloatBE(b: Uint8Array, off: number, size: number): number | undefined {
  if (size !== 4 && size !== 8) return undefined;
  if (off < 0 || off + size > b.length) return undefined;
  const view = new DataView(b.buffer, b.byteOffset + off, size);
  return size === 4 ? view.getFloat32(0, false) : view.getFloat64(0, false);
}

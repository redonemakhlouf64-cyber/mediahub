/**
 * Locate the raw TIFF/EXIF payload inside a file without parsing it.
 *
 * Supports the two containers that actually carry EXIF in this app's scope:
 *   JPEG — APP1 segment beginning with "Exif\0\0"
 *   PNG  — the eXIf chunk
 *
 * Returns null when there is nothing to find; never throws on malformed
 * input (a truncated segment simply yields null).
 */

export type ExifSource = "jpeg-app1" | "png-eXIf";

export interface LocatedExif {
  /** The bare TIFF blob (starts with "II*\0" or "MM\0*"). */
  tiff: Uint8Array;
  source: ExifSource;
}

function asciiAt(bytes: Uint8Array, offset: number, text: string): boolean {
  if (bytes.length < offset + text.length) return false;
  for (let i = 0; i < text.length; i++) {
    if (bytes[offset + i] !== text.charCodeAt(i)) return false;
  }
  return true;
}

function locateJpeg(bytes: Uint8Array): LocatedExif | null {
  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) return null;
    const marker = bytes[offset + 1];
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
      offset += 2;
      if (marker === 0xd9) return null;
      continue;
    }
    const len = (bytes[offset + 2] << 8) | bytes[offset + 3];
    if (len < 2 || offset + 2 + len > bytes.length) return null;
    const payload = offset + 4;
    if (marker === 0xe1 && asciiAt(bytes, payload, "Exif\0\0")) {
      const start = payload + 6;
      const end = offset + 2 + len;
      if (end <= start) return null;
      return { tiff: bytes.subarray(start, end), source: "jpeg-app1" };
    }
    if (marker === 0xda) return null; // scan data — no more headers
    offset += 2 + len;
  }
  return null;
}

function locatePng(bytes: Uint8Array): LocatedExif | null {
  let offset = 8;
  while (offset + 8 <= bytes.length) {
    const len =
      ((bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3]) >>> 0;
    const total = 12 + len;
    if (offset + total > bytes.length) return null;
    const type = String.fromCharCode(bytes[offset + 4], bytes[offset + 5], bytes[offset + 6], bytes[offset + 7]);
    if (type === "eXIf" && len > 0) {
      return { tiff: bytes.subarray(offset + 8, offset + 8 + len), source: "png-eXIf" };
    }
    if (type === "IEND") return null;
    offset += total;
  }
  return null;
}

/** Find the EXIF TIFF blob in a JPEG or PNG, or null when there is none. */
export function locateExif(bytes: Uint8Array): LocatedExif | null {
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return locateJpeg(bytes);
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return locatePng(bytes);
  }
  return null;
}

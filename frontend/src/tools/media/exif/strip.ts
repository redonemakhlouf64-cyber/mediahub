/**
 * EXIF removal ("clear") for JPEG and PNG.
 *
 * This rewrites the container only — it never re-encodes image data, so the
 * pixels are bit-identical afterwards. Anything we do not explicitly drop is
 * copied through untouched.
 *
 * Honest scope:
 *   JPEG — drops APP1 segments carrying Exif (and optionally XMP). JFIF APP0,
 *          ICC profiles, Photoshop APP13 and the compressed scan itself are
 *          left alone.
 *   PNG  — drops the eXIf chunk (and optionally the XMP tEXt/iTXt key).
 *   Other containers — not supported, callers must say so.
 */

export type StripFormat = "jpeg" | "png";

export interface StripExifResult {
  bytes: Uint8Array;
  format: StripFormat;
  /** Number of segments/chunks removed. */
  removed: number;
  /** Human labels for what was removed, e.g. "APP1 Exif". */
  removedLabels: string[];
  /** True when the file is JPEG/PNG but carried no EXIF to remove. */
  hadExif: boolean;
}

const JPEG_SIG = [0xff, 0xd8];
const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function startsWith(bytes: Uint8Array, sig: number[], offset = 0): boolean {
  if (bytes.length < offset + sig.length) return false;
  for (let i = 0; i < sig.length; i++) if (bytes[offset + i] !== sig[i]) return false;
  return true;
}

function asciiAt(bytes: Uint8Array, offset: number, text: string): boolean {
  if (bytes.length < offset + text.length) return false;
  for (let i = 0; i < text.length; i++) {
    if (bytes[offset + i] !== text.charCodeAt(i)) return false;
  }
  return true;
}

/**
 * Remove Exif (and optionally XMP) APP1 segments from a JPEG.
 * Everything from the SOS marker onwards — the compressed image data — is
 * copied verbatim.
 */
export function stripExifJpeg(bytes: Uint8Array, opts: { includeXmp?: boolean } = {}): StripExifResult {
  if (!startsWith(bytes, JPEG_SIG)) {
    throw new Error("Not a JPEG file (missing SOI marker).");
  }

  const out: number[] = [0xff, 0xd8];
  const removedLabels: string[] = [];
  let removed = 0;
  let hadExif = false;
  let offset = 2;

  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) {
      // Entropy-coded data without a marker we recognise: copy the rest.
      for (let i = offset; i < bytes.length; i++) out.push(bytes[i]);
      offset = bytes.length;
      break;
    }
    const marker = bytes[offset + 1];
    // Standalone markers (no length field).
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
      out.push(0xff, marker);
      offset += 2;
      if (marker === 0xd9) break;
      continue;
    }
    const len = (bytes[offset + 2] << 8) | bytes[offset + 3];
    if (len < 2 || offset + 2 + len > bytes.length) {
      // Truncated segment: copy what is left and stop.
      for (let i = offset; i < bytes.length; i++) out.push(bytes[i]);
      offset = bytes.length;
      break;
    }
    const payload = offset + 4;
    const isExif = marker === 0xe1 && asciiAt(bytes, payload, "Exif\0\0");
    const isXmp = marker === 0xe1 && asciiAt(bytes, payload, "http://ns.adobe.com/xap/1.0/\0");
    if (isExif || (isXmp && opts.includeXmp)) {
      removed += 1;
      hadExif = hadExif || isExif;
      removedLabels.push(isExif ? "APP1 Exif" : "APP1 XMP");
    } else {
      for (let i = offset; i < offset + 2 + len; i++) out.push(bytes[i]);
    }
    offset += 2 + len;
    if (marker === 0xda) {
      // SOS: everything after the header is scan data — copy verbatim.
      for (let i = offset; i < bytes.length; i++) out.push(bytes[i]);
      offset = bytes.length;
      break;
    }
  }

  if (offset < bytes.length) {
    for (let i = offset; i < bytes.length; i++) out.push(bytes[i]);
  }

  return { bytes: new Uint8Array(out), format: "jpeg", removed, removedLabels, hadExif };
}

/**
 * Remove the eXIf chunk (and optionally XMP text) from a PNG.
 * Chunk CRCs of retained chunks are untouched because their data is untouched.
 */
export function stripExifPng(bytes: Uint8Array, opts: { includeXmp?: boolean } = {}): StripExifResult {
  if (!startsWith(bytes, PNG_SIG)) {
    throw new Error("Not a PNG file (bad signature).");
  }

  const out: number[] = [...PNG_SIG];
  const removedLabels: string[] = [];
  let removed = 0;
  let hadExif = false;
  let offset = 8;

  while (offset + 8 <= bytes.length) {
    const len =
      ((bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3]) >>> 0;
    const total = 12 + len;
    if (offset + total > bytes.length) break;
    const type = String.fromCharCode(bytes[offset + 4], bytes[offset + 5], bytes[offset + 6], bytes[offset + 7]);
    const dataStart = offset + 8;
    const isExifChunk = type === "eXIf";
    const isXmpText =
      opts.includeXmp &&
      type === "tEXt" &&
      asciiAt(bytes, dataStart, "XML:com.adobe.xmp\0");
    const isXmpItxt = opts.includeXmp && type === "iTXt" && asciiAt(bytes, dataStart, "XML:com.adobe.xmp\0");
    if (isExifChunk || isXmpText || isXmpItxt) {
      removed += 1;
      hadExif = hadExif || isExifChunk;
      removedLabels.push(`chunk ${type}`);
    } else {
      for (let i = offset; i < offset + total; i++) out.push(bytes[i]);
    }
    offset += total;
    if (type === "IEND") break;
  }

  if (offset < bytes.length) {
    for (let i = offset; i < bytes.length; i++) out.push(bytes[i]);
  }

  return { bytes: new Uint8Array(out), format: "png", removed, removedLabels, hadExif };
}

/** Strip EXIF from a file we have already sniffed. Throws for other formats. */
export function stripExif(bytes: Uint8Array, opts: { includeXmp?: boolean } = {}): StripExifResult {
  if (startsWith(bytes, JPEG_SIG)) return stripExifJpeg(bytes, opts);
  if (startsWith(bytes, PNG_SIG)) return stripExifPng(bytes, opts);
  throw new Error(
    "EXIF removal is only implemented for JPEG and PNG files. " +
      "Other containers keep their metadata untouched.",
  );
}

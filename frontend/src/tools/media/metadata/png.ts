/**
 * PNG chunk parser: IHDR (dimensions, bit depth, colour type, interlace),
 * tEXt/iTXt text chunks, pHYs (pixel density) and the ordered chunk list.
 *
 * CRCs are not verified (this is an inspector, not a validator); truncated
 * files return whatever could be read plus notes.
 */
import { readAscii, readU32BE, readU8 } from "./bytes";

export interface PngTextChunk {
  keyword: string;
  value: string;
  language?: string;
}

export interface PngMetadata {
  format: "PNG";
  width?: number;
  height?: number;
  bitDepth?: number;
  colorType?: number;
  colorTypeName?: string;
  interlaced?: boolean;
  /** Pixels per unit (pHYs); `unit` is "m" or "unknown". */
  pixelsPerUnitX?: number;
  pixelsPerUnitY?: number;
  unit?: "m" | "unknown";
  text: PngTextChunk[];
  chunks: Array<{ type: string; length: number }>;
  notes: string[];
}

const COLOR_TYPES: Record<number, string> = {
  0: "greyscale",
  2: "truecolour",
  3: "indexed",
  4: "greyscale + alpha",
  6: "truecolour + alpha",
};

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Decode a Latin-1 string (PNG tEXt payloads). */
function latin1(b: Uint8Array, start: number, end: number): string {
  let s = "";
  for (let i = start; i < end; i++) s += String.fromCharCode(b[i]);
  return s;
}

function decodeUtf8(b: Uint8Array): string {
  try {
    return new TextDecoder("utf-8").decode(b);
  } catch {
    return latin1(b, 0, b.length);
  }
}

export function parsePng(bytes: Uint8Array): PngMetadata {
  if (bytes.length < 8 || PNG_SIGNATURE.some((v, i) => bytes[i] !== v)) {
    throw new Error("Not a PNG file (missing PNG signature).");
  }

  const notes: string[] = [];
  const meta: PngMetadata = { format: "PNG", text: [], chunks: [], notes };

  let pos = 8;
  let sawIhdr = false;
  while (pos + 8 <= bytes.length) {
    const length = readU32BE(bytes, pos);
    const type = readAscii(bytes, pos + 4, 4);
    if (length === undefined || type === undefined || !/^[A-Za-z]{4}$/.test(type)) {
      notes.push(`Stopped at offset ${pos}: unreadable chunk header.`);
      break;
    }
    const dataStart = pos + 8;
    if (dataStart + length + 4 > bytes.length) {
      notes.push(`Chunk "${type}" at offset ${pos} is truncated (${length} bytes declared).`);
    }
    const dataEnd = Math.min(dataStart + length, bytes.length);
    meta.chunks.push({ type, length });

    switch (type) {
      case "IHDR": {
        sawIhdr = true;
        meta.width = readU32BE(bytes, dataStart);
        meta.height = readU32BE(bytes, dataStart + 4);
        meta.bitDepth = readU8(bytes, dataStart + 8);
        meta.colorType = readU8(bytes, dataStart + 9);
        meta.interlaced = readU8(bytes, dataStart + 12) === 1;
        if (meta.colorType !== undefined) {
          meta.colorTypeName = COLOR_TYPES[meta.colorType] ?? `unknown (${meta.colorType})`;
        }
        if (meta.width === undefined || meta.height === undefined) {
          notes.push("IHDR is truncated.");
        }
        break;
      }
      case "tEXt": {
        const nul = indexOf(bytes, dataStart, dataEnd, 0);
        if (nul < 0) {
          notes.push("tEXt chunk has no keyword separator.");
        } else {
          meta.text.push({
            keyword: latin1(bytes, dataStart, nul),
            value: latin1(bytes, nul + 1, dataEnd),
          });
        }
        break;
      }
      case "iTXt": {
        // keyword \0 compFlag compMethod lang \0 translatedKeyword \0 text
        const nul1 = indexOf(bytes, dataStart, dataEnd, 0);
        if (nul1 < 0 || nul1 + 3 > dataEnd) {
          notes.push("iTXt chunk is malformed.");
          break;
        }
        const compressed = bytes[nul1 + 1] === 1;
        const langStart = nul1 + 3;
        const nul2 = indexOf(bytes, langStart, dataEnd, 0);
        if (nul2 < 0) {
          notes.push("iTXt chunk is missing the language tag.");
          break;
        }
        const nul3 = indexOf(bytes, nul2 + 1, dataEnd, 0);
        if (nul3 < 0) {
          notes.push("iTXt chunk is missing the translated keyword.");
          break;
        }
        if (compressed) {
          notes.push(`iTXt "${latin1(bytes, dataStart, nul1)}" is compressed — skipped (no inflate).`);
          break;
        }
        meta.text.push({
          keyword: latin1(bytes, dataStart, nul1),
          language: latin1(bytes, langStart, nul2),
          value: decodeUtf8(bytes.subarray(nul3 + 1, dataEnd)),
        });
        break;
      }
      case "zTXt": {
        const nul = indexOf(bytes, dataStart, dataEnd, 0);
        const kw = nul < 0 ? "(unknown)" : latin1(bytes, dataStart, nul);
        notes.push(`zTXt "${kw}" is compressed — skipped (no inflate).`);
        break;
      }
      case "pHYs": {
        meta.pixelsPerUnitX = readU32BE(bytes, dataStart);
        meta.pixelsPerUnitY = readU32BE(bytes, dataStart + 4);
        meta.unit = readU8(bytes, dataStart + 8) === 1 ? "m" : "unknown";
        break;
      }
      case "IEND":
        pos = bytes.length; // done
        break;
      default:
        break;
    }

    if (type === "IEND") break;
    if (dataStart + length + 4 <= bytes.length) pos = dataStart + length + 4;
    else {
      pos = bytes.length; // truncated tail
      break;
    }
  }

  if (!sawIhdr) throw new Error("PNG is missing its IHDR chunk (not a PNG or truncated).");
  if (meta.chunks.length > 0 && meta.chunks[meta.chunks.length - 1].type !== "IEND") {
    notes.push("IEND chunk missing — file is truncated.");
  }
  return meta;
}

function indexOf(b: Uint8Array, start: number, end: number, value: number): number {
  for (let i = start; i < end; i++) if (b[i] === value) return i;
  return -1;
}

/**
 * JPEG segment walker: APPn segments (JFIF/Exif/XMP presence), dimensions
 * from the SOF markers, the COM comment and the ordered marker list.
 *
 * Stops at SOS (the entropy-coded image data is not parsed); a missing
 * EOI on a truncated file becomes a note rather than an error.
 */
import { readAscii, readU16BE, readU8 } from "./bytes";

export interface JpegSegment {
  marker: string; // e.g. "APP0", "SOF0", "COM"
  offset: number;
  length: number; // payload length (excluding the 2 length bytes)
}

export interface JpegMetadata {
  format: "JPEG";
  width?: number;
  height?: number;
  precision?: number;
  components?: number;
  progressive: boolean;
  jfif?: { version: string; densityUnit: number; xDensity: number; yDensity: number };
  exifPresent: boolean;
  xmpPresent: boolean;
  comment?: string;
  segments: JpegSegment[];
  truncated: boolean;
  notes: string[];
}

const SOF_MARKERS = new Set([
  0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7,
  0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
]);

const MARKER_NAMES: Record<number, string> = {
  0xc0: "SOF0", 0xc1: "SOF1", 0xc2: "SOF2", 0xc3: "SOF3",
  0xc4: "DHT", 0xc5: "SOF5", 0xc6: "SOF6", 0xc7: "SOF7",
  0xc8: "JPG", 0xc9: "SOF9", 0xca: "SOF10", 0xcb: "SOF11",
  0xcc: "DAC", 0xcd: "SOF13", 0xce: "SOF14", 0xcf: "SOF15",
  0xdb: "DQT", 0xdd: "DRI", 0xda: "SOS",
  0xd9: "EOI", 0xd8: "SOI", 0xfe: "COM",
};

export function parseJpeg(bytes: Uint8Array): JpegMetadata {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    throw new Error("Not a JPEG file (missing SOI marker).");
  }

  const notes: string[] = [];
  const meta: JpegMetadata = {
    format: "JPEG",
    progressive: false,
    exifPresent: false,
    xmpPresent: false,
    segments: [],
    truncated: false,
    notes,
  };

  let pos = 2;
  let reachedSos = false;

  while (pos < bytes.length) {
    if (bytes[pos] !== 0xff) {
      // Fill bytes are allowed between segments; anything else is corruption.
      notes.push(`Unexpected byte 0x${bytes[pos].toString(16)} at offset ${pos}.`);
      meta.truncated = true;
      break;
    }
    let marker = bytes[pos + 1];
    let markerPos = pos;
    while (marker === 0xff && pos + 2 < bytes.length) {
      pos++;
      marker = bytes[pos + 1];
      markerPos = pos;
    }
    if (marker === undefined || marker === 0xd8) {
      pos = markerPos + 2;
      continue;
    }
    if (marker === 0xd9) {
      meta.segments.push({ marker: "EOI", offset: markerPos, length: 0 });
      pos = markerPos + 2;
      break;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      // Standalone markers (TEM, RSTn) carry no payload.
      pos = markerPos + 2;
      continue;
    }
    if (markerPos + 4 > bytes.length) {
      notes.push("Truncated marker at end of file.");
      meta.truncated = true;
      break;
    }
    const length = readU16BE(bytes, markerPos + 2);
    if (length === undefined || length < 2) {
      notes.push(`Invalid segment length at offset ${markerPos}.`);
      meta.truncated = true;
      break;
    }
    const payloadStart = markerPos + 4;
    const payloadEnd = markerPos + 2 + length;
    const clipped = payloadEnd > bytes.length;
    const safeEnd = Math.min(payloadEnd, bytes.length);
    const name = MARKER_NAMES[marker] ?? (marker >= 0xe0 && marker <= 0xef ? `APP${marker - 0xe0}` : `0x${marker.toString(16)}`);
    meta.segments.push({ marker: name, offset: markerPos, length: Math.max(0, safeEnd - payloadStart) });

    if (clipped) {
      notes.push(`Segment ${name} at offset ${markerPos} is truncated.`);
      meta.truncated = true;
      break;
    }

    if (SOF_MARKERS.has(marker)) {
      meta.precision = readU8(bytes, payloadStart);
      meta.height = readU16BE(bytes, payloadStart + 1);
      meta.width = readU16BE(bytes, payloadStart + 3);
      meta.components = readU8(bytes, payloadStart + 5);
      meta.progressive = marker === 0xc2 || marker === 0xc9 || marker === 0xca || marker === 0xcd;
      if (meta.width === undefined || meta.height === undefined) {
        notes.push("SOF segment is too short to hold dimensions.");
      }
    } else if (marker === 0xe0 && readAscii(bytes, payloadStart, 5) === "JFIF\0") {
      const version = `${readU8(bytes, payloadStart + 5)}.${readU8(bytes, payloadStart + 6)}`;
      meta.jfif = {
        version,
        densityUnit: readU8(bytes, payloadStart + 7) ?? 0,
        xDensity: readU16BE(bytes, payloadStart + 8) ?? 0,
        yDensity: readU16BE(bytes, payloadStart + 10) ?? 0,
      };
    } else if (marker === 0xe1) {
      if (readAscii(bytes, payloadStart, 6) === "Exif\0\0") meta.exifPresent = true;
      else if (readAscii(bytes, payloadStart, 29) === "http://ns.adobe.com/xap/1.0/\0") meta.xmpPresent = true;
    } else if (marker === 0xfe) {
      let end = payloadStart;
      while (end < safeEnd && bytes[end] !== 0) end++;
      const text = latin1(bytes, payloadStart, end).trim();
      if (text) meta.comment = text;
    } else if (marker === 0xda) {
      reachedSos = true;
      break; // entropy-coded data follows — not parsed
    }

    pos = payloadEnd;
  }

  if (!reachedSos) {
    notes.push("No SOS marker — the file may be truncated before image data.");
    meta.truncated = true;
  } else {
    const eoiAt = lastEoi(bytes);
    if (eoiAt < 0) {
      notes.push("No EOI marker — image data is truncated.");
      meta.truncated = true;
    } else {
      meta.segments.push({ marker: "EOI", offset: eoiAt, length: 0 });
    }
  }
  if (meta.width === undefined) notes.push("No SOF marker found — dimensions unknown.");
  return meta;
}

/** Offset of the trailing FF D9 end-of-image marker, or -1. */
function lastEoi(bytes: Uint8Array): number {
  for (let i = bytes.length - 2; i >= 2; i--) {
    if (bytes[i] === 0xff && bytes[i + 1] === 0xd9) return i;
  }
  return -1;
}

function latin1(b: Uint8Array, start: number, end: number): string {
  let s = "";
  for (let i = start; i < end; i++) s += String.fromCharCode(b[i]);
  return s;
}

/**
 * WebM / Matroska (EBML) metadata parser — deliberately minimal.
 *
 * Reads the EBML header (doctype + doc version), then walks the Segment's
 * Info and Tracks elements for timecode scale, duration, track types and
 * codec IDs. Anything that cannot be walked safely (unknown element sizes,
 * truncated buffers) is reported via `partial: true` + notes instead of
 * being guessed at.
 */
import { readAscii, readFloatBE } from "./bytes";

export interface WebmTrack {
  type?: number;
  typeName?: string;
  codecId?: string;
  width?: number;
  height?: number;
  sampleRate?: number;
  channels?: number;
}

export interface WebmMetadata {
  format: "WebM" | "Matroska";
  doctype: string;
  ebmlVersion?: number;
  ebmlReadVersion?: number;
  docTypeVersion?: number;
  docTypeReadVersion?: number;
  timecodeScaleNs?: number;
  durationSec?: number;
  tracks: WebmTrack[];
  /** True when the parse stopped early (unknown sizes / truncation). */
  partial: boolean;
  notes: string[];
}

interface EbmlElement {
  id: number;
  dataStart: number;
  dataEnd: number;
  unknownSize: boolean;
}

/** Big-endian EBML unsigned integer (1–8 bytes). */
function readUint(b: Uint8Array, start: number, end: number): number | undefined {
  if (end <= start || end - start > 8) return undefined;
  let v = 0;
  for (let i = start; i < end; i++) v = v * 256 + b[i];
  return v;
}

/**
 * Read an EBML variable-length integer at `off`.
 * `keepMarker` keeps the length marker bits (element IDs); sizes drop them.
 */
function readVint(
  b: Uint8Array,
  off: number,
  keepMarker: boolean,
): { value: number; length: number; allOnes: boolean } | null {
  if (off < 0 || off >= b.length) return null;
  const first = b[off];
  if (first === 0) return null; // leading zero → invalid length
  let length = 0;
  for (let i = 0; i < 8; i++) {
    if ((first & (0x80 >> i)) !== 0) {
      length = i + 1;
      break;
    }
  }
  if (length === 0 || off + length > b.length) return null;

  if (keepMarker) {
    let value = first;
    for (let i = 1; i < length; i++) value = value * 256 + b[off + i];
    return { value, length, allOnes: false };
  }

  const dataMask = 0x7f >> (length - 1);
  let value = first & dataMask;
  let allOnes = value === dataMask;
  for (let i = 1; i < length; i++) {
    value = value * 256 + b[off + i];
    if (b[off + i] !== 0xff) allOnes = false;
  }
  if (length === 1 && (first & 0x7f) !== 0x7f) allOnes = false;
  return { value, length, allOnes };
}

function readElement(b: Uint8Array, off: number, limit: number): EbmlElement | null {
  const id = readVint(b, off, true);
  if (!id) return null;
  const size = readVint(b, off + id.length, false);
  if (!size) return null;
  const dataStart = off + id.length + size.length;
  if (dataStart > limit) return null;
  const dataEnd = size.allOnes ? limit : dataStart + size.value;
  if (!size.allOnes && dataEnd > limit) return null;
  return { id: id.value, dataStart, dataEnd, unknownSize: size.allOnes };
}

const TRACK_TYPE_NAMES: Record<number, string> = {
  1: "video",
  2: "audio",
  17: "subtitle",
  18: "button",
};

export function parseWebm(bytes: Uint8Array): WebmMetadata {
  if (bytes.length < 4 || bytes[0] !== 0x1a || bytes[1] !== 0x45 || bytes[2] !== 0xdf || bytes[3] !== 0xa3) {
    throw new Error("Not a WebM/Matroska file (missing EBML header).");
  }

  const notes: string[] = [];
  const meta: WebmMetadata = {
    format: "Matroska",
    doctype: "unknown",
    tracks: [],
    partial: false,
    notes,
  };

  const header = readElement(bytes, 0, bytes.length);
  if (!header || header.id !== 0x1a45dfa3) {
    throw new Error("Not a WebM/Matroska file (malformed EBML header).");
  }

  // --- EBML header children ---------------------------------------------
  let pos = header.dataStart;
  while (pos < header.dataEnd) {
    const el = readElement(bytes, pos, header.dataEnd);
    if (!el) break;
    switch (el.id) {
      case 0x4286: meta.ebmlVersion = readUint(bytes, el.dataStart, el.dataEnd); break;
      case 0x42f7: meta.ebmlReadVersion = readUint(bytes, el.dataStart, el.dataEnd); break;
      case 0x4282: {
        const doc = readAscii(bytes, el.dataStart, el.dataEnd - el.dataStart);
        if (doc) meta.doctype = doc;
        break;
      }
      case 0x4287: meta.docTypeVersion = readUint(bytes, el.dataStart, el.dataEnd); break;
      case 0x4285: meta.docTypeReadVersion = readUint(bytes, el.dataStart, el.dataEnd); break;
      default: break; // unknown header element — skip by size
    }
    pos = el.dataEnd;
  }

  if (meta.doctype === "unknown") {
    meta.partial = true;
    notes.push("EBML header has no DocType.");
  } else if (meta.doctype === "webm") {
    meta.format = "WebM";
  } else {
    meta.format = "Matroska";
  }

  // --- Segment ------------------------------------------------------------
  const segment = readElement(bytes, header.dataEnd, bytes.length);
  if (!segment || segment.id !== 0x18538067) {
    meta.partial = true;
    notes.push("No Segment element after the EBML header.");
    return meta;
  }
  if (segment.unknownSize) {
    meta.partial = true;
    notes.push("Segment uses an unknown size (streamed file) — walking until end of buffer.");
  }

  let scale = 1_000_000; // default timecode scale: 1 ms
  let durationUnits: number | undefined;

  const segEnd = segment.dataEnd;
  pos = segment.dataStart;
  while (pos < segEnd) {
    const el = readElement(bytes, pos, segEnd);
    if (!el) {
      meta.partial = true;
      notes.push(`Stopped at offset ${pos}: unreadable Segment child.`);
      break;
    }
    if (el.unknownSize && el.id !== 0x1549a966 && el.id !== 0x1654ae6b) {
      meta.partial = true;
      notes.push(`Unknown-size element 0x${el.id.toString(16)} — stopped walking.`);
      break;
    }

    if (el.id === 0x1549a966) {
      // Info
      let ip = el.dataStart;
      while (ip < el.dataEnd) {
        const child = readElement(bytes, ip, el.dataEnd);
        if (!child) break;
        if (child.id === 0x2ad7b1) {
          const v = readUint(bytes, child.dataStart, child.dataEnd);
          if (v !== undefined) scale = v;
        } else if (child.id === 0x4489) {
          durationUnits = readFloatBE(bytes, child.dataStart, child.dataEnd - child.dataStart);
        }
        ip = child.dataEnd;
      }
    } else if (el.id === 0x1654ae6b) {
      // Tracks
      let tp = el.dataStart;
      while (tp < el.dataEnd) {
        const child = readElement(bytes, tp, el.dataEnd);
        if (!child) break;
        if (child.id === 0xae) meta.tracks.push(parseTrackEntry(bytes, child));
        tp = child.dataEnd;
      }
    }

    if (el.unknownSize) break; // cannot find the next sibling
    pos = el.dataEnd;
  }

  meta.timecodeScaleNs = scale;
  if (durationUnits !== undefined) meta.durationSec = (durationUnits * scale) / 1e9;
  if (durationUnits === undefined && !meta.partial) {
    notes.push("No Duration element in Segment Info.");
  }
  return meta;
}

function parseTrackEntry(b: Uint8Array, el: EbmlElement): WebmTrack {
  const track: WebmTrack = {};
  let pos = el.dataStart;
  while (pos < el.dataEnd) {
    const child = readElement(b, pos, el.dataEnd);
    if (!child) break;
    switch (child.id) {
      case 0x83: {
        const v = readUint(b, child.dataStart, child.dataEnd);
        if (v !== undefined) {
          track.type = v;
          track.typeName = TRACK_TYPE_NAMES[v] ?? `type ${v}`;
        }
        break;
      }
      case 0x86:
        track.codecId = readAscii(b, child.dataStart, child.dataEnd - child.dataStart) ?? undefined;
        break;
      case 0xe0: parseVideoElement(b, child, track); break;
      case 0xe1: parseAudioElement(b, child, track); break;
      default: break;
    }
    pos = child.dataEnd;
  }
  return track;
}

function parseVideoElement(b: Uint8Array, el: EbmlElement, track: WebmTrack): void {
  let pos = el.dataStart;
  while (pos < el.dataEnd) {
    const child = readElement(b, pos, el.dataEnd);
    if (!child) break;
    if (child.id === 0xb0) track.width = readUint(b, child.dataStart, child.dataEnd);
    else if (child.id === 0xba) track.height = readUint(b, child.dataStart, child.dataEnd);
    pos = child.dataEnd;
  }
}

function parseAudioElement(b: Uint8Array, el: EbmlElement, track: WebmTrack): void {
  let pos = el.dataStart;
  while (pos < el.dataEnd) {
    const child = readElement(b, pos, el.dataEnd);
    if (!child) break;
    if (child.id === 0xb5) {
      track.sampleRate = readFloatBE(b, child.dataStart, child.dataEnd - child.dataStart);
    } else if (child.id === 0x9f) {
      track.channels = readUint(b, child.dataStart, child.dataEnd);
    }
    pos = child.dataEnd;
  }
}

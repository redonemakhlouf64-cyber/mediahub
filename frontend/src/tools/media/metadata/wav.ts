/**
 * WAV/RIFF parser: fmt chunk (sample rate, channels, bit depth), data
 * chunk size, LIST/INFO metadata tags and the ordered chunk list.
 *
 * RIFF chunk sizes are little-endian and odd-sized chunks are padded to an
 * even boundary; sizes that run past the buffer are clamped with a note.
 */
import { readAscii, readU32LE, readU16LE } from "./bytes";

export interface WavMetadata {
  format: "WAV";
  audioFormat?: number;
  audioFormatName?: string;
  channels?: number;
  sampleRate?: number;
  byteRate?: number;
  blockAlign?: number;
  bitsPerSample?: number;
  dataSize?: number;
  /** Duration derived from data size ÷ byte rate (when available). */
  durationSec?: number;
  /** LIST/INFO tags: INAM title, IART artist, ICMT comment… */
  info: Record<string, string>;
  chunks: string[];
  notes: string[];
}

const FORMAT_NAMES: Record<number, string> = {
  0x0001: "PCM (uncompressed)",
  0x0003: "IEEE float",
  0x0006: "A-law",
  0x0007: "µ-law",
  0xfffe: "WAVE_FORMAT_EXTENSIBLE",
};

/** Human labels for the common RIFF INFO fourccs. */
const INFO_LABELS: Record<string, string> = {
  INAM: "Title",
  IART: "Artist",
  IPRD: "Product",
  ICMT: "Comment",
  ICRD: "Date created",
  IENG: "Engineer",
  IGNR: "Genre",
  IKEY: "Keywords",
  ISFT: "Software",
  ISRC: "Source",
  ITRC: "Track number",
  ICOP: "Copyright",
};

export function parseWav(bytes: Uint8Array): WavMetadata {
  if (bytes.length < 12 || readAscii(bytes, 0, 4) !== "RIFF") {
    throw new Error("Not a RIFF/WAVE file (missing RIFF header).");
  }
  const wave = readAscii(bytes, 8, 4);
  if (wave !== "WAVE") {
    throw new Error(`Not a WAV file (RIFF form type is "${wave ?? "?"}").`);
  }

  const notes: string[] = [];
  const meta: WavMetadata = { format: "WAV", info: {}, chunks: [], notes };

  const riffSize = readU32LE(bytes, 4);
  if (riffSize !== undefined && riffSize + 8 > bytes.length) {
    notes.push(`RIFF size declares ${riffSize} bytes but only ${bytes.length - 8} are present.`);
  }

  let pos = 12;
  while (pos + 8 <= bytes.length) {
    const id = readAscii(bytes, pos, 4);
    const size = readU32LE(bytes, pos + 4);
    if (id === undefined || size === undefined) break;
    const dataStart = pos + 8;
    let dataEnd = dataStart + size;
    if (dataEnd > bytes.length) {
      notes.push(`Chunk "${id}" declares ${size} bytes but the file ends early — clamped.`);
      dataEnd = bytes.length;
    }

    meta.chunks.push(id);

    if (id === "fmt ") {
      meta.audioFormat = readU16LE(bytes, dataStart);
      meta.channels = readU16LE(bytes, dataStart + 2);
      meta.sampleRate = readU32LE(bytes, dataStart + 4);
      meta.byteRate = readU32LE(bytes, dataStart + 8);
      meta.blockAlign = readU16LE(bytes, dataStart + 12);
      meta.bitsPerSample = readU16LE(bytes, dataStart + 14);
      if (meta.audioFormat === undefined) {
        notes.push("fmt chunk is truncated.");
      } else if (meta.audioFormat === 0xfffe && size >= 40) {
        meta.audioFormatName = `${FORMAT_NAMES[0xfffe]} (subformat GUID follows)`;
        notes.push("WAVE_FORMAT_EXTENSIBLE — sub-format GUID not decoded.");
      } else {
        meta.audioFormatName =
          FORMAT_NAMES[meta.audioFormat] ?? `unknown (0x${meta.audioFormat.toString(16)})`;
      }
    } else if (id === "data") {
      meta.dataSize = Math.max(0, size);
      if (meta.byteRate && meta.byteRate > 0) {
        meta.durationSec = meta.dataSize / meta.byteRate;
      }
    } else if (id === "LIST") {
      const listType = readAscii(bytes, dataStart, 4);
      if (listType === "INFO") {
        let p = dataStart + 4;
        while (p + 8 <= dataEnd) {
          const tag = readAscii(bytes, p, 4);
          const tagSize = readU32LE(bytes, p + 4);
          if (!tag || tagSize === undefined) break;
          const textStart = p + 8;
          const textEnd = Math.min(textStart + tagSize, dataEnd);
          if (textEnd < textStart) break;
          const label = INFO_LABELS[tag] ?? tag;
          meta.info[label] = latin1(bytes, textStart, textEnd).replace(/\0+$/, "").trim();
          p = textStart + tagSize + (tagSize % 2); // chunks are word-aligned
        }
      } else {
        notes.push(`LIST sub-type "${listType ?? "?"}" is not decoded.`);
      }
    }

    if (dataEnd + (size % 2) <= pos) break; // no forward progress
    pos = dataEnd + (size % 2);
  }

  if (meta.chunks.length === 0) notes.push("No chunks after the RIFF header.");
  if (meta.dataSize === undefined) notes.push("No data chunk found.");
  return meta;
}

function latin1(b: Uint8Array, start: number, end: number): string {
  let s = "";
  for (let i = start; i < end; i++) s += String.fromCharCode(b[i]);
  return s;
}

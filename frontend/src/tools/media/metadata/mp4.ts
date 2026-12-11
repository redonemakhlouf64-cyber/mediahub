/**
 * MP4/MOV (ISO BMFF) metadata parser.
 *
 * Walks the top-level atoms (`ftyp`, `moov`, …) and drills into `moov`
 * for the movie header (duration, creation date), each `trak` (track id,
 * dimensions from `tkhd`, handler type, codec from `stsd`) and the media
 * header (`mdhd` — per-track duration). Every read is bounds-checked, so
 * truncated files come back as partial results with notes instead of
 * throwing.
 */
import {
  readAscii,
  readU16BE,
  readU32BE,
  readU64BE,
  readU8,
} from "./bytes";

export interface Mp4Track {
  id?: number;
  kind: "video" | "audio" | "subtitle" | "unknown";
  /** Raw codec fourcc, e.g. "avc1". */
  codec: string;
  /** Human-readable codec name (fourcc itself when unknown). */
  codecName: string;
  width?: number;
  height?: number;
  sampleRate?: number;
  channels?: number;
  durationSec?: number;
}

export interface Mp4Metadata {
  format: "MP4" | "MOV";
  majorBrand?: string;
  minorVersion?: number;
  compatibleBrands: string[];
  durationSec?: number;
  timescale?: number;
  /** ISO-8601 creation date derived from the 1904-based mvhd timestamp. */
  creationDate?: string;
  tracks: Mp4Track[];
  topLevel: string[];
  notes: string[];
}

const HANDLER_KIND: Record<string, Mp4Track["kind"]> = {
  vide: "video",
  soun: "audio",
  text: "subtitle",
  sbtl: "subtitle",
  subt: "subtitle",
  meta: "unknown",
  hint: "unknown",
};

const CODEC_NAMES: Record<string, string> = {
  avc1: "H.264 / AVC",
  avc3: "H.264 / AVC (parameter sets in-band)",
  hvc1: "H.265 / HEVC",
  hev1: "H.265 / HEVC (parameter sets in-band)",
  av01: "AV1",
  vp09: "VP9",
  vp08: "VP8",
  mp4v: "MPEG-4 Visual",
  mp4a: "MPEG-4 audio (AAC/ALAC/…)",
  "ac-3": "Dolby Digital (AC-3)",
  "ec-3": "Dolby Digital Plus (E-AC-3)",
  "ac-4": "Dolby AC-4",
  alac: "Apple Lossless (ALAC)",
  ".mp3": "MPEG audio layer III",
  opus: "Opus",
  fLaC: "FLAC",
  tx3g: "Timed text (3GPP)",
  text: "Text (QuickTime)",
  mp3s: "MPEG audio",
  enca: "Encrypted audio",
  encv: "Encrypted video",
  raw: "Raw PCM",
  in24: "24-bit integer PCM",
  fl32: "32-bit float PCM",
  lpcm: "Linear PCM (QuickTime)",
};

/** ISO BMFF boxes we accept as evidence of an MP4/MOV container. */
const KNOWN_TOP_LEVEL = new Set([
  "ftyp", "styp", "moov", "mdat", "free", "skip", "wide", "pnot", "pdin",
  "meta", "moof", "mfra", "sidx", "ssix", "uuid", "junk",
]);

interface Box {
  type: string;
  payload: number;
  end: number;
}

function readBoxes(
  b: Uint8Array,
  start: number,
  end: number,
  notes: string[],
  depth = 0,
): Box[] {
  const out: Box[] = [];
  if (depth > 6) return out;
  let pos = start;
  while (pos + 8 <= end) {
    let size = readU32BE(b, pos);
    const type = readAscii(b, pos + 4, 4);
    if (size === undefined || type === undefined) break;
    if (!/^[\x20-\x7e]{4}$/.test(type)) {
      notes.push(`Stopped atom walk at offset ${pos}: unreadable box type.`);
      break;
    }
    let header = 8;
    if (size === 1) {
      const large = readU64BE(b, pos + 8);
      if (large === undefined) {
        notes.push(`Truncated 64-bit "${type}" atom header at offset ${pos}.`);
        break;
      }
      size = large;
      header = 16;
    } else if (size === 0) {
      size = end - pos; // box runs to the end of its container
    }
    if (size < header) {
      notes.push(`Invalid size ${size} for "${type}" atom at offset ${pos}.`);
      break;
    }
    const boxEnd = Math.min(pos + size, end);
    if (pos + size > end) {
      notes.push(`Atom "${type}" at offset ${pos} is truncated (declared ${size} bytes).`);
    }
    out.push({ type, payload: pos + header, end: boxEnd });
    if (boxEnd <= pos) break;
    pos = boxEnd;
  }
  return out;
}

function first(boxes: Box[], type: string): Box | undefined {
  return boxes.find((x) => x.type === type);
}

/** Seconds since 1904-01-01 → ISO string (undefined when implausible). */
function creationToIso(creation: number | undefined): string | undefined {
  if (creation === undefined || creation === 0 || creation === 0xffffffff) return undefined;
  const ms = (creation - 2082844800) * 1000;
  if (!Number.isFinite(ms)) return undefined;
  const d = new Date(ms);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}

export function parseMp4(bytes: Uint8Array): Mp4Metadata {
  const notes: string[] = [];
  const topLevel = readBoxes(bytes, 0, bytes.length, notes);
  if (topLevel.length === 0) throw new Error("Not an MP4/MOV file (no readable top-level atoms).");
  if (!topLevel.some((box) => KNOWN_TOP_LEVEL.has(box.type))) {
    throw new Error(
      `Not an MP4/MOV file (first atom is "${topLevel[0].type}").`,
    );
  }

  const meta: Mp4Metadata = {
    format: "MP4",
    compatibleBrands: [],
    tracks: [],
    topLevel: topLevel.map((x) => x.type),
    notes,
  };

  const ftyp = first(topLevel, "ftyp");
  if (ftyp) {
    meta.majorBrand = readAscii(bytes, ftyp.payload, 4);
    meta.minorVersion = readU32BE(bytes, ftyp.payload + 4);
    for (let off = ftyp.payload + 8; off + 4 <= ftyp.end; off += 4) {
      const brand = readAscii(bytes, off, 4);
      if (brand) meta.compatibleBrands.push(brand);
    }
    if (meta.majorBrand === "qt  ") meta.format = "MOV";
  }

  let movieTimescale: number | undefined;
  const moov = first(topLevel, "moov");
  if (!moov) {
    notes.push("No moov atom found — container headers only (fragmented/streaming file?).");
    return meta;
  }

  const moovBoxes = readBoxes(bytes, moov.payload, moov.end, notes, 1);

  const mvhd = first(moovBoxes, "mvhd");
  if (mvhd) {
    const version = readU8(bytes, mvhd.payload);
    if (version === undefined) {
      notes.push("mvhd is truncated.");
    } else if (version === 1) {
      const creation = readU64BE(bytes, mvhd.payload + 4);
      movieTimescale = readU32BE(bytes, mvhd.payload + 20);
      const duration = readU64BE(bytes, mvhd.payload + 24);
      meta.creationDate = creationToIso(creation);
      meta.timescale = movieTimescale;
      if (movieTimescale && duration !== undefined) meta.durationSec = duration / movieTimescale;
    } else {
      const creation = readU32BE(bytes, mvhd.payload + 4);
      movieTimescale = readU32BE(bytes, mvhd.payload + 12);
      const duration = readU32BE(bytes, mvhd.payload + 16);
      meta.creationDate = creationToIso(creation);
      meta.timescale = movieTimescale;
      if (movieTimescale && duration !== undefined) meta.durationSec = duration / movieTimescale;
    }
    if (meta.durationSec === undefined) notes.push("mvhd duration could not be read.");
  } else {
    notes.push("No mvhd atom — duration unknown.");
  }

  for (const trak of moovBoxes.filter((x) => x.type === "trak")) {
    meta.tracks.push(parseTrak(bytes, trak, movieTimescale, notes));
  }
  if (meta.tracks.length === 0) notes.push("No trak atoms found in moov.");

  return meta;
}

function parseTrak(
  b: Uint8Array,
  trak: Box,
  movieTimescale: number | undefined,
  notes: string[],
): Mp4Track {
  const boxes = readBoxes(b, trak.payload, trak.end, notes, 2);
  const track: Mp4Track = { kind: "unknown", codec: "----", codecName: "unknown" };

  const tkhd = first(boxes, "tkhd");
  if (tkhd) {
    const version = readU8(b, tkhd.payload);
    // version 0: creation(4) mod(4) id(4) res(4) duration(4) … layer … matrix … w h
    // version 1: creation(8) mod(8) id(4) res(4) duration(8) …
    track.id = version === 1
      ? readU32BE(b, tkhd.payload + 20)
      : readU32BE(b, tkhd.payload + 12);
    const duration = version === 1
      ? readU64BE(b, tkhd.payload + 28)
      : readU32BE(b, tkhd.payload + 20);
    if (movieTimescale && duration !== undefined) track.durationSec = duration / movieTimescale;
    // width/height are the last two 16.16 fixed-point fields of tkhd
    const wOff = version === 1 ? tkhd.payload + 88 : tkhd.payload + 76;
    const w = readU32BE(b, wOff);
    const h = readU32BE(b, wOff + 4);
    if (w !== undefined && w > 0) track.width = Math.round(w / 65536);
    if (h !== undefined && h > 0) track.height = Math.round(h / 65536);
  }

  const mdia = first(boxes, "mdia");
  if (mdia) {
    const mdiaBoxes = readBoxes(b, mdia.payload, mdia.end, notes, 3);

    const hdlr = first(mdiaBoxes, "hdlr");
    if (hdlr) {
      const handler = readAscii(b, hdlr.payload + 8, 4);
      if (handler) track.kind = HANDLER_KIND[handler] ?? "unknown";
    }

    const mdhd = first(mdiaBoxes, "mdhd");
    if (mdhd) {
      const version = readU8(b, mdhd.payload);
      const timescale = version === 1
        ? readU32BE(b, mdhd.payload + 20)
        : readU32BE(b, mdhd.payload + 12);
      const duration = version === 1
        ? readU64BE(b, mdhd.payload + 24)
        : readU32BE(b, mdhd.payload + 16);
      if (timescale && duration !== undefined) track.durationSec = duration / timescale;
    }

    const minf = first(mdiaBoxes, "minf");
    const stbl = minf ? first(readBoxes(b, minf.payload, minf.end, notes, 4), "stbl") : undefined;
    if (stbl) {
      const stsd = first(readBoxes(b, stbl.payload, stbl.end, notes, 5), "stsd");
      if (stsd) {
        const entryCount = readU32BE(b, stsd.payload + 4);
        const pos = stsd.payload + 8;
        if (entryCount === undefined || entryCount < 1) {
          notes.push("stsd has no sample entries.");
        } else {
          const size = readU32BE(b, pos);
          const codec = readAscii(b, pos + 4, 4);
          if (size === undefined || codec === undefined || size < 8 || pos + size > stsd.end) {
            notes.push("stsd sample entry is truncated.");
          } else {
            track.codec = codec;
            track.codecName = CODEC_NAMES[codec] ?? `${codec} (unrecognised fourcc)`;
            const payload = pos + 8;
            if (track.kind === "video") {
              const w = readU16BE(b, payload + 24);
              const h = readU16BE(b, payload + 26);
              if (w) track.width = w;
              if (h) track.height = h;
            } else if (track.kind === "audio") {
              track.channels = readU16BE(b, payload + 16);
              const rate = readU32BE(b, payload + 24);
              if (rate !== undefined) track.sampleRate = rate >>> 16;
            }
          }
        }
      } else {
        notes.push("No stsd sample description — codec unknown.");
      }
    }
  }

  return track;
}

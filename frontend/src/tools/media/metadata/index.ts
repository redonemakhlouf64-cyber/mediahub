/**
 * Metadata inspector — format detection + dispatch to the pure parsers.
 *
 * Each parser (mp4, webm, png, jpeg, wav) is a standalone module with its
 * own structured result type; this module sniffs the magic bytes, picks the
 * parser and turns the result into display rows for the tool UI.
 */
import { readAscii } from "./bytes";
import { parseMp4, type Mp4Metadata } from "./mp4";
import { parseWebm, type WebmMetadata } from "./webm";
import { parsePng, type PngMetadata } from "./png";
import { parseJpeg, type JpegMetadata } from "./jpeg";
import { parseWav, type WavMetadata } from "./wav";

export type { Mp4Metadata, WebmMetadata, PngMetadata, JpegMetadata, WavMetadata };
export { parseMp4, parseWebm, parsePng, parseJpeg, parseWav };

export type MediaKind = "video" | "image" | "audio" | "unknown";

export interface InfoRow {
  label: string;
  value: string;
}

export interface Inspection {
  /** e.g. "MP4 / MOV", "WebM / Matroska", "PNG", "JPEG", "WAV". */
  format: string;
  kind: MediaKind;
  rows: InfoRow[];
  notes: string[];
}

export type DetectedFormat = "mp4" | "webm" | "png" | "jpeg" | "wav";

/** Sniff the container by magic bytes; null when unrecognised. */
export function detectFormat(bytes: Uint8Array): DetectedFormat | null {
  if (bytes.length >= 8) {
    const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    if (sig.every((v, i) => bytes[i] === v)) return "png";
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "jpeg";
  }
  if (
    bytes.length >= 12 &&
    readAscii(bytes, 0, 4) === "RIFF" &&
    readAscii(bytes, 8, 4) === "WAVE"
  ) {
    return "wav";
  }
  if (bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
    return "webm";
  }
  if (bytes.length >= 12) {
    const box = readAscii(bytes, 4, 4);
    if (box && ["ftyp", "styp", "moov", "mdat", "free", "skip", "wide"].includes(box)) {
      return "mp4";
    }
  }
  return null;
}

function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KiB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MiB`;
}

function fmtDuration(sec: number | undefined): string {
  if (sec === undefined || !Number.isFinite(sec)) return "unknown";
  if (sec >= 60) {
    const m = Math.floor(sec / 60);
    const s = sec - m * 60;
    return `${m}m ${s.toFixed(1)}s (${sec.toFixed(3)} s)`;
  }
  return `${sec.toFixed(3)} s`;
}

function rowsOf(pairs: Array<[string, string | number | undefined]>): InfoRow[] {
  const rows: InfoRow[] = [];
  for (const [label, value] of pairs) {
    if (value === undefined || value === "") continue;
    rows.push({ label, value: String(value) });
  }
  return rows;
}

/** Parse a media file into display rows. Throws on unrecognised formats. */
export function inspectMedia(bytes: Uint8Array, fileName?: string): Inspection {
  const format = detectFormat(bytes);
  if (!format) {
    const name = fileName ? `"${fileName}"` : "this file";
    throw new Error(
      `Unrecognised or unsupported container for ${name}. Supported here: MP4/MOV, WebM/Matroska, PNG, JPEG and WAV.`,
    );
  }

  switch (format) {
    case "mp4": {
      const meta = parseMp4(bytes);
      return {
        format: meta.format === "MOV" ? "QuickTime (MOV)" : "MP4 (ISO BMFF)",
        kind: meta.tracks.some((t) => t.kind === "video")
          ? "video"
          : meta.tracks.every((t) => t.kind === "audio") && meta.tracks.length > 0
            ? "audio"
            : "video",
        rows: mp4Rows(meta),
        notes: meta.notes,
      };
    }
    case "webm": {
      const meta = parseWebm(bytes);
      return {
        format: meta.format === "WebM" ? "WebM" : `Matroska (doctype: ${meta.doctype})`,
        kind: meta.tracks.some((t) => t.type === 1)
          ? "video"
          : meta.tracks.some((t) => t.type === 2)
            ? "audio"
            : "unknown",
        rows: webmRows(meta),
        notes: meta.notes,
      };
    }
    case "png": {
      const meta = parsePng(bytes);
      return { format: "PNG", kind: "image", rows: pngRows(meta), notes: meta.notes };
    }
    case "jpeg": {
      const meta = parseJpeg(bytes);
      return { format: "JPEG", kind: "image", rows: jpegRows(meta), notes: meta.notes };
    }
    case "wav": {
      const meta = parseWav(bytes);
      return { format: "WAV (RIFF)", kind: "audio", rows: wavRows(meta), notes: meta.notes };
    }
  }
}

function mp4Rows(meta: Mp4Metadata): InfoRow[] {
  const rows = rowsOf([
    ["Container", meta.format],
    ["Major brand", meta.majorBrand ? `${meta.majorBrand} (v${meta.minorVersion ?? "?"})` : undefined],
    ["Compatible brands", meta.compatibleBrands.length ? meta.compatibleBrands.join(", ") : undefined],
    ["Duration", fmtDuration(meta.durationSec)],
    ["Movie timescale", meta.timescale ? `${meta.timescale} units/s` : undefined],
    ["Created", meta.creationDate],
    ["Top-level atoms", meta.topLevel.join(", ")],
  ]);
  for (const [i, t] of meta.tracks.entries()) {
    const parts = [t.codecName];
    if (t.kind === "video" && t.width && t.height) parts.push(`${t.width}×${t.height}`);
    if (t.kind === "audio") {
      if (t.sampleRate) parts.push(`${t.sampleRate} Hz`);
      if (t.channels) parts.push(`${t.channels} ch`);
    }
    if (t.durationSec !== undefined) parts.push(fmtDuration(t.durationSec));
    rows.push({
      label: `${t.kind[0].toUpperCase()}${t.kind.slice(1)} track ${t.id ?? i + 1}`,
      value: parts.join(" · "),
    });
  }
  return rows;
}

const TRACK_TYPE_LABEL: Record<number, string> = { 1: "Video", 2: "Audio", 17: "Subtitle" };

function webmRows(meta: WebmMetadata): InfoRow[] {
  const rows = rowsOf([
    ["Container", meta.format],
    ["DocType", `${meta.doctype} (v${meta.docTypeVersion ?? "?"}, read v${meta.docTypeReadVersion ?? "?"})`],
    ["EBML version", meta.ebmlVersion !== undefined ? `${meta.ebmlVersion} (read ${meta.ebmlReadVersion ?? "?"})` : undefined],
    ["Duration", fmtDuration(meta.durationSec)],
    ["Timecode scale", meta.timecodeScaleNs !== undefined ? `${meta.timecodeScaleNs} ns` : undefined],
    ["Parse depth", meta.partial ? "partial — see notes" : "complete"],
  ]);
  for (const [i, t] of meta.tracks.entries()) {
    const label = TRACK_TYPE_LABEL[t.type ?? 0] ?? `Track ${i + 1}`;
    const parts = [t.codecId ?? "unknown codec"];
    if (t.width && t.height) parts.push(`${t.width}×${t.height}`);
    if (t.sampleRate) parts.push(`${Math.round(t.sampleRate)} Hz`);
    if (t.channels) parts.push(`${t.channels} ch`);
    rows.push({ label: `${label} ${i + 1}`, value: parts.join(" · ") });
  }
  return rows;
}

function pngRows(meta: PngMetadata): InfoRow[] {
  const rows = rowsOf([
    ["Dimensions", meta.width && meta.height ? `${meta.width} × ${meta.height} px` : undefined],
    ["Bit depth", meta.bitDepth ? `${meta.bitDepth}-bit` : undefined],
    ["Colour type", meta.colorTypeName],
    ["Interlaced", meta.interlaced === undefined ? undefined : meta.interlaced ? "Yes (Adam7)" : "No"],
    [
      "Pixel density",
      meta.pixelsPerUnitX
        ? `${meta.pixelsPerUnitX} × ${meta.pixelsPerUnitY ?? meta.pixelsPerUnitX} px/${
            meta.unit === "m" ? "m" : "unit"
          }`
        : undefined,
    ],
    ["Chunks", meta.chunks.map((c) => `${c.type} (${c.length})`).join(", ")],
  ]);
  for (const t of meta.text) {
    rows.push({ label: `Text · ${t.keyword}`, value: t.value });
  }
  return rows;
}

function jpegRows(meta: JpegMetadata): InfoRow[] {
  const rows = rowsOf([
    ["Dimensions", meta.width && meta.height ? `${meta.width} × ${meta.height} px` : undefined],
    ["Sample precision", meta.precision ? `${meta.precision}-bit` : undefined],
    ["Components", meta.components],
    ["Encoding", meta.progressive ? "Progressive" : "Baseline (sequential)"],
    [
      "JFIF",
      meta.jfif
        ? `v${meta.jfif.version} · ${meta.jfif.xDensity}×${meta.jfif.yDensity} dpi (unit ${meta.jfif.densityUnit})`
        : "absent",
    ],
    ["Exif", meta.exifPresent ? "present — open the EXIF Viewer tool for details" : "absent"],
    ["XMP", meta.xmpPresent ? "present" : "absent"],
    ["Comment (COM)", meta.comment],
    [
      "Segments",
      meta.segments.map((s) => `${s.marker}(${s.length})`).join(" · "),
    ],
  ]);
  if (meta.truncated) rows.push({ label: "Integrity", value: "truncated / incomplete" });
  return rows;
}

function wavRows(meta: WavMetadata): InfoRow[] {
  const rows = rowsOf([
    ["Encoding", meta.audioFormatName],
    ["Channels", meta.channels],
    ["Sample rate", meta.sampleRate ? `${meta.sampleRate} Hz` : undefined],
    ["Bit depth", meta.bitsPerSample ? `${meta.bitsPerSample}-bit` : undefined],
    ["Byte rate", meta.byteRate ? `${fmtBytes(meta.byteRate)}/s` : undefined],
    ["Block align", meta.blockAlign ? `${meta.blockAlign} bytes` : undefined],
    ["Data size", meta.dataSize !== undefined ? `${fmtBytes(meta.dataSize)}` : undefined],
    ["Duration", fmtDuration(meta.durationSec)],
    ["Chunks", meta.chunks.join(", ")],
  ]);
  for (const [label, value] of Object.entries(meta.info)) {
    rows.push({ label: `Info · ${label}`, value });
  }
  return rows;
}

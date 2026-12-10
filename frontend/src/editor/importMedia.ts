/**
 * Media import for the video editor: validation → probe → MediaAsset.
 * Uses the shared upload infrastructure (magic-byte sniffing, quota, safe
 * filenames) so the editor inherits the same defence-in-depth as uploads.
 */

import { probeMedia, safeFilename, validateFile } from "../lib/upload";
import type { MediaAsset } from "./model/types";

export interface ImportResult {
  assets: MediaAsset[];
  errors: string[];
}

const MIME_BY_EXT: Record<string, string> = {
  mp4: "video/mp4",
  m4v: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  mkv: "video/x-matroska",
  ogv: "video/ogg",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  ogg: "audio/ogg",
  m4a: "audio/mp4",
  aac: "audio/aac",
  flac: "audio/flac",
  opus: "audio/opus",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
  bmp: "image/bmp",
  svg: "image/svg+xml",
};

function guessMime(name: string): string {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  return MIME_BY_EXT[ext] ?? "application/octet-stream";
}

/** Validate + probe a list of files into editor assets (object URLs kept). */
export async function importMediaFiles(files: FileList | File[]): Promise<ImportResult> {
  const assets: MediaAsset[] = [];
  const errors: string[] = [];
  for (const file of Array.from(files)) {
    const verdict = await validateFile(file);
    if (!verdict.ok) {
      errors.push(`${file.name}: ${verdict.error}`);
      continue;
    }
    const kind =
      verdict.kind === "video" || verdict.kind === "audio" || verdict.kind === "image"
        ? verdict.kind
        : null;
    if (!kind) {
      errors.push(`${file.name}: unsupported media type.`);
      continue;
    }
    const meta = await probeMedia(file, kind);
    assets.push({
      id: crypto.randomUUID(),
      name: safeFilename(file.name),
      kind,
      mimeType: file.type || guessMime(file.name),
      duration: meta && "durationSec" in meta ? (meta.durationSec ?? 0) : 0,
      width: meta && "width" in meta ? (meta.width ?? 0) : 0,
      height: meta && "height" in meta ? (meta.height ?? 0) : 0,
      size: file.size,
      url: URL.createObjectURL(file),
    });
  }
  return { assets, errors };
}

/** Re-link an offline asset (restored from a saved project) to a fresh file. */
export async function relinkAsset(
  asset: MediaAsset,
  file: File,
): Promise<{ ok: true; asset: MediaAsset } | { ok: false; error: string }> {
  const verdict = await validateFile(file);
  if (!verdict.ok) return { ok: false, error: verdict.error };
  if (verdict.kind !== asset.kind) {
    return {
      ok: false,
      error: `Expected a ${asset.kind} file, got ${verdict.kind}.`,
    };
  }
  const meta = await probeMedia(file, verdict.kind);
  if (asset.url.startsWith("blob:")) URL.revokeObjectURL(asset.url);
  return {
    ok: true,
    asset: {
      ...asset,
      name: asset.name || safeFilename(file.name),
      mimeType: file.type || asset.mimeType,
      duration: meta && "durationSec" in meta ? (meta.durationSec ?? 0) : asset.duration,
      width: meta && "width" in meta ? (meta.width ?? 0) : asset.width,
      height: meta && "height" in meta ? (meta.height ?? 0) : asset.height,
      size: file.size,
      url: URL.createObjectURL(file),
    },
  };
}

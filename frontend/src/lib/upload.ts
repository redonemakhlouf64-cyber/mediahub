import type { MediaFile, UploadRecord } from "../types";
import { getQuota } from "./storage";

/**
 * Local upload manager.
 *
 * Files never leave the device: they are validated, probed for media
 * metadata and kept as object URLs. Validation is defence-in-depth —
 * MIME sniffing from magic bytes, filename sanitising, size limits.
 */

const VIDEO = ["video/mp4", "video/webm", "video/quicktime", "video/x-matroska", "video/x-msvideo"];
const AUDIO = ["audio/mpeg", "audio/wav", "audio/ogg", "audio/webm", "audio/flac", "audio/aac", "audio/mp4"];
const IMAGE = ["image/png", "image/jpeg", "image/webp", "image/gif", "image/svg+xml", "image/avif", "image/bmp"];
const DOCS = ["application/pdf"];

export function kindOf(mime: string): MediaFile["kind"] {
  if (VIDEO.includes(mime)) return "video";
  if (AUDIO.includes(mime)) return "audio";
  if (IMAGE.includes(mime)) return "image";
  if (DOCS.includes(mime)) return "document";
  return "unknown";
}

/** Strip directory traversal and control characters from a filename. */
export function safeFilename(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "file";
  const cleaned = base
    // eslint-disable-next-line no-control-regex -- control chars are illegal in filenames/text
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/^\.+/, "")
    .replace(/[<>:"|?*]/g, "_")
    .trim();
  return (cleaned || "file").slice(0, 180);
}

/** Read the first bytes of a file, with a FileReader fallback for older engines. */
async function readHead(file: File, length = 16): Promise<Uint8Array> {
  const slice = file.slice(0, length);
  if (typeof slice.arrayBuffer === "function") {
    return new Uint8Array(await slice.arrayBuffer());
  }
  return new Promise<Uint8Array>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error ?? new Error("read failed"));
    reader.readAsArrayBuffer(slice);
  });
}

/** Magic-byte sniffing for the common containers we accept. */
export async function sniffKind(file: File): Promise<MediaFile["kind"] | null> {
  const head = await readHead(file);
  const ascii = (start: number, end: number) =>
    String.fromCharCode(...head.subarray(start, Math.min(end, head.length)));
  if (head[0] === 0x49 && head[1] === 0x44 && head[2] === 0x33) return "audio"; // ID3
  if (head[0] === 0xff && (head[1] & 0xe0) === 0xe0) return "audio"; // mpeg/aac frame sync
  if (ascii(0, 4) === "OggS") return "audio";
  if (ascii(0, 4) === "fLaC") return "audio";
  if (ascii(4, 8) === "ftyp") return "video"; // mp4/mov family
  if (head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3) return "video"; // webm/mkv
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WAVE") return "audio";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image";
  if (head[0] === 0x89 && ascii(1, 4) === "PNG") return "image";
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return "image";
  if (ascii(0, 4) === "%PDF") return "document";
  if (ascii(0, 4) === "GIF8") return "image";
  return null;
}

export interface ValidationOk {
  ok: true;
  kind: MediaFile["kind"];
}
export interface ValidationErr {
  ok: false;
  error: string;
}

export async function validateFile(file: File): Promise<ValidationOk | ValidationErr> {
  const quota = getQuota();
  if (file.size === 0) return { ok: false, error: "File is empty." };
  if (file.size > quota.maxFileBytes) {
    return {
      ok: false,
      error: `File exceeds the ${formatBytes(quota.maxFileBytes)} limit (adjustable in Settings).`,
    };
  }
  const sniffed = await sniffKind(file);
  const declared = kindOf(file.type);
  if (sniffed && declared !== "unknown" && sniffed !== declared) {
    // e.g. a ".mp4" that is actually an image — reject mismatched content
    return {
      ok: false,
      error: `File content (${sniffed}) does not match its declared type (${file.type || "unknown"}).`,
    };
  }
  const kind = sniffed ?? (declared !== "unknown" ? declared : "unknown");
  if (kind === "unknown") {
    return { ok: false, error: `Unsupported file type: ${file.type || "unknown"}.` };
  }
  return { ok: true, kind };
}

export function formatBytes(n: number): string {
  if (!Number.isFinite(n) || n < 0) return "—";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let v = n;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v >= 10 || i === 0 ? Math.round(v) : v.toFixed(1)} ${units[i]}`;
}

/** Probe natural dimensions / duration using native decoders. */
export async function probeMedia(file: File, kind: MediaFile["kind"]): Promise<MediaFile["meta"] | undefined> {
  const url = URL.createObjectURL(file);
  try {
    if (kind === "image") {
      const img = new Image();
      img.src = url;
      await img.decode();
      return { width: img.naturalWidth, height: img.naturalHeight };
    }
    if (kind === "video") {
      const v = document.createElement("video");
      v.preload = "metadata";
      v.src = url;
      await new Promise<void>((resolve, reject) => {
        v.onloadedmetadata = () => resolve();
        v.onerror = () => reject(new Error("decode failed"));
      });
      return { width: v.videoWidth, height: v.videoHeight, durationSec: v.duration };
    }
    if (kind === "audio") {
      const a = document.createElement("audio");
      a.preload = "metadata";
      a.src = url;
      await new Promise<void>((resolve, reject) => {
        a.onloadedmetadata = () => resolve();
        a.onerror = () => reject(new Error("decode failed"));
      });
      return { durationSec: a.duration };
    }
    return undefined;
  } catch {
    return undefined;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export type UploadListener = (records: UploadRecord[]) => void;

export class UploadManager {
  private records: UploadRecord[] = [];
  private listeners = new Set<UploadListener>();

  get list(): UploadRecord[] {
    return this.records;
  }

  subscribe(fn: UploadListener): () => void {
    this.listeners.add(fn);
    fn(this.records);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    const snapshot = [...this.records];
    this.listeners.forEach((l) => l(snapshot));
  }

  /** Validate + register files. Returns the records added. */
  async add(files: FileList | File[]): Promise<UploadRecord[]> {
    const added: UploadRecord[] = [];
    for (const file of Array.from(files)) {
      const v = await validateFile(file);
      const id = crypto.randomUUID();
      if (!v.ok) {
        const rec: UploadRecord = {
          file: {
            id,
            name: safeFilename(file.name),
            size: file.size,
            type: file.type,
            lastModified: file.lastModified,
            kind: "unknown",
          },
          progress: 0,
          state: "failed",
          error: v.error,
          startedAt: Date.now(),
          finishedAt: Date.now(),
        };
        this.records = [rec, ...this.records];
        added.push(rec);
        continue;
      }
      const rec: UploadRecord = {
        file: {
          id,
          name: safeFilename(file.name),
          size: file.size,
          type: file.type,
          lastModified: file.lastModified,
          kind: v.kind,
          previewUrl: URL.createObjectURL(file),
        },
        progress: 0,
        state: "queued",
        startedAt: Date.now(),
      };
      this.records = [rec, ...this.records];
      added.push(rec);
      this.emit();

      // Local "upload": validate + probe. Progress is real (stage-based),
      // not simulated — we never fake a percentage.
      void this.ingest(rec, file);
    }
    this.emit();
    return added;
  }

  private async ingest(rec: UploadRecord, file: File) {
    this.patch(rec.file.id, { state: "running", progress: 20 });
    try {
      const meta = await probeMedia(file, rec.file.kind);
      this.patch(rec.file.id, {
        progress: 100,
        state: "completed",
        file: { ...rec.file, meta },
        finishedAt: Date.now(),
      });
    } catch (e) {
      this.patch(rec.file.id, {
        state: "failed",
        error: e instanceof Error ? e.message : "Could not read file.",
        finishedAt: Date.now(),
      });
    }
  }

  patch(id: string, patch: Partial<UploadRecord>): void {
    this.records = this.records.map((r) =>
      r.file.id === id ? { ...r, ...patch } : r,
    );
    this.emit();
  }

  remove(id: string): void {
    const rec = this.records.find((r) => r.file.id === id);
    if (rec?.file.previewUrl) URL.revokeObjectURL(rec.file.previewUrl);
    this.records = this.records.filter((r) => r.file.id !== id);
    this.emit();
  }

  clearFinished(): void {
    this.records
      .filter((r) => r.state === "completed" || r.state === "failed")
      .forEach((r) => r.file.previewUrl && URL.revokeObjectURL(r.file.previewUrl));
    this.records = this.records.filter(
      (r) => r.state !== "completed" && r.state !== "failed",
    );
    this.emit();
  }
}

export const uploads = new UploadManager();

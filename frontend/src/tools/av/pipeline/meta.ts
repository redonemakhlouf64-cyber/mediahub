/**
 * Lightweight metadata probing for the renamer tokens {width} {height}
 * {duration}s — image pixels via Image decode, A/V duration via native
 * media elements. Failures resolve to `undefined` (rendered as 0).
 */

export interface FileMeta {
  width?: number;
  height?: number;
  durationSec?: number;
}

async function probeImage(file: File): Promise<FileMeta> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return { width: img.naturalWidth, height: img.naturalHeight };
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function probeMedia(file: File): Promise<FileMeta> {
  const url = URL.createObjectURL(file);
  const el = document.createElement(file.type.startsWith("audio/") ? "audio" : "video");
  el.preload = "metadata";
  el.src = url;
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error("timeout")), 15000);
      el.onloadedmetadata = () => {
        window.clearTimeout(timer);
        resolve();
      };
      el.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error("decode failed"));
      };
    });
    const meta: FileMeta = { durationSec: Number.isFinite(el.duration) ? el.duration : undefined };
    if (el instanceof HTMLVideoElement) {
      meta.width = el.videoWidth;
      meta.height = el.videoHeight;
    }
    return meta;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Best-effort probe; never throws. */
export async function probeFileMeta(file: File): Promise<FileMeta> {
  try {
    if (file.type.startsWith("image/")) return await probeImage(file);
    if (file.type.startsWith("audio/") || file.type.startsWith("video/")) return await probeMedia(file);
    return {};
  } catch {
    return {};
  }
}

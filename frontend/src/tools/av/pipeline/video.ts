/**
 * Video frame extraction: load, seek and capture via <video> + canvas.
 * Browser-only; every stage reports real progress and honours cancellation.
 */

export interface VideoHandle {
  video: HTMLVideoElement;
  url: string;
  duration: number;
  width: number;
  height: number;
}

/** Load a video file and wait for decodable metadata. */
export async function loadVideo(file: File): Promise<VideoHandle> {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.preload = "auto";
  video.muted = true;
  video.playsInline = true;
  video.src = url;
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(
        () => reject(new Error("Timed out while reading video metadata.")),
        20000,
      );
      video.onloadedmetadata = () => {
        window.clearTimeout(timer);
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(timer);
        reject(
          new Error(
            `“${file.name}” could not be decoded — this browser does not support its codec (${file.type || "unknown container"}).`,
          ),
        );
      };
    });
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
  if (!Number.isFinite(video.duration) || video.duration <= 0) {
    URL.revokeObjectURL(url);
    throw new Error("This video reports an unknown duration, so frame timestamps cannot be computed.");
  }
  if (video.videoWidth === 0 || video.videoHeight === 0) {
    URL.revokeObjectURL(url);
    throw new Error("This file has no decodable video track.");
  }
  return { video, url, duration: video.duration, width: video.videoWidth, height: video.videoHeight };
}

export function releaseVideo(handle: VideoHandle): void {
  handle.video.removeAttribute("src");
  handle.video.load();
  URL.revokeObjectURL(handle.url);
}

/** Seek and resolve once the frame at `time` is presented. */
export function seekTo(video: HTMLVideoElement, time: number): Promise<void> {
  const target = Math.max(0, time);
  if (Math.abs(video.currentTime - target) < 1e-3 && video.readyState >= 2) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("error", onError);
      window.clearTimeout(timer);
    };
    const onSeeked = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error("Seeking failed — the frame could not be decoded."));
    };
    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error("Seeking timed out."));
    }, 10000);
    video.addEventListener("seeked", onSeeked);
    video.addEventListener("error", onError);
    video.currentTime = target;
  });
}

/** Draw the current frame onto a canvas scaled to `width` px (0 = native). */
export function grabFrame(handle: VideoHandle, width = 0): HTMLCanvasElement {
  const w = width > 0 ? Math.min(width, handle.width) : handle.width;
  const h = Math.max(1, Math.round((handle.height * w) / handle.width));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D is not available in this browser.");
  ctx.drawImage(handle.video, 0, 0, w, h);
  return canvas;
}

export interface CapturedFrame {
  timeSec: number;
  canvas: HTMLCanvasElement;
}

/** Sequentially seek+capture a list of timestamps with progress. */
export async function extractFrames(
  handle: VideoHandle,
  times: number[],
  opts: { width?: number } = {},
  onStage: (pct: number, detail: string) => void,
  signal?: AbortSignal,
): Promise<CapturedFrame[]> {
  const out: CapturedFrame[] = [];
  const base = 5;
  const span = 80;
  for (let i = 0; i < times.length; i++) {
    if (signal?.aborted) throw new DOMException("aborted", "AbortError");
    const t = Math.min(times[i], Math.max(0, handle.duration - 0.05));
    await seekTo(handle.video, t);
    out.push({ timeSec: times[i], canvas: grabFrame(handle, opts.width) });
    onStage(base + Math.round((span * (i + 1)) / times.length), `Captured frame ${i + 1} / ${times.length}`);
  }
  return out;
}

/** Evenly spaced timestamps covering [0, duration). */
export function evenlySpacedTimes(duration: number, count: number): number[] {
  const n = Math.max(1, Math.floor(count));
  const out: number[] = [];
  const end = Math.max(0, duration - 0.05);
  for (let i = 0; i < n; i++) out.push(Math.min((duration * i) / n, end));
  return out;
}

/** Every `intervalSec` seconds from 0, clamped to the duration. */
export function intervalTimes(duration: number, intervalSec: number): number[] {
  const step = Math.max(0.1, intervalSec);
  const out: number[] = [];
  for (let t = 0; t < duration && out.length < 2000; t += step) out.push(t);
  if (out.length === 0) out.push(0);
  return out;
}

export function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("PNG encoding failed."));
    }, "image/png");
  });
}

export function canvasToJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("JPEG encoding failed."));
      },
      "image/jpeg",
      quality,
    );
  });
}

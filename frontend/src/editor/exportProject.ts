/**
 * Real-time timeline export → WebM (VP9/VP8 + Opus when supported).
 *
 * The exporter draws the composited frame to a canvas at the project frame
 * rate, records the canvas stream together with a WebAudio mix of every
 * active media element, and runs in REAL TIME (a 30 s timeline takes ~30 s)
 * which keeps audio/video sync exact. Registered as the `video-editor` job
 * runner so exports appear in the shared queue with progress + cancel.
 *
 * Honest limits: WebM only (no MP4 — browsers cannot mux it without paid or
 * native tooling); background tabs throttle rAF, so the tab must stay visible.
 */

import { registerRunner } from "../lib/jobs";
import type { MediaAsset, Project } from "./model/types";
import {
  clipOpacityAt,
  filtersToCss,
  frameAt,
  projectDuration,
  sourceTimeAt,
} from "./model/timeline";
import { mediaFitSize, clipCenter, textBlock } from "./render";

export interface ExportConfig {
  project: Project;
  assets: MediaAsset[];
  /** Container preference — capability-detected at export time. */
  format?: "mp4" | "webm";
}

let pending: ExportConfig | null = null;

/** Stash the project the next export job should render (set before enqueue). */
export function configureExport(config: ExportConfig): void {
  pending = config;
}

/** MP4/H.264 first — universal playback wherever the browser can record it. */
const MP4_CANDIDATES = [
  "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
  "video/mp4;codecs=avc1.42E01E",
  "video/mp4",
];

const WEBM_CANDIDATES = [
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm;codecs=vp9",
  "video/webm;codecs=vp8",
  "video/webm",
];

interface Elements {
  /** One media element per clip that needs playback (video + audio clips). */
  perClip: Map<string, HTMLMediaElement>;
  /** Shared decoded images for image/overlay clips. */
  images: Map<string, HTMLImageElement>;
}

function pickMime(format: "mp4" | "webm" | undefined): string {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
    return "";
  }
  const list = format === "mp4" ? MP4_CANDIDATES : WEBM_CANDIDATES;
  for (const m of list) {
    try {
      if (MediaRecorder.isTypeSupported(m)) return m;
    } catch {
      /* continue probing */
    }
  }
  return "";
}

/** True when this browser can actually record MP4 (capability-probed). */
export function supportsMp4Export(): boolean {
  return pickMime("mp4").startsWith("video/mp4");
}

async function buildElements(project: Project, assets: readonly MediaAsset[]): Promise<Elements> {
  const byId = new Map(assets.map((a) => [a.id, a]));
  const perClip = new Map<string, HTMLMediaElement>();
  const images = new Map<string, HTMLImageElement>();
  const decodedImages = new Set<string>();

  for (const track of project.tracks) {
    for (const clip of track.clips) {
      const asset = byId.get(clip.assetId);
      if (!asset || !asset.url) continue;
      const needsPlayback =
        track.kind === "audio" || (track.kind === "video" && asset.kind === "video");
      if (needsPlayback && (asset.kind === "video" || asset.kind === "audio")) {
        if (perClip.has(clip.id)) continue;
        const el = document.createElement(asset.kind === "audio" ? "audio" : "video");
        el.src = asset.url;
        el.preload = "auto";
        if (asset.kind === "video") (el as HTMLVideoElement).playsInline = true;
        el.crossOrigin = "anonymous";
        perClip.set(clip.id, el);
      } else if (asset.kind === "image") {
        if (decodedImages.has(asset.id)) continue;
        const img = new Image();
        img.src = asset.url;
        try {
          await img.decode();
        } catch {
          continue; // offline image — drawn as nothing (preview shows offline too)
        }
        images.set(asset.id, img);
        decodedImages.add(asset.id);
      }
    }
  }
  // Wait for media metadata so currentTime/duration are valid.
  await Promise.all(
    [...perClip.values()].map(
      (el) =>
        new Promise<void>((resolve) => {
          if (el.readyState >= 1) return resolve();
          const done = () => resolve();
          el.addEventListener("loadedmetadata", done, { once: true });
          el.addEventListener("error", done, { once: true });
          // Never hang the job on a broken file.
          setTimeout(done, 5000);
        }),
    ),
  );
  return { perClip, images };
}

function drawTextLayer(
  ctx: CanvasRenderingContext2D,
  project: Project,
  clip: (typeof project.tracks)[0]["clips"][0],
): void {
  const block = textBlock(clip, project.canvasSize);
  const style = block.style;
  ctx.save();
  ctx.font = block.font;
  ctx.textAlign = block.align;
  ctx.textBaseline = "middle";
  const anchorX = block.x;
  block.lines.forEach((line, i) => {
    const y = block.firstLineCenterY + i * block.lineH;
    if (style.backgroundOpacity > 0 && line.length > 0) {
      const w = ctx.measureText(line).width;
      const left =
        block.align === "left" ? anchorX : block.align === "right" ? anchorX - w : anchorX - w / 2;
      ctx.save();
      ctx.globalAlpha = style.backgroundOpacity;
      ctx.fillStyle = style.backgroundColor;
      ctx.fillRect(left - block.platePadX, y - block.lineH / 2, w + block.platePadX * 2, block.lineH);
      ctx.restore();
    }
    if (style.strokeWidth > 0) {
      ctx.lineWidth = style.strokeWidth * 2;
      ctx.strokeStyle = style.strokeColor;
      ctx.strokeText(line, anchorX, y);
    }
    ctx.fillStyle = style.color;
    ctx.fillText(line, anchorX, y);
  });
  ctx.restore();
}

export interface RenderFrameArgs {
  ctx: CanvasRenderingContext2D;
  project: Project;
  assets: readonly MediaAsset[];
  els: Elements;
  t: number;
}

/** Draw one composited frame (shared logic kept in one place). */
export function renderFrame({ ctx, project, assets, els, t }: RenderFrameArgs): void {
  const { width, height } = project.canvasSize;
  const byId = new Map(assets.map((a) => [a.id, a]));
  ctx.save();
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, width, height);

  const frame = frameAt(project, t);

  const canvasSource = (clip: (typeof project.tracks)[0]["clips"][0]): CanvasImageSource | null => {
    const asset = byId.get(clip.assetId);
    const el = els.perClip.get(clip.id);
    if (el instanceof HTMLVideoElement || el instanceof HTMLImageElement) return el;
    if (asset) {
      const img = els.images.get(asset.id);
      if (img) return img;
    }
    return null;
  };

  const drawMedia = (clip: (typeof project.tracks)[0]["clips"][0], el: CanvasImageSource) => {
    const asset = byId.get(clip.assetId);
    if (!asset) return;
    const fit = mediaFitSize(asset, project.canvasSize);
    const w = fit.width * clip.transform.scale;
    const h = fit.height * clip.transform.scale;
    const { cx, cy } = clipCenter(clip, project.canvasSize);
    ctx.save();
    ctx.globalAlpha = clipOpacityAt(clip, t);
    ctx.filter = filtersToCss(clip.filters);
    ctx.translate(cx, cy);
    ctx.rotate((clip.transform.rotation * Math.PI) / 180);
    if (clip.crop) {
      // Same visible region as the preview's CSS clip-path inset().
      const c = clip.crop;
      ctx.beginPath();
      ctx.rect(-w / 2 + c.x * w, -h / 2 + c.y * h, c.w * w, c.h * h);
      ctx.clip();
    }
    ctx.drawImage(el, -w / 2, -h / 2, w, h);
    ctx.restore();
  };

  // Lower video tracks first, then the main surface.
  for (const { clip } of frame.lowerVideos) {
    const source = canvasSource(clip);
    if (source) drawMedia(clip, source);
  }
  if (frame.main) {
    const source = canvasSource(frame.main.clip);
    if (source) drawMedia(frame.main.clip, source);
  }
  // Overlay + text arrays are top-first — draw reversed so index 0 stays on top.
  for (let i = frame.overlay.length - 1; i >= 0; i--) {
    const { clip } = frame.overlay[i];
    const source = canvasSource(clip);
    if (source) drawMedia(clip, source);
  }
  for (let i = frame.text.length - 1; i >= 0; i--) {
    const { clip } = frame.text[i];
    ctx.save();
    ctx.globalAlpha = clipOpacityAt(clip, t);
    drawTextLayer(ctx, project, clip);
    ctx.restore();
  }
  ctx.restore();
}

/** Sync every media element to time `t` (play/seek/volume). */
function syncElements(
  els: Elements,
  project: Project,
  t: number,
  playing: boolean,
): void {
  const frame = frameAt(project, t);
  const activeIds = new Set<string>();
  for (const { track, clip } of [...frame.audio, ...(frame.main ? [frame.main] : []), ...frame.lowerVideos]) {
    activeIds.add(clip.id);
    const el = els.perClip.get(clip.id);
    if (!el) continue;
    const target = sourceTimeAt(clip, t);
    if (Number.isFinite(target) && Math.abs(el.currentTime - target) > 0.25) {
      try {
        el.currentTime = target;
      } catch {
        /* seek races are harmless */
      }
    }
    el.playbackRate = Math.min(2, Math.max(0.0625, clip.speed));
    el.volume = track.muted ? 0 : clip.volume;
    if (playing && el.paused) void el.play().catch(() => undefined);
    if (!playing && !el.paused) el.pause();
  }
  for (const [id, el] of els.perClip) {
    if (!activeIds.has(id) && !el.paused) el.pause();
  }
}

async function runExport(
  _job: Parameters<Parameters<typeof registerRunner>[1]>[0],
  ctx: {
    signal: AbortSignal;
    onProgress: (pct: number, detail?: string) => void;
  },
): Promise<{ resultUrl?: string; resultName?: string }> {
  const config = pending;
  if (!config) throw new Error("No export configured — open the Video Editor and try again.");
  const { project, assets } = config;
  const duration = projectDuration(project);
  if (!(duration > 0)) throw new Error("Timeline is empty — add at least one clip before exporting.");
  if (typeof MediaRecorder === "undefined" || !HTMLCanvasElement.prototype.captureStream) {
    throw new Error("This browser does not support canvas recording (MediaRecorder) — export is unavailable.");
  }

  const canvas = document.createElement("canvas");
  canvas.width = project.canvasSize.width;
  canvas.height = project.canvasSize.height;
  const c2d = canvas.getContext("2d");
  if (!c2d) throw new Error("2D canvas is unavailable in this browser.");

  const els = await buildElements(project, assets);
  const stream = canvas.captureStream(project.fps);

  // Audio mix: route every element through WebAudio so we can gate per clip.
  let audioCtx: AudioContext | null = null;
  const gains = new Map<string, GainNode>();
  try {
    audioCtx = new AudioContext();
    await audioCtx.resume().catch(() => undefined);
    const dest = audioCtx.createMediaStreamDestination();
    for (const [clipId, el] of els.perClip) {
      try {
        const src = audioCtx.createMediaElementSource(el);
        const gain = audioCtx.createGain();
        gain.gain.value = 0;
        src.connect(gain);
        gain.connect(dest);
        gains.set(clipId, gain);
      } catch {
        /* element already routed or unsupported — its audio stays silent */
      }
    }
    for (const track of dest.stream.getAudioTracks()) stream.addTrack(track);
  } catch {
    audioCtx = null; // video-only export is still honest output
  }

  const mime = pickMime(config.format);
  if (config.format === "mp4" && !mime) {
    throw new Error(
      "This browser cannot record MP4 (no video/mp4 MediaRecorder support) — choose WebM instead.",
    );
  }
  const recorder = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 8_000_000 } : undefined);
  const chunks: BlobPart[] = [];
  recorder.addEventListener("dataavailable", (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  });

  const stopped = new Promise<void>((resolve) => recorder.addEventListener("stop", () => resolve(), { once: true }));

  let cancelled = false;
  const onAbort = () => {
    cancelled = true;
  };
  ctx.signal.addEventListener("abort", onAbort, { once: true });

  const cleanup = () => {
    ctx.signal.removeEventListener("abort", onAbort);
    for (const el of els.perClip.values()) {
      el.pause();
      el.removeAttribute("src");
      el.load();
    }
    void audioCtx?.close().catch(() => undefined);
    for (const track of stream.getTracks()) track.stop();
  };

  recorder.start(250);
  const t0 = performance.now();
  let lastReport = 0;

  await new Promise<void>((resolve, reject) => {
    const tick = () => {
      if (cancelled) {
        reject(new Error("Export cancelled."));
        return;
      }
      const t = (performance.now() - t0) / 1000;
      if (t >= duration) {
        resolve();
        return;
      }
      syncElements(els, project, t, true);
      renderFrame({ ctx: c2d, project, assets, els, t });
      // Gate audio gains to the active clips.
      const frame = frameAt(project, t);
      const active = new Map<string, number>();
      for (const { track, clip } of [...frame.audio, ...(frame.main ? [frame.main] : []), ...frame.lowerVideos]) {
        active.set(clip.id, track.muted ? 0 : clip.volume);
      }
      for (const [clipId, gain] of gains) {
        gain.gain.value = active.get(clipId) ?? 0;
      }
      const now = performance.now();
      if (now - lastReport > 250) {
        lastReport = now;
        ctx.onProgress(Math.min(99, Math.round((t / duration) * 100)), `t=${t.toFixed(1)}s / ${duration.toFixed(1)}s`);
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  })
    .catch((err) => {
      if (recorder.state !== "inactive") recorder.stop();
      throw err;
    })
    .finally(() => undefined);

  // Give the recorder a moment to flush the final chunk, then stop.
  await new Promise((r) => setTimeout(r, 150));
  if (recorder.state !== "inactive") recorder.stop();
  await stopped;
  cleanup();

  if (cancelled) throw new Error("Export cancelled.");
  if (chunks.length === 0) throw new Error("Export produced no data — try a shorter timeline.");

  const isMp4 = (mime || "").startsWith("video/mp4");
  const blob = new Blob(chunks, { type: mime || "video/webm" });
  const safeName = (project.name || "kaleido-export").replace(/[^\w.-]+/g, "_");
  return { resultUrl: URL.createObjectURL(blob), resultName: `${safeName}.${isMp4 ? "mp4" : "webm"}` };
}

registerRunner("video-editor", runExport);

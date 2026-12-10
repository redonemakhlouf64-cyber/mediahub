/**
 * Job-queue runners for the AV tools.
 *
 * Each runner pulls its input/options from `jobConfig`, executes the real
 * browser pipeline with staged progress + cancellation, and returns an
 * object URL of the actual output file (kept alive for downloads).
 */

import { registerRunner } from "../../lib/jobs";
import { takeConfig } from "./jobConfig";
import {
  convertAudio,
  compressAudio,
  throwIfAborted,
  type AudioConvertOptions,
  type AudioConvertResult,
  type CompressorOptions,
  type CompressorResult,
} from "./pipeline/audio";
import {
  loadVideo,
  releaseVideo,
  extractFrames,
  evenlySpacedTimes,
  canvasToPng,
  seekTo,
  grabFrame,
  type CapturedFrame,
} from "./pipeline/video";
import { renderImage, type ImageRenderSpec } from "./pipeline/image";
import { computeGrid } from "./grid";
import { computeRgbHistogram } from "./histogram";
import {
  detectCuts,
  cutsToCsv,
  thresholdFromSensitivity,
  type FrameSignature,
  type SceneCut,
} from "./scene";
import { formatTimestampTenth, sanitizeDownloadName } from "./format";
import type { ChannelLayout } from "./channels";
import type { BitDepth } from "./wav";
import type { ResizeMode } from "./imageOps";

// ---------------------------------------------------------------- configs

export interface AudioConverterConfig {
  file: File;
  opts: AudioConvertOptions;
  onReport?: (r: AudioConvertResult) => void;
}

export interface AudioCompressorConfig {
  file: File;
  opts: CompressorOptions;
  onReport?: (r: CompressorResult) => void;
}

export interface ContactSheetConfig {
  file: File;
  count: number;
  columns?: number;
  cellWidth: number;
  padding: number;
  labelHeight: number;
  onReport?: (r: ContactSheetReport) => void;
}

export interface ContactSheetReport {
  columns: number;
  rows: number;
  width: number;
  height: number;
  frames: number;
}

export interface SceneDetectorConfig {
  file: File;
  fps: number;
  sensitivity: number;
  bins: number;
  onReport?: (r: SceneReport) => void;
}

export interface SceneReport {
  cuts: SceneCut[];
  sampledFps: number;
  sampledFrames: number;
  threshold: number;
}

export interface ShotFrame {
  timeSec: number;
  name: string;
  url: string;
}

export interface ScreenshotsConfig {
  file: File;
  times: number[];
  width: number;
  onReport?: (r: ShotFrame[]) => void;
}

export type BatchOp =
  | ({ kind: "image-convert" } & ImageRenderSpec)
  | ({ kind: "image-resize"; mode: ResizeMode; value: number; maxWidth?: number; maxHeight?: number } & Omit<ImageRenderSpec, "resize">)
  | ({ kind: "image-compress" } & Omit<ImageRenderSpec, "resize">)
  | {
      kind: "audio-wav";
      sampleRate: "keep" | number;
      channels: "keep" | ChannelLayout;
      bitDepth: BitDepth;
    };

export interface BatchConfig {
  file: File;
  op: BatchOp;
}

// ---------------------------------------------------------------- helpers

function stripExt(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(0, dot) : name;
}

async function requireConfig<T>(jobId: string): Promise<T> {
  const cfg = await takeConfig<T>(jobId);
  if (!cfg) {
    throw new Error(
      "This job's input is no longer available in this session — start it again from the tool page.",
    );
  }
  return cfg;
}

// ---------------------------------------------------------------- runners

async function runAudioConverter(
  job: { id: string },
  ctx: { signal: AbortSignal; onProgress: (pct: number, detail?: string) => void },
): Promise<{ resultUrl: string; resultName: string }> {
  const cfg = await requireConfig<AudioConverterConfig>(job.id);
  const res = await convertAudio(
    cfg.file,
    cfg.opts,
    (pct, detail) => ctx.onProgress(pct, detail),
    ctx.signal,
  );
  cfg.onReport?.(res);
  return { resultUrl: URL.createObjectURL(res.blob), resultName: res.fileName };
}

async function runAudioCompressor(
  job: { id: string },
  ctx: { signal: AbortSignal; onProgress: (pct: number, detail?: string) => void },
): Promise<{ resultUrl: string; resultName: string }> {
  const cfg = await requireConfig<AudioCompressorConfig>(job.id);
  const res = await compressAudio(
    cfg.file,
    cfg.opts,
    (pct, detail) => ctx.onProgress(pct, detail),
    ctx.signal,
  );
  cfg.onReport?.(res);
  return { resultUrl: URL.createObjectURL(res.blob), resultName: res.fileName };
}

function composeContactSheet(frames: CapturedFrame[], cfg: ContactSheetConfig, aspect: number): HTMLCanvasElement {
  const grid = computeGrid(frames.length, {
    columns: cfg.columns,
    cellWidth: cfg.cellWidth,
    aspect,
    padding: cfg.padding,
    labelHeight: cfg.labelHeight,
  });
  const canvas = document.createElement("canvas");
  canvas.width = grid.width;
  canvas.height = grid.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D is not available in this browser.");
  ctx.fillStyle = "#101114";
  ctx.fillRect(0, 0, grid.width, grid.height);
  ctx.font = `600 ${Math.max(10, Math.round(grid.labelHeight * 0.6))}px ui-monospace, SFMono-Regular, monospace`;
  ctx.textBaseline = "alphabetic";
  frames.forEach((f, i) => {
    const cell = grid.cells[i];
    ctx.drawImage(f.canvas, cell.x, cell.y, grid.cellWidth, grid.cellHeight);
    ctx.strokeStyle = "rgba(255,255,255,0.14)";
    ctx.strokeRect(cell.x + 0.5, cell.y + 0.5, grid.cellWidth - 1, grid.cellHeight - 1);
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.fillText(
      formatTimestampTenth(f.timeSec),
      cell.x + 4,
      cell.y + grid.cellHeight + grid.labelHeight - 5,
    );
  });
  return canvas;
}

async function runContactSheet(
  job: { id: string },
  ctx: { signal: AbortSignal; onProgress: (pct: number, detail?: string) => void },
): Promise<{ resultUrl: string; resultName: string }> {
  const cfg = await requireConfig<ContactSheetConfig>(job.id);
  ctx.onProgress(3, "Loading video…");
  const handle = await loadVideo(cfg.file);
  try {
    const times = evenlySpacedTimes(handle.duration, cfg.count);
    const frames = await extractFrames(
      handle,
      times,
      { width: 640 },
      (pct, detail) => ctx.onProgress(pct, detail),
      ctx.signal,
    );
    throwIfAborted(ctx.signal);
    ctx.onProgress(88, `Composing ${frames.length}-frame grid…`);
    const sheet = composeContactSheet(frames, cfg, handle.width / handle.height);
    const blob = await canvasToPng(sheet);
    // columns/rows re-derived from the exact layout math used to draw:
    const grid = computeGrid(frames.length, {
      columns: cfg.columns,
      cellWidth: cfg.cellWidth,
      aspect: handle.width / handle.height,
      padding: cfg.padding,
      labelHeight: cfg.labelHeight,
    });
    const report: ContactSheetReport = {
      columns: grid.columns,
      rows: grid.rows,
      width: sheet.width,
      height: sheet.height,
      frames: frames.length,
    };
    cfg.onReport?.(report);
    ctx.onProgress(95, `${grid.columns}×${grid.rows} grid · ${sheet.width}×${sheet.height} px`);
    return {
      resultUrl: URL.createObjectURL(blob),
      resultName: sanitizeDownloadName(`${stripExt(cfg.file.name)}_contact.png`),
    };
  } finally {
    releaseVideo(handle);
  }
}

const MAX_SCENE_FRAMES = 600;

async function runSceneDetector(
  job: { id: string },
  ctx: { signal: AbortSignal; onProgress: (pct: number, detail?: string) => void },
): Promise<{ resultUrl: string; resultName: string }> {
  const cfg = await requireConfig<SceneDetectorConfig>(job.id);
  ctx.onProgress(3, "Loading video…");
  const handle = await loadVideo(cfg.file);
  try {
    // Sample at the requested fps; if that exceeds the cap, spread the
    // budget over the whole duration (reported honestly to the user).
    let times: number[] = [];
    for (let t = 0; t < handle.duration; t += 1 / Math.max(0.25, cfg.fps)) times.push(t);
    let sampledFps = cfg.fps;
    if (times.length > MAX_SCENE_FRAMES) {
      times = evenlySpacedTimes(handle.duration, MAX_SCENE_FRAMES);
      sampledFps = MAX_SCENE_FRAMES / handle.duration;
    }

    const signatures: FrameSignature[] = [];
    const thumbWidth = 96;
    for (let i = 0; i < times.length; i++) {
      throwIfAborted(ctx.signal);
      const t = Math.min(times[i], Math.max(0, handle.duration - 0.05));
      await seekTo(handle.video, t);
      const canvas = grabFrame(handle, thumbWidth);
      const cctx = canvas.getContext("2d");
      if (!cctx) throw new Error("Canvas 2D is not available in this browser.");
      const data = cctx.getImageData(0, 0, canvas.width, canvas.height);
      signatures.push({ timeSec: times[i], hist: computeRgbHistogram(data.data, { bins: cfg.bins }) });
      if (i % 5 === 0 || i === times.length - 1) {
        ctx.onProgress(
          5 + Math.round((80 * (i + 1)) / times.length),
          `Analysed frame ${i + 1} / ${times.length}`,
        );
      }
    }

    throwIfAborted(ctx.signal);
    const threshold = thresholdFromSensitivity(cfg.sensitivity);
    ctx.onProgress(90, `Detecting cuts (threshold ${threshold.toFixed(2)})…`);
    const cuts = detectCuts(signatures, threshold);
    const csv = cutsToCsv(cuts);
    const report: SceneReport = {
      cuts,
      sampledFps,
      sampledFrames: signatures.length,
      threshold,
    };
    cfg.onReport?.(report);
    ctx.onProgress(
      95,
      `${cuts.length} cut(s) · ${signatures.length} frames @ ${sampledFps.toFixed(2)} fps`,
    );
    return {
      resultUrl: URL.createObjectURL(new Blob([csv], { type: "text/csv" })),
      resultName: sanitizeDownloadName(`${stripExt(cfg.file.name)}_scenes.csv`),
    };
  } finally {
    releaseVideo(handle);
  }
}

async function runScreenshots(
  job: { id: string },
  ctx: { signal: AbortSignal; onProgress: (pct: number, detail?: string) => void },
): Promise<{ resultUrl: string; resultName: string }> {
  const cfg = await requireConfig<ScreenshotsConfig>(job.id);
  if (cfg.times.length === 0) throw new Error("No timestamps to capture.");
  ctx.onProgress(3, "Loading video…");
  const handle = await loadVideo(cfg.file);
  try {
    const base = stripExt(sanitizeDownloadName(cfg.file.name));
    const frames: ShotFrame[] = [];
    for (let i = 0; i < cfg.times.length; i++) {
      throwIfAborted(ctx.signal);
      const t = Math.min(cfg.times[i], Math.max(0, handle.duration - 0.05));
      await seekTo(handle.video, t);
      const canvas = grabFrame(handle, cfg.width);
      const blob = await canvasToPng(canvas);
      const name = sanitizeDownloadName(
        `${base}_${String(i + 1).padStart(3, "0")}_${cfg.times[i].toFixed(1)}s.png`,
      );
      frames.push({ timeSec: cfg.times[i], name, url: URL.createObjectURL(blob) });
      ctx.onProgress(
        5 + Math.round((90 * (i + 1)) / cfg.times.length),
        `Captured ${i + 1} / ${cfg.times.length}`,
      );
    }
    cfg.onReport?.(frames);
    return {
      resultUrl: frames[0].url,
      resultName: frames[0].name,
    };
  } finally {
    releaseVideo(handle);
  }
}

async function runBatchProcessor(
  job: { id: string },
  ctx: { signal: AbortSignal; onProgress: (pct: number, detail?: string) => void },
): Promise<{ resultUrl: string; resultName: string }> {
  const cfg = await requireConfig<BatchConfig>(job.id);
  throwIfAborted(ctx.signal);

  if (cfg.op.kind === "audio-wav") {
    const res = await convertAudio(
      cfg.file,
      { sampleRate: cfg.op.sampleRate, channels: cfg.op.channels, bitDepth: cfg.op.bitDepth },
      (pct, detail) => ctx.onProgress(pct, detail),
      ctx.signal,
    );
    return { resultUrl: URL.createObjectURL(res.blob), resultName: res.fileName };
  }

  const spec: ImageRenderSpec =
    cfg.op.kind === "image-resize"
      ? {
          format: cfg.op.format,
          quality: cfg.op.quality,
          resize: {
            mode: cfg.op.mode,
            value: cfg.op.value,
            maxWidth: cfg.op.maxWidth,
            maxHeight: cfg.op.maxHeight,
          },
        }
      : { format: cfg.op.format, quality: cfg.op.quality };

  const res = await renderImage(cfg.file, spec, (pct, detail) =>
    ctx.onProgress(5 + Math.round(pct * 0.9), detail),
  );
  throwIfAborted(ctx.signal);
  ctx.onProgress(96, `${res.width}×${res.height} · ${res.blob.size.toLocaleString()} bytes`);
  return { resultUrl: URL.createObjectURL(res.blob), resultName: res.name };
}

// ------------------------------------------------------------ registration

let registered = false;

export function registerAvRunners(): void {
  if (registered) return; // module may be imported once; keep idempotent
  registered = true;
  registerRunner("audio-converter", runAudioConverter);
  registerRunner("audio-compressor", runAudioCompressor);
  registerRunner("contact-sheet", runContactSheet);
  registerRunner("scene-detector", runSceneDetector);
  registerRunner("video-screenshots", runScreenshots);
  registerRunner("batch-processor", runBatchProcessor);
}

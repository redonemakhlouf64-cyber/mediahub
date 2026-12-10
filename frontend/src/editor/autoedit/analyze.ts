/**
 * Real, local media analysis for auto-editing.
 *
 * Everything here runs in the browser against the imported files — no cloud,
 * no fake results:
 *
 *  - Scene detection   : sampled frame histograms + average colour deltas
 *  - Motion energy     : the same frame deltas bucketed per second
 *  - Silence detection : Web Audio RMS envelope below -45 dBFS
 *  - Beat detection    : positive energy-flux peaks (onset heuristic)
 *  - Loudness          : per-second RMS envelope
 *
 * These are classical signal-processing heuristics, not a neural model. The
 * UI states that plainly. Steps that would need an unavailable AI model
 * (e.g. speech-to-text captions) are reported as skipped, never faked.
 */

import type { MediaAsset } from "../model/types";

export interface SilenceRange {
  start: number;
  end: number;
}

export interface AssetAnalysis {
  assetId: string;
  duration: number;
  /** Scene-change timestamps (video), sorted ascending. */
  scenes: number[];
  /** Motion energy per second bucket, 0..1. */
  motion: number[];
  /** Loudness per second bucket, 0..1 (all zero when audio undecodable). */
  loudness: number[];
  /** Silent stretches to cut when "remove pauses" is on. */
  silence: SilenceRange[];
  /** Detected beat/onset times in seconds. */
  beats: number[];
  /** Honest per-asset notes (failures, skipped steps). */
  notes: string[];
}

export interface AnalyzeProgress {
  (done: number, total: number, label: string): void;
}

export interface AnalyzeOptions {
  signal?: AbortSignal;
  onProgress?: AnalyzeProgress;
  /** Skip audio decoding (used for images and in tests). */
  audio?: boolean;
}

const SILENCE_DBFS = -45;
const MIN_SILENCE = 0.35;
const MERGE_GAP = 0.25;
const MIN_BEAT_GAP = 0.1;
const FRAME_W = 64;
const FRAME_H = 36;
const HIST_BINS = 64;

/** Deterministic PRNG so regenerate-seeds replay exactly. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function waitFor(el: HTMLMediaElement, event: string, ms: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      el.removeEventListener(event, onEvent);
      reject(new Error(`timeout waiting for "${event}"`));
    }, ms);
    const onEvent = () => {
      clearTimeout(timer);
      resolve();
    };
    el.addEventListener(event, onEvent, { once: true });
  });
}

function histogramFrom(ctx: CanvasRenderingContext2D, w: number, h: number): {
  hist: Float32Array;
  rgb: [number, number, number];
} {
  const data = ctx.getImageData(0, 0, w, h).data;
  const hist = new Float32Array(HIST_BINS);
  let r = 0;
  let g = 0;
  let b = 0;
  const pixels = w * h;
  for (let i = 0; i < data.length; i += 4) {
    const rr = data[i];
    const gg = data[i + 1];
    const bb = data[i + 2];
    r += rr;
    g += gg;
    b += bb;
    const lum = (0.2126 * rr + 0.7152 * gg + 0.0722 * bb) | 0;
    hist[Math.min(HIST_BINS - 1, (lum * HIST_BINS) / 256 | 0)] += 1;
  }
  for (let i = 0; i < HIST_BINS; i++) hist[i] /= pixels;
  return { hist, rgb: [r / pixels, g / pixels, b / pixels] };
}

function histDistance(
  a: { hist: Float32Array; rgb: [number, number, number] },
  b: { hist: Float32Array; rgb: [number, number, number] },
): number {
  let sum = 0;
  for (let i = 0; i < HIST_BINS; i++) sum += Math.abs(a.hist[i] - b.hist[i]);
  const histScore = sum / 2; // total variation distance, 0..1
  const colorScore =
    (Math.abs(a.rgb[0] - b.rgb[0]) + Math.abs(a.rgb[1] - b.rgb[1]) + Math.abs(a.rgb[2] - b.rgb[2])) /
    (3 * 255);
  return histScore * 0.7 + colorScore * 0.3;
}

/** Sample a video's frames: returns scene-change times + per-second motion. */
async function sampleVideo(
  asset: MediaAsset,
  opts: AnalyzeOptions,
): Promise<{ scenes: number[]; motion: number[]; duration: number; note?: string }> {
  const video = document.createElement("video");
  video.src = asset.url;
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  await waitFor(video, "loadedmetadata", 8000);
  const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : asset.duration;
  if (!(duration > 0)) throw new Error("unknown duration");

  const canvas = document.createElement("canvas");
  canvas.width = FRAME_W;
  canvas.height = FRAME_H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("canvas unavailable");

  const sampleCount = Math.min(24, Math.max(6, Math.round(duration / 1.5)));
  const times: number[] = [];
  for (let i = 0; i < sampleCount; i++) {
    times.push((duration * (i + 0.5)) / sampleCount);
  }

  const frames: { t: number; frame: ReturnType<typeof histogramFrom> }[] = [];
  for (const t of times) {
    if (opts.signal?.aborted) throw new Error("aborted");
    video.currentTime = t;
    await waitFor(video, "seeked", 5000);
    ctx.drawImage(video, 0, 0, FRAME_W, FRAME_H);
    frames.push({ t, frame: histogramFrom(ctx, FRAME_W, FRAME_H) });
    opts.onProgress?.(frames.length, times.length + 1, `Sampling ${asset.name}`);
  }

  // Frame-to-frame deltas → scene changes + motion buckets.
  const deltas: { t: number; d: number }[] = [];
  for (let i = 1; i < frames.length; i++) {
    deltas.push({ t: frames[i].t, d: histDistance(frames[i - 1].frame, frames[i].frame) });
  }
  const values = deltas.map((x) => x.d);
  const mean = values.reduce((s, v) => s + v, 0) / Math.max(1, values.length);
  const std = Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / Math.max(1, values.length));
  const threshold = Math.max(0.12, mean + 1.4 * std);
  const scenes = deltas.filter((x) => x.d >= threshold).map((x) => x.t);

  const buckets = new Array<number>(Math.max(1, Math.ceil(duration))).fill(0);
  for (const { t, d } of deltas) {
    const idx = Math.min(buckets.length - 1, Math.max(0, Math.floor(t)));
    buckets[idx] = Math.max(buckets[idx], d);
  }
  const max = Math.max(0.01, ...buckets);
  const motion = buckets.map((v) => Math.min(1, v / max));
  video.removeAttribute("src");
  video.load();
  return { scenes, motion, duration };
}

/** Decode an audio (or video-with-audio) file: silence, beats, loudness. */
async function analyzeAudio(
  url: string,
  label: string,
  durationHint: number,
): Promise<Pick<AssetAnalysis, "silence" | "beats" | "loudness" | "notes">> {
  const notes: string[] = [];
  const ctx = new (window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
  try {
    const res = await fetch(url);
    const buf = await res.arrayBuffer();
    const audio = await ctx.decodeAudioData(buf);
    const ch = audio.getChannelData(0);
    const sr = audio.sampleRate;
    const hop = Math.max(1, Math.round(sr * 0.02)); //20ms envelope
    const env: number[] = [];
    for (let i = 0; i + hop <= ch.length; i += hop) {
      let sum = 0;
      for (let j = i; j < i + hop; j++) sum += ch[j] * ch[j];
      env.push(Math.sqrt(sum / hop));
    }
    if (env.length === 0) return { silence: [], beats: [], loudness: [], notes };

    // --- silence ranges (50ms RMS windows, -45 dBFS) ---
    const win = Math.max(1, Math.round(0.05 / 0.02));
    const silence: SilenceRange[] = [];
    let open: number | null = null;
    for (let w = 0; w * win < env.length; w++) {
      let sum = 0;
      let n = 0;
      for (let j = w * win; j < Math.min(env.length, (w + 1) * win); j++) {
        sum += env[j] * env[j];
        n++;
      }
      const rms = Math.sqrt(sum / Math.max(1, n));
      const db = 20 * Math.log10(Math.max(rms, 1e-6));
      const t = w * win * 0.02;
      if (db < SILENCE_DBFS) {
        if (open === null) open = t;
      } else if (open !== null) {
        if (t - open >= MIN_SILENCE) silence.push({ start: open, end: t });
        open = null;
      }
    }
    if (open !== null) {
      const end = env.length * 0.02;
      if (end - open >= MIN_SILENCE) silence.push({ start: open, end });
    }
    // Merge gaps shorter than MERGE_GAP.
    const merged: SilenceRange[] = [];
    for (const r of silence) {
      const last = merged[merged.length - 1];
      if (last && r.start - last.end < MERGE_GAP) last.end = r.end;
      else merged.push({ ...r });
    }

    // --- onset/beat peaks from positive energy flux ---
    const flux: number[] = [];
    for (let i = 1; i < env.length; i++) flux.push(Math.max(0, env[i] - env[i - 1]));
    const fMean = flux.reduce((s, v) => s + v, 0) / Math.max(1, flux.length);
    const fStd = Math.sqrt(flux.reduce((s, v) => s + (v - fMean) ** 2, 0) / Math.max(1, flux.length));
    const fThresh = fMean + 1.3 * fStd;
    const beats: number[] = [];
    let lastBeat = -Infinity;
    for (let i = 0; i < flux.length; i++) {
      const t = (i + 1) * 0.02;
      if (flux[i] > fThresh && t - lastBeat >= MIN_BEAT_GAP && env[i] > 0.01) {
        beats.push(Number(t.toFixed(3)));
        lastBeat = t;
      }
    }

    // --- per-second loudness ---
    const totalSec = Math.max(1, Math.ceil(audio.duration || durationHint));
    const loudness = new Array<number>(totalSec).fill(0);
    for (let i = 0; i < env.length; i++) {
      const sec = Math.min(totalSec - 1, Math.floor(i * 0.02));
      loudness[sec] = Math.max(loudness[sec], env[i]);
    }
    const maxEnv = Math.max(0.01, ...loudness);
    for (let s = 0; s < totalSec; s++) loudness[s] = Math.min(1, loudness[s] / maxEnv);

    if (beats.length < 4) notes.push(`${label}: few onsets detected (${beats.length}).`);
    return { silence: merged, beats, loudness, notes };
  } finally {
    void ctx.close();
  }
}

/**
 * Analyse one imported asset. Never throws for individual failures — the
 * result carries honest notes instead and the pipeline degrades gracefully.
 */
export async function analyzeAsset(asset: MediaAsset, opts: AnalyzeOptions = {}): Promise<AssetAnalysis> {
  const notes: string[] = [];
  const duration = asset.duration > 0 ? asset.duration : 0;
  const base: AssetAnalysis = {
    assetId: asset.id,
    duration,
    scenes: [],
    motion: [],
    loudness: [],
    silence: [],
    beats: [],
    notes,
  };
  if (!asset.url || asset.mimeType === "text/kaleido") return base;

  if (asset.kind === "video") {
    try {
      const s = await sampleVideo(asset, opts);
      base.scenes = s.scenes;
      base.motion = s.motion;
      base.duration = s.duration || duration;
    } catch (err) {
      notes.push(
        `${asset.name}: frame sampling failed (${err instanceof Error ? err.message : "error"}) — used duration only.`,
      );
    }
  } else if (asset.kind === "image") {
    base.motion = [0];
    base.loudness = [0];
  }

  if (opts.audio !== false && (asset.kind === "video" || asset.kind === "audio")) {
    try {
      const a = await analyzeAudio(asset.url, asset.name, base.duration);
      base.silence = a.silence;
      base.beats = a.beats;
      base.loudness = a.loudness;
      notes.push(...a.notes);
    } catch {
      notes.push(
        `${asset.name}: audio could not be decoded locally — pause removal and beat sync skipped for it.`,
      );
    }
  }

  opts.onProgress?.(1, 1, asset.name);
  return base;
}

/** Analyse many assets with progress; failures stay per-asset. */
export async function analyzeAll(
  assets: readonly MediaAsset[],
  opts: AnalyzeOptions = {},
): Promise<Map<string, AssetAnalysis>> {
  const out = new Map<string, AssetAnalysis>();
  const targets = assets.filter((a) => a.url && a.mimeType !== "text/kaleido");
  let done = 0;
  for (const asset of targets) {
    if (opts.signal?.aborted) throw new Error("aborted");
    opts.onProgress?.(done, targets.length, asset.name);
    out.set(asset.id, await analyzeAsset(asset, opts));
    done++;
  }
  opts.onProgress?.(done, targets.length, "Analysis complete");
  return out;
}

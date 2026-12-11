/**
 * Web Audio pipelines: decode, channel/sample-rate conversion, WAV export,
 * and the dynamics-compression chain. Runs in the browser only.
 */

import { encodeWav, type BitDepth } from "../wav";
import { remix, layoutForChannelCount, type ChannelLayout } from "../channels";
import { resampleChannels } from "../resample";
import { computeStats, toDb, type AudioStats } from "../dsp";

export function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException("aborted", "AbortError");
}

/** Decode any browser-supported audio file into raw channel data. */
export async function decodeAudioFile(file: File): Promise<AudioBuffer> {
  const Ctor: typeof AudioContext =
    window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) throw new Error("Web Audio API is not available in this browser.");
  const ctx = new Ctor();
  try {
    const data = await file.arrayBuffer();
    return await ctx.decodeAudioData(data);
  } catch (e) {
    if (e instanceof Error && e.message !== "aborted") {
      throw new Error(
        `Could not decode “${file.name}” — the format is not supported by this browser (${file.type || "unknown type"}).`,
        { cause: e },
      );
    }
    throw e;
  } finally {
    void ctx.close();
  }
}

export function channelsOf(buf: AudioBuffer): Float32Array[] {
  const out: Float32Array[] = [];
  for (let c = 0; c < buf.numberOfChannels; c++) out.push(buf.getChannelData(c).slice());
  return out;
}

export interface AudioConvertOptions {
  /** Target sample rate, or "keep" the source rate. */
  sampleRate: "keep" | number;
  /** Target channel layout, or "keep" the source layout. */
  channels: "keep" | ChannelLayout;
  bitDepth: BitDepth;
}

export interface AudioConvertResult {
  blob: Blob;
  fileName: string;
  /** Measured description of the actual encoded output. */
  report: string;
  durationSec: number;
  sampleRate: number;
  channelCount: number;
  bitDepth: BitDepth;
  bytes: number;
}

function stripExt(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(0, dot) : name;
}

/** Decode → remix → resample → RIFF/WAV encode, with staged progress. */
export async function convertAudio(
  file: File,
  opts: AudioConvertOptions,
  onStage: (pct: number, detail: string) => void,
  signal?: AbortSignal,
): Promise<AudioConvertResult> {
  onStage(8, "Decoding source audio…");
  const decoded = await decodeAudioFile(file);
  throwIfAborted(signal);

  let channels = channelsOf(decoded);
  const srcLayout = layoutForChannelCount(channels.length);

  onStage(35, "Remapping channels…");
  if (opts.channels !== "keep") {
    if (!srcLayout) {
      throw new Error(
        `Cannot remap ${channels.length}-channel audio to “${opts.channels}” — supported layouts are mono, stereo and 5.1.`,
      );
    }
    if (srcLayout !== opts.channels) channels = remix(channels, srcLayout, opts.channels);
  }
  throwIfAborted(signal);

  const targetRate = opts.sampleRate === "keep" ? decoded.sampleRate : opts.sampleRate;
  onStage(55, targetRate === decoded.sampleRate ? "Encoding WAV…" : `Resampling to ${targetRate} Hz…`);
  if (targetRate !== decoded.sampleRate) channels = resampleChannels(channels, decoded.sampleRate, targetRate);
  throwIfAborted(signal);

  onStage(80, "Writing RIFF/WAV container…");
  const bytes = encodeWav(channels, targetRate, opts.bitDepth);
  const blob = new Blob([bytes as BlobPart], { type: "audio/wav" });
  const frames = channels[0]?.length ?? 0;
  const durationSec = targetRate > 0 ? frames / targetRate : 0;

  const report =
    `WAV · ${targetRate} Hz · ${channels.length} ch · ${opts.bitDepth}-bit · ` +
    `${durationSec.toFixed(2)} s · ${blob.size.toLocaleString()} bytes`;
  onStage(95, report);

  return {
    blob,
    fileName: `${stripExt(file.name)}.wav`,
    report,
    durationSec,
    sampleRate: targetRate,
    channelCount: channels.length,
    bitDepth: opts.bitDepth,
    bytes: blob.size,
  };
}

export interface CompressorOptions {
  thresholdDb: number;
  ratio: number;
  kneeDb: number;
  attackMs: number;
  releaseMs: number;
  limiterThresholdDb: number;
  makeupGainDb: number;
  normalizePeakDb: number;
  bitDepth: BitDepth;
}

export interface CompressorResult {
  blob: Blob;
  fileName: string;
  report: string;
  before: AudioStats;
  after: AudioStats;
}

/**
 * gain → DynamicsCompressor → limiter → normalise to target peak → WAV.
 * `before` is measured on the decoded source, `after` on the final
 * normalised output — real numbers, not estimates.
 */
export async function compressAudio(
  file: File,
  opts: CompressorOptions,
  onStage: (pct: number, detail: string) => void,
  signal?: AbortSignal,
): Promise<CompressorResult> {
  onStage(8, "Decoding source audio…");
  const decoded = await decodeAudioFile(file);
  throwIfAborted(signal);
  const source = channelsOf(decoded);
  const before = computeStats(source);

  onStage(30, "Rendering compression chain…");
  const Offline: typeof OfflineAudioContext =
    window.OfflineAudioContext ??
    (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext }).webkitOfflineAudioContext;
  if (!Offline) throw new Error("OfflineAudioContext is not available in this browser.");
  const ctx = new Offline(decoded.numberOfChannels, decoded.length, decoded.sampleRate);

  const src = ctx.createBufferSource();
  src.buffer = decoded;

  const gain = ctx.createGain();
  gain.gain.value = Math.pow(10, opts.makeupGainDb / 20);

  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = opts.thresholdDb;
  comp.knee.value = opts.kneeDb;
  comp.ratio.value = opts.ratio;
  comp.attack.value = Math.max(0, Math.min(1, opts.attackMs / 1000));
  comp.release.value = Math.max(0, Math.min(1, opts.releaseMs / 1000));

  // Brick-wall stage: fast attack, hard ratio, no knee.
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = opts.limiterThresholdDb;
  limiter.knee.value = 0;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.05;

  src.connect(gain);
  gain.connect(comp);
  comp.connect(limiter);
  limiter.connect(ctx.destination);
  src.start(0);

  const rendered = await ctx.startRendering();
  throwIfAborted(signal);

  onStage(65, "Measuring levels…");
  const output = channelsOf(rendered);
  const preNorm = computeStats(output);

  onStage(78, `Normalising to ${opts.normalizePeakDb} dBFS…`);
  const target = Math.pow(10, opts.normalizePeakDb / 20);
  const scale = preNorm.peakDb > Number.NEGATIVE_INFINITY && preNorm.peakDb > -120
    ? target / Math.pow(10, preNorm.peakDb / 20)
    : 1;
  const scaled = output.map((ch) => {
    const out = new Float32Array(ch.length);
    for (let i = 0; i < ch.length; i++) out[i] = ch[i] * scale;
    return out;
  });

  const after = computeStats(scaled);
  onStage(88, "Encoding WAV…");
  const bytes = encodeWav(scaled, decoded.sampleRate, opts.bitDepth);
  const blob = new Blob([bytes as BlobPart], { type: "audio/wav" });

  const fmt = (s: AudioStats) =>
    `peak ${formatDb(s.peakDb)} · RMS ${formatDb(s.rmsDb)}`;
  const report =
    `Before: ${fmt(before)} → After: ${fmt(after)} · ` +
    `${decoded.sampleRate} Hz · ${decoded.numberOfChannels} ch · ${opts.bitDepth}-bit · ${blob.size.toLocaleString()} bytes`;
  onStage(95, report);

  return { blob, fileName: `${stripExt(file.name)}_compressed.wav`, report, before, after };
}

export function formatDb(db: number): string {
  return db === Number.NEGATIVE_INFINITY ? "−∞ dB" : `${db.toFixed(2)} dB`;
}

export { toDb };

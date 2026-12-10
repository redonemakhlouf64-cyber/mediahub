/**
 * Scene-cut detection over frame histogram signatures.
 *
 * A cut is reported when the difference between consecutive frame
 * histograms (1 − intersection) reaches the threshold. Gradual changes
 * (dissolves/fades) spread across many frames and each step stays below
 * the threshold, so they are intentionally NOT reported as hard cuts.
 */

import { histogramDifference } from "./histogram";

export interface FrameSignature {
  timeSec: number;
  hist: Float32Array;
}

export interface SceneCut {
  /** Timestamp of the first frame of the new scene. */
  timeSec: number;
  /** Difference score (0..1) at the cut. */
  score: number;
  /** Index of the last frame of the previous scene. */
  fromIndex: number;
  /** Index of the first frame of the new scene. */
  toIndex: number;
}

export interface DetectOptions {
  /** Minimum seconds between reported cuts (default 0.5). */
  minGapSec?: number;
}

/**
 * Sensitivity slider (1..100) → difference threshold.
 * Higher sensitivity ⇒ lower threshold ⇒ more cuts reported.
 */
export function thresholdFromSensitivity(sensitivity: number): number {
  const s = Math.max(1, Math.min(100, sensitivity));
  return 0.7 - (0.65 * (s - 1)) / 99;
}

/** Difference score between consecutive frames (length = frames − 1). */
export function frameDifferences(frames: FrameSignature[]): Float32Array {
  const out = new Float32Array(Math.max(0, frames.length - 1));
  for (let i = 0; i + 1 < frames.length; i++) {
    out[i] = histogramDifference(frames[i].hist, frames[i + 1].hist);
  }
  return out;
}

/** Detect hard cuts; results are chronological and gap-filtered. */
export function detectCuts(frames: FrameSignature[], threshold: number, opts: DetectOptions = {}): SceneCut[] {
  if (frames.length < 2) return [];
  const minGap = opts.minGapSec ?? 0.5;
  const cuts: SceneCut[] = [];
  for (let i = 0; i + 1 < frames.length; i++) {
    const score = histogramDifference(frames[i].hist, frames[i + 1].hist);
    if (score < threshold) continue;
    const timeSec = frames[i + 1].timeSec;
    const prev = cuts[cuts.length - 1];
    if (prev && timeSec - prev.timeSec < minGap) {
      // Keep the strongest cut inside the dead-zone.
      if (score > prev.score) {
        prev.timeSec = timeSec;
        prev.score = score;
        prev.fromIndex = i;
        prev.toIndex = i + 1;
      }
      continue;
    }
    cuts.push({ timeSec, score, fromIndex: i, toIndex: i + 1 });
  }
  return cuts;
}

/** Exportable CSV of the cut list. */
export function cutsToCsv(cuts: SceneCut[]): string {
  const lines = ["index,time_sec,score"];
  cuts.forEach((c, i) => {
    lines.push(`${i + 1},${c.timeSec.toFixed(3)},${c.score.toFixed(4)}`);
  });
  return `${lines.join("\n")}\n`;
}

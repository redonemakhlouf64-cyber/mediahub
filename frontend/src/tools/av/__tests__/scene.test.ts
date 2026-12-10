import { describe, it, expect } from "vitest";
import {
  detectCuts,
  frameDifferences,
  thresholdFromSensitivity,
  cutsToCsv,
  type FrameSignature,
} from "../scene";
import { computeRgbHistogram, histogramDifference } from "../histogram";

/** Synthetic frame from an explicit RGBA pixel array. */
function frameFrom(timeSec: number, rgba: Uint8ClampedArray): FrameSignature {
  return { timeSec, hist: computeRgbHistogram(rgba) };
}

/** Solid-colour frame (64 px). */
function solidFrame(timeSec: number, color: [number, number, number]): FrameSignature {
  const rgba = new Uint8ClampedArray(64 * 4);
  for (let i = 0; i < 64; i++) {
    rgba[i * 4] = color[0];
    rgba[i * 4 + 1] = color[1];
    rgba[i * 4 + 2] = color[2];
    rgba[i * 4 + 3] = 255;
  }
  return frameFrom(timeSec, rgba);
}

/**
 * Scene A: red-heavy (r ∈ [128,255]) / blue-light (b ∈ [0,127]).
 * Scene B: the opposite. Their histograms are far apart, while g matches.
 */
function scenePixels(a: boolean): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(64 * 4);
  for (let i = 0; i < 64; i++) {
    const base = (i * 2) % 128;
    const g = (i * 3) % 128;
    const b = (i * 5) % 128;
    rgba[i * 4] = a ? 128 + base : base;
    rgba[i * 4 + 1] = g;
    rgba[i * 4 + 2] = a ? b : 128 + b;
    rgba[i * 4 + 3] = 255;
  }
  return rgba;
}

/** Crossfade A → B over `steps` frames at 0.5 s spacing. */
function gradual(steps: number): FrameSignature[] {
  const A = scenePixels(true);
  const B = scenePixels(false);
  const out: FrameSignature[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const rgba = new Uint8ClampedArray(A.length);
    for (let p = 0; p < A.length; p++) {
      rgba[p] = Math.round(A[p] + (B[p] - A[p]) * t);
    }
    out.push(frameFrom(i * 0.5, rgba));
  }
  return out;
}

describe("scene detection", () => {
  it("detects an abrupt cut with its timestamp and score", () => {
    const frames = [
      solidFrame(0, [200, 30, 30]),
      solidFrame(1, [200, 30, 30]),
      solidFrame(2, [30, 30, 200]),
      solidFrame(3, [30, 30, 200]),
      solidFrame(4, [30, 200, 30]),
      solidFrame(5, [30, 200, 30]),
    ];
    const cuts = detectCuts(frames, 0.4);
    expect(cuts).toHaveLength(2);
    expect(cuts[0].timeSec).toBe(2);
    expect(cuts[0].fromIndex).toBe(1);
    expect(cuts[0].toIndex).toBe(2);
    expect(cuts[0].score).toBeGreaterThan(0.4);
    expect(cuts[1].timeSec).toBe(4);
  });

  it("does not flag a gradual dissolve as a hard cut", () => {
    const frames = gradual(20);
    const diffs = frameDifferences(frames);
    expect(diffs.length).toBe(20);
    // Every individual step stays far below the cut threshold…
    for (const d of diffs) expect(d).toBeLessThan(0.4);
    // …so nothing is reported, while the endpoints clearly differ.
    expect(detectCuts(frames, 0.4)).toHaveLength(0);
    expect(histogramDifference(frames[0].hist, frames[frames.length - 1].hist)).toBeGreaterThan(0.5);
  });

  it("returns no cuts for identical frames or too-short input", () => {
    const same = [
      solidFrame(0, [10, 10, 10]),
      solidFrame(1, [10, 10, 10]),
      solidFrame(2, [10, 10, 10]),
    ];
    expect(detectCuts(same, 0.3)).toHaveLength(0);
    expect(detectCuts([solidFrame(0, [1, 2, 3])], 0.3)).toHaveLength(0);
    expect(detectCuts([], 0.3)).toHaveLength(0);
  });

  it("enforces the minimum gap between cuts", () => {
    // Three spikes: 0.1, 0.2 (inside the dead-zone) and 5.1.
    const frames = [
      solidFrame(0, [0, 0, 0]),
      solidFrame(0.1, [128, 128, 128]),
      solidFrame(0.2, [255, 0, 0]),
      solidFrame(5, [255, 0, 0]),
      solidFrame(5.1, [0, 255, 0]),
    ];
    const cuts = detectCuts(frames, 0.2, { minGapSec: 1 });
    expect(cuts).toHaveLength(2);
    expect(cuts[0].timeSec).toBe(0.1);
    expect(cuts[1].timeSec).toBe(5.1);
    // Without the dead-zone all three would be reported.
    expect(detectCuts(frames, 0.2, { minGapSec: 0 })).toHaveLength(3);
  });

  it("maps the sensitivity slider onto a monotonic threshold", () => {
    expect(thresholdFromSensitivity(1)).toBeCloseTo(0.7, 6);
    expect(thresholdFromSensitivity(100)).toBeCloseTo(0.05, 6);
    expect(thresholdFromSensitivity(1)).toBeGreaterThan(thresholdFromSensitivity(50));
    expect(thresholdFromSensitivity(50)).toBeGreaterThan(thresholdFromSensitivity(100));
    expect(thresholdFromSensitivity(0)).toBe(thresholdFromSensitivity(1));
    expect(thresholdFromSensitivity(500)).toBe(thresholdFromSensitivity(100));
  });

  it("exports cuts as CSV", () => {
    const frames = [
      solidFrame(0, [200, 0, 0]),
      solidFrame(1, [200, 0, 0]),
      solidFrame(2, [0, 0, 200]),
    ];
    const csv = cutsToCsv(detectCuts(frames, 0.3));
    const lines = csv.trim().split("\n");
    expect(lines[0]).toBe("index,time_sec,score");
    expect(lines).toHaveLength(2);
    const [idx, time, score] = lines[1].split(",");
    expect(idx).toBe("1");
    expect(time).toBe("2.000");
    expect(Number(score)).toBeGreaterThan(0.3);
  });
});

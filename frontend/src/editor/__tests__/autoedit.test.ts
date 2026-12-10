import { describe, expect, it } from "vitest";
import { AUTO_EDIT_PRESETS, getPreset } from "../autoedit/presets";
import { generateEdit, type AutoEditOptions } from "../autoedit/sequence";
import { mulberry32, type AssetAnalysis } from "../autoedit/analyze";
import { createProject } from "../model/defaults";
import { projectDuration } from "../model/timeline";
import type { MediaAsset, Project } from "../model/types";

const V1: MediaAsset = {
  id: "v1",
  name: "beach.mp4",
  kind: "video",
  mimeType: "video/mp4",
  duration: 30,
  width: 1920,
  height: 1080,
  size: 1,
  url: "blob:v1",
};
const V2: MediaAsset = { ...V1, id: "v2", name: "city.mp4", duration: 45 };
const IMG: MediaAsset = {
  id: "i1",
  name: "photo.png",
  kind: "image",
  mimeType: "image/png",
  duration: 0,
  width: 800,
  height: 600,
  size: 1,
  url: "blob:i1",
};
const MUSIC: MediaAsset = {
  id: "m1",
  name: "track.mp3",
  kind: "audio",
  mimeType: "audio/mpeg",
  duration: 120,
  width: 0,
  height: 0,
  size: 1,
  url: "blob:m1",
};

function analysis(assetId: string, duration: number, patch: Partial<AssetAnalysis> = {}): AssetAnalysis {
  return {
    assetId,
    duration,
    scenes: [],
    motion: [],
    loudness: [],
    silence: [],
    beats: [],
    notes: [],
    ...patch,
  };
}

function opts(patch: Partial<AutoEditOptions> = {}): AutoEditOptions {
  return {
    preset: getPreset("youtube"),
    seed: 7,
    targetLength: 24,
    removePauses: false,
    musicSync: false,
    titles: false,
    musicAssetId: null,
    ...patch,
  };
}

function videoClips(p: Project): Project["tracks"][0]["clips"] {
  return p.tracks.find((t) => t.kind === "video")!.clips;
}

/** Comparable shape: ids are random, structure is not. */
function shape(p: Project) {
  return videoClips(p).map((c) => ({
    assetId: c.assetId,
    start: Number(c.start.toFixed(4)),
    duration: Number(c.duration.toFixed(4)),
    inPoint: Number(c.inPoint.toFixed(4)),
  }));
}

describe("auto-edit presets", () => {
  it("ships exactly10 uniquely-identified presets", () => {
    expect(AUTO_EDIT_PRESETS).toHaveLength(10);
    expect(new Set(AUTO_EDIT_PRESETS.map((p) => p.id)).size).toBe(10);
    for (const p of AUTO_EDIT_PRESETS) {
      expect(p.canvas.width).toBeGreaterThan(0);
      expect(p.clipLen).toBeGreaterThan(0);
      expect(p.minClip).toBeLessThan(p.clipLen);
      expect(["none", "fade"]).toContain(p.transition);
      expect(p.description.length).toBeGreaterThan(10);
    }
    expect(getPreset("does-not-exist").id).toBe("youtube");
  });
});

describe("generateEdit", () => {
  it("builds a sequential, bounded, real timeline from imported media", () => {
    const analyses = new Map([
      [V1.id, analysis(V1.id, 30)],
      [V2.id, analysis(V2.id, 45)],
    ]);
    const res = generateEdit([V1, V2], analyses, opts(), createProject());
    const clips = videoClips(res.project);
    expect(clips.length).toBeGreaterThanOrEqual(3);
    expect(projectDuration(res.project)).toBeLessThanOrEqual(24.001);
    // Sequential: each clip starts where the previous ended.
    for (let i = 1; i < clips.length; i++) {
      expect(clips[i].start).toBeCloseTo(clips[i - 1].start + clips[i - 1].duration, 5);
    }
    // In-points stay inside their source.
    for (const c of clips) {
      const src = c.assetId === V1.id ? V1 : V2;
      expect(c.inPoint).toBeGreaterThanOrEqual(0);
      expect(c.inPoint + c.duration).toBeLessThanOrEqual(src.duration + 0.001);
    }
    expect(res.stats.sources).toBeGreaterThanOrEqual(1);
    expect(res.stats.clips).toBe(clips.length);
    expect(res.stats.skipped.join(" ")).toMatch(/speech-to-text/);
    expect(res.stats.notes.join(" ")).toMatch(/fully offline/);
    // No music requested → no audio clips.
    expect(res.project.tracks.find((t) => t.kind === "audio")!.clips).toHaveLength(0);
  });

  it("is deterministic for a seed and changes when regenerated", () => {
    const analyses = new Map([[V1.id, analysis(V1.id, 30)]]);
    const a = generateEdit([V1], analyses, opts({ seed: 42 }), createProject());
    const b = generateEdit([V1], analyses, opts({ seed: 42 }), createProject());
    const c = generateEdit([V1], analyses, opts({ seed: 43 }), createProject());
    expect(shape(a.project)).toEqual(shape(b.project));
    expect(JSON.stringify(shape(a.project))).not.toBe(JSON.stringify(shape(c.project)));
  });

  it("removes silent pauses and keeps cuts out of the silence", () => {
    const an = analysis(V1.id, 30, {
      silence: [
        { start: 5, end: 10 },
        { start: 20, end: 22 },
      ],
      motion: new Array(30).fill(0.5),
    });
    const res = generateEdit([V1], new Map([[V1.id, an]]), opts({ removePauses: true }), createProject());
    expect(res.stats.silenceRemoved).toBeCloseTo(7, 5);
    for (const c of videoClips(res.project)) {
      const from = c.inPoint;
      const to = c.inPoint + c.duration;
      const overlapsSilence = (from < 10 && to > 5) || (from < 22 && to > 20);
      expect(overlapsSilence).toBe(false);
    }
  });

  it("aligns cuts to detected beats when music sync is on", () => {
    const beats: number[] = [];
    for (let t = 0; t <= 40; t += 1.6) beats.push(Number(t.toFixed(3)));
    const an = analysis(MUSIC.id, 120, { beats, loudness: new Array(120).fill(0.8) });
    const res = generateEdit(
      [V1, MUSIC],
      new Map([[V1.id, analysis(V1.id, 30)], [MUSIC.id, an]]),
      opts({ preset: getPreset("music-video"), musicSync: true, musicAssetId: MUSIC.id }),
      createProject(),
    );
    expect(res.stats.totalBeats).toBeGreaterThan(10);
    expect(res.stats.beatsAligned).toBeGreaterThan(0);
    // The music asset becomes a real audio clip.
    const audioClips = res.project.tracks.find((t) => t.kind === "audio")!.clips;
    expect(audioClips).toHaveLength(1);
    expect(audioClips[0].assetId).toBe(MUSIC.id);
  });

  it("creates editable title clips for title presets", () => {
    const res = generateEdit(
      [V1, IMG],
      new Map([[V1.id, analysis(V1.id, 30)]]),
      opts({ titles: true, preset: getPreset("youtube"), targetLength: 20 }),
      createProject(),
    );
    const textClips = res.project.tracks.find((t) => t.kind === "text")!.clips;
    expect(textClips).toHaveLength(2); // opening + closing
    expect(res.newAssets).toHaveLength(2);
    expect(textClips[0].text?.value.length).toBeGreaterThan(0);
    // Title track never overlaps the end of the timeline.
    expect(textClips[1].start + textClips[1].duration).toBeLessThanOrEqual(
      projectDuration(res.project) + 0.001,
    );
  });

  it("keeps chronological presets in source order", () => {
    const res = generateEdit(
      [V1, V2],
      new Map([
        [V1.id, analysis(V1.id, 30)],
        [V2.id, analysis(V2.id, 45)],
      ]),
      opts({ preset: getPreset("documentary"), targetLength: 30 }),
      createProject(),
    );
    const order = videoClips(res.project).map((c) => c.assetId);
    const firstV2 = order.indexOf("v2");
    const lastV1 = order.lastIndexOf("v1");
    expect(firstV2).toBeGreaterThan(-1);
    expect(lastV1).toBeLessThan(firstV2);
  });

  it("re-frames to the preset canvas (portrait presets)", () => {
    const res = generateEdit(
      [V1],
      new Map([[V1.id, analysis(V1.id, 30)]]),
      opts({ preset: getPreset("tiktok"), targetLength: 12 }),
      createProject(),
    );
    expect(res.project.canvasSize).toEqual({ width: 1080, height: 1920 });
  });

  it("refuses to fake an edit without media", () => {
    expect(() => generateEdit([], new Map(), opts(), createProject())).toThrow(/No video or images/);
  });

  it("uses images as still segments", () => {
    const res = generateEdit([IMG], new Map(), opts({ targetLength: 10 }), createProject());
    const clips = videoClips(res.project);
    expect(clips.every((c) => c.assetId === IMG.id)).toBe(true);
    expect(clips.some((c) => c.duration > 0)).toBe(true);
  });
});

describe("mulberry32", () => {
  it("replays the same sequence for the same seed", () => {
    const a = mulberry32(9);
    const b = mulberry32(9);
    const seqA = [a(), a(), a()];
    const seqB = [b(), b(), b()];
    expect(seqA).toEqual(seqB);
    expect(mulberry32(10)()).not.toBe(seqA[0]);
  });
});

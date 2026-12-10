/**
 * Auto-edit sequencer: turns imported media + local analysis into a REAL,
 * editable timeline project (clips, tracks, transitions, titles, music).
 *
 * The same function backs "Generate My Video" and its Regenerate button —
 * given the same seed it produces the same edit, so results are testable
 * and reproducible. Every decision is recorded honestly in `stats`.
 */

import type { MediaAsset, Project } from "../model/types";
import { createClip, createProject, createTextAsset, defaultTextContent } from "../model/defaults";
import { addClip } from "../model/ops";
import { mulberry32, type AssetAnalysis } from "./analyze";
import type { AutoEditPreset } from "./presets";

export interface AutoEditOptions {
  preset: AutoEditPreset;
  seed: number;
  /** Target timeline length in seconds. */
  targetLength: number;
  removePauses: boolean;
  musicSync: boolean;
  titles: boolean;
  /** Audio asset placed as the background music track (null = none). */
  musicAssetId: string | null;
}

export interface AutoEditStats {
  clips: number;
  cuts: number;
  sources: number;
  sceneSplits: number;
  silenceRemoved: number;
  beatsAligned: number;
  totalBeats: number;
  duration: number;
  /** Steps that could not run (honest, never faked). */
  skipped: string[];
  /** What the analysis actually found / decided. */
  notes: string[];
}

export interface AutoEditResult {
  project: Project;
  /** Text assets created for titles — merge these into the media bin. */
  newAssets: MediaAsset[];
  stats: AutoEditStats;
}

interface Segment {
  assetId: string;
  srcStart: number;
  dur: number;
  score: number;
}

interface Chosen {
  seg: Segment;
  dur: number;
  /** Source seconds available for this segment (capacity for beat stretching). */
  avail: number;
}

const MAX_CLIPS = 48;
const BEAT_TOLERANCE = 0.45;
const MIN_CUT = 0.4;

/** Average of a per-second bucket array over [from, to). */
function bucketAvg(arr: number[] | undefined, from: number, to: number): number {
  if (!arr || arr.length === 0) return 0;
  const a = Math.max(0, Math.floor(from));
  const b = Math.min(arr.length - 1, Math.floor(to - 0.001));
  if (b < a) return arr[Math.min(arr.length - 1, a)] ?? 0;
  let sum = 0;
  for (let i = a; i <= b; i++) sum += arr[i];
  return sum / (b - a + 1);
}

/** Highlight score of a source range: motion + loudness, 0..1. */
function rangeScore(an: AssetAnalysis | undefined, from: number, to: number): number {
  if (!an) return 0.5;
  const motion = bucketAvg(an.motion, from, to);
  const loud = bucketAvg(an.loudness, from, to);
  if (an.motion.length === 0 && an.loudness.length === 0) return 0.5;
  return motion * 0.6 + loud * 0.4;
}

/** Plan the raw segments of one source asset (pause removal + scene cuts). */
function planSegments(
  asset: MediaAsset,
  an: AssetAnalysis | undefined,
  opts: AutoEditOptions,
  preset: AutoEditPreset,
): { segments: Segment[]; silenceRemoved: number; sceneSplits: number } {
  const duration = (an?.duration || asset.duration) > 0 ? an?.duration || asset.duration : 3;
  let silenceRemoved = 0;
  let ranges: { start: number; end: number }[];

  if (opts.removePauses && an && an.silence.length > 0) {
    let cursor = 0;
    const kept: { start: number; end: number }[] = [];
    for (const s of an.silence) {
      const start = Math.max(0, Math.min(duration, s.start));
      const end = Math.max(0, Math.min(duration, s.end));
      if (start > cursor + 0.05) kept.push({ start: cursor, end: start });
      silenceRemoved += Math.max(0, end - start);
      cursor = Math.max(cursor, end);
    }
    if (cursor < duration - 0.05) kept.push({ start: cursor, end: duration });
    ranges = kept.filter((r) => r.end - r.start >= MIN_CUT);
    if (ranges.length === 0) ranges = [{ start: 0, end: duration }];
  } else {
    ranges = [{ start: 0, end: duration }];
  }

  // Split at detected scene changes inside each range.
  const scenes = an?.scenes ?? [];
  const rough: Segment[] = [];
  let sceneSplits = 0;
  for (const r of ranges) {
    const cuts = scenes.filter((t) => t > r.start + 0.6 && t < r.end - 0.6);
    let prev = r.start;
    for (const c of cuts) {
      if (rough.length >= MAX_CLIPS * 2) break;
      rough.push({ assetId: asset.id, srcStart: prev, dur: c - prev, score: rangeScore(an, prev, c) });
      prev = c;
      sceneSplits++;
    }
    rough.push({ assetId: asset.id, srcStart: prev, dur: r.end - prev, score: rangeScore(an, prev, r.end) });
  }

  // Evenly split remaining long segments so all footage stays reachable.
  const maxPart = preset.clipLen * 3;
  const segments: Segment[] = [];
  for (const s of rough) {
    if (s.dur > maxPart) {
      const n = Math.min(8, Math.ceil(s.dur / maxPart));
      const part = s.dur / n;
      for (let i = 0; i < n; i++) {
        const from = s.srcStart + i * part;
        segments.push({
          assetId: s.assetId,
          srcStart: from,
          dur: part,
          score: rangeScore(an, from, from + part),
        });
      }
    } else {
      segments.push(s);
    }
  }
  return { segments, silenceRemoved, sceneSplits };
}

/**
 * Build a complete auto-edited project from imported media and analysis.
 * Throws only when there is genuinely nothing to edit.
 */
export function generateEdit(
  assets: readonly MediaAsset[],
  analyses: ReadonlyMap<string, AssetAnalysis>,
  opts: AutoEditOptions,
  current: Project,
): AutoEditResult {
  const { preset } = opts;
  const rand = mulberry32(opts.seed);
  const skipped: string[] = [];
  const notes: string[] = [];

  const media = assets.filter(
    (a) => a.url && a.mimeType !== "text/kaleido" && (a.kind === "video" || a.kind === "image"),
  );
  if (media.length === 0) {
    throw new Error("No video or images to edit — import media first.");
  }

  // ---------- segment planning ----------
  let silenceRemoved = 0;
  let sceneSplits = 0;
  const all: Segment[] = [];
  for (const asset of media) {
    if (asset.kind === "image") {
      all.push({ assetId: asset.id, srcStart: 0, dur: preset.imageLen, score: 0.5 });
      continue;
    }
    const planned = planSegments(asset, analyses.get(asset.id), opts, preset);
    silenceRemoved += planned.silenceRemoved;
    sceneSplits += planned.sceneSplits;
    all.push(...planned.segments);
  }
  if (all.length === 0) throw new Error("Analysis produced no editable segments.");

  // ---------- ordering ----------
  let ordered: Segment[];
  if (preset.chronological) {
    const order = new Map(media.map((a, i) => [a.id, i]));
    ordered = [...all].sort(
      (a, b) => (order.get(a.assetId) ?? 0) - (order.get(b.assetId) ?? 0) || a.srcStart - b.srcStart,
    );
  } else {
    const keyed = all.map((s) => ({
      s,
      k: s.score * (1 - preset.randomness) + rand() * preset.randomness,
    }));
    keyed.sort((a, b) => b.k - a.k);
    ordered = keyed.map((x) => x.s);
    // Avoid the same source twice in a row when alternatives exist.
    for (let i = 1; i < ordered.length; i++) {
      if (ordered[i].assetId !== ordered[i - 1].assetId) continue;
      for (let j = i + 1; j < ordered.length; j++) {
        if (ordered[j].assetId !== ordered[i - 1].assetId) {
          const tmp = ordered[i];
          ordered[i] = ordered[j];
          ordered[j] = tmp;
          break;
        }
      }
    }
  }

  // ---------- duration assignment ----------
  const chosen: Chosen[] = [];
  let remaining = opts.targetLength;
  for (const seg of ordered) {
    if (remaining < preset.minClip * 0.75 || chosen.length >= MAX_CLIPS) break;
    const want = preset.clipLen * (1 + (rand() * 2 - 1) * preset.jitter);
    const dur = Math.max(
      preset.minClip,
      Math.min(want, preset.clipLen * 2, seg.dur, remaining),
    );
    if (dur < preset.minClip * 0.6) continue;
    chosen.push({ seg, dur, avail: seg.dur });
    remaining -= dur;
  }
  if (chosen.length === 0) throw new Error("Could not place any clips at this target length.");

  // ---------- beat alignment ----------
  let beats: number[] = [];
  let beatSource = "";
  if (opts.musicSync && preset.musicSync) {
    const music = opts.musicAssetId ? analyses.get(opts.musicAssetId) : undefined;
    if (music && music.beats.length > 0) {
      beats = music.beats;
      const asset = assets.find((a) => a.id === opts.musicAssetId);
      beatSource = asset?.name ?? "background music";
    } else {
      // Fall back to the asset with the most detected onsets.
      let best: AssetAnalysis | undefined;
      for (const an of analyses.values()) {
        if (an.beats.length > (best?.beats.length ?? 0)) best = an;
      }
      if (best && best.beats.length >= 4) {
        beats = best.beats;
        beatSource = assets.find((a) => a.id === best?.assetId)?.name ?? "source audio";
      }
    }
    if (beats.length === 0) {
      skipped.push("Beat sync: no decodable audio onsets found — cuts use pacing only.");
    }
  }
  if (!opts.musicSync) skipped.push("Beat sync: disabled for this run.");
  else if (!preset.musicSync) skipped.push(`Beat sync: not used by the “${preset.label}” preset.`);

  let beatsAligned = 0;
  if (beats.length > 0) {
    let beatIdx = 0;
    let acc = 0;
    for (let i = 0; i < chosen.length; i++) {
      const start = acc;
      if (i > 0) {
        while (beatIdx < beats.length && beats[beatIdx] < start - BEAT_TOLERANCE) beatIdx++;
        const candidate =
          beatIdx < beats.length && Math.abs(beats[beatIdx] - start) <= BEAT_TOLERANCE
            ? beats[beatIdx]
            : beatIdx + 1 < beats.length && Math.abs(beats[beatIdx + 1] - start) <= BEAT_TOLERANCE
              ? beats[beatIdx + 1]
              : null;
        if (candidate !== null) {
          const delta = candidate - start;
          const prev = chosen[i - 1];
          const canGrow = prev.avail - prev.dur;
          if (delta <= canGrow + 1e-6 && prev.dur + delta >= MIN_CUT) {
            prev.dur += delta;
            beatsAligned++;
          }
        }
      }
      acc += chosen[i].dur;
    }
  }

  // ---------- build the project ----------
  const project = createProject({
    name:
      current.name && current.name !== "Untitled project"
        ? `${current.name} · ${preset.label}`
        : `${preset.label} edit`,
    canvasSize: preset.canvas,
    fps: current.fps,
  });
  const newAssets: MediaAsset[] = [];
  const videoTrack = project.tracks.find((tr) => tr.kind === "video")!;
  const audioTrack = project.tracks.find((tr) => tr.kind === "audio")!;
  const textTrack = project.tracks.find((tr) => tr.kind === "text")!;

  let working = project;
  let total = 0;
  for (const c of chosen) {
    const fadeIn = total > 0 && preset.transition === "fade";
    const clip = createClip({
      assetId: c.seg.assetId,
      start: total,
      duration: c.dur,
      inPoint: c.seg.srcStart,
      filters: [...preset.filters],
      transitionIn: fadeIn
        ? { type: "fade", duration: Math.min(preset.transitionDur, c.dur / 3) }
        : { type: "none", duration: 0 },
      transitionOut: { type: "none", duration: 0 },
    });
    working = addClip(working, videoTrack.id, clip);
    total += c.dur;
  }

  // Background music track (trimmed to the edit's length).
  if (opts.musicAssetId) {
    const music = assets.find((a) => a.id === opts.musicAssetId);
    if (music) {
      const musicDur = music.duration > 0 ? Math.min(music.duration, total) : total;
      working = addClip(
        working,
        audioTrack.id,
        createClip({ assetId: music.id, start: 0, duration: musicDur, volume: 0.8 }),
      );
      if (music.duration > 0 && music.duration < total) {
        notes.push(
          `Music “${music.name}” is shorter than the edit (${music.duration.toFixed(1)}s of ${total.toFixed(1)}s) — no loop is invented.`,
        );
      }
    }
  }

  // Title cards (real text clips — editable after accepting).
  if (opts.titles && preset.titles !== "none" && total > 1.5) {
    const baseStyle = defaultTextContent().style;
    const titleValue =
      current.name && current.name !== "Untitled project" ? current.name : preset.label;
    const titleAsset = createTextAsset("Auto title");
    newAssets.push(titleAsset);
    const openDur = Math.min(3, total * 0.25);
    working = addClip(
      working,
      textTrack.id,
      createClip({
        assetId: titleAsset.id,
        start: 0,
        duration: openDur,
        text: { value: titleValue, style: { ...baseStyle, fontSize: 10, bold: true } },
      }),
    );
    if (preset.titles === "opening-closing" && total > openDur + 3) {
      const closeAsset = createTextAsset("Auto closing");
      newAssets.push(closeAsset);
      const closeDur = Math.min(2.5, total * 0.2);
      working = addClip(
        working,
        textTrack.id,
        createClip({
          assetId: closeAsset.id,
          start: total - closeDur,
          duration: closeDur,
          text: { value: "Thanks for watching", style: { ...baseStyle, fontSize: 7 } },
        }),
      );
    }
  }

  // ---------- honest reporting ----------
  skipped.push(
    "Auto captions: speech-to-text runs on the optional backend; no transcription model ships in this browser — caption generation skipped.",
  );
  notes.push(
    `Ordered by ${preset.chronological ? "source order" : "highlight score"} · ` +
      `${sceneSplits} scene splits · ${silenceRemoved.toFixed(1)}s of silence removed.`,
  );
  if (beatsAligned > 0 && beats.length > 0) {
    notes.push(`${beatsAligned} cuts aligned to ${beats.length} detected beats in “${beatSource}”.`);
  }
  notes.push(
    "Analysis is classical signal processing (frame histograms, RMS energy, onset flux) running fully offline — no cloud AI model is involved.",
  );
  for (const an of analyses.values()) {
    for (const n of an.notes) if (!notes.includes(n)) notes.push(n);
  }

  return {
    project: working,
    newAssets,
    stats: {
      clips: chosen.length,
      cuts: Math.max(0, chosen.length - 1),
      sources: new Set(chosen.map((c) => c.seg.assetId)).size,
      sceneSplits,
      silenceRemoved,
      beatsAligned,
      totalBeats: beats.length,
      duration: total,
      skipped,
      notes,
    },
  };
}

import { describe, expect, it, beforeEach } from "vitest";
import {
  addClip,
  addTrack,
  deleteClip,
  duplicateClip,
  findClip,
  moveClip,
  removeClip,
  removeClipsForAsset,
  removeTrack,
  renameProject,
  reorderTracks,
  setSpeed,
  splitClipAt,
  trimClip,
  updateClip,
  updateTrack,
} from "../model/ops";
import { createClip, createProject } from "../model/defaults";
import type { Project } from "../model/types";
import { clipIn, freshProject, snap, trackOf, useSequentialIds, withClip } from "./helpers";

beforeEach(() => {
  useSequentialIds();
});

describe("addClip", () => {
  it("appends and keeps clips sorted by start", () => {
    let p = freshProject();
    const a = createClip({ assetId: "a", start: 5, duration: 2 });
    const b = createClip({ assetId: "b", start: 0, duration: 2 });
    p = addClip(p, "track-video", a);
    p = addClip(p, "track-video", b);
    expect(trackOf(p, "video").clips.map((c) => c.id)).toEqual([b.id, a.id]);
  });

  it("rejects unknown tracks, duplicate ids and locked tracks", () => {
    let p = freshProject();
    const clip = createClip({ assetId: "a" });
    expect(addClip(p, "nope", clip)).toBe(p);
    p = addClip(p, "track-video", clip);
    expect(addClip(p, "track-video", clip)).toBe(p);
    p = updateTrack(p, "track-video", { locked: true });
    const other = createClip({ assetId: "b" });
    expect(addClip(p, "track-video", other)).toBe(p);
  });

  it("honours an explicit index", () => {
    let p = freshProject();
    const a = createClip({ assetId: "a", start: 0 });
    const b = createClip({ assetId: "b", start: 1 });
    const mid = createClip({ assetId: "m", start: 0.5 });
    p = addClip(p, "track-video", a);
    p = addClip(p, "track-video", b);
    p = addClip(p, "track-video", mid, { index: 1 });
    expect(trackOf(p, "video").clips.map((c) => c.assetId)).toEqual(["a", "m", "b"]);
  });
});

describe("removeClip / deleteClip", () => {
  it("removes the clip and is an alias for deleteClip", () => {
    const { project, clipId } = withClip(freshProject(), "video", { assetId: "a" });
    const after = removeClip(project, clipId);
    expect(trackOf(after, "video").clips).toHaveLength(0);
    expect(deleteClip(after, clipId)).toBe(after);
  });

  it("is a no-op for unknown ids and locked tracks", () => {
    const { project, clipId } = withClip(freshProject(), "video", { assetId: "a" });
    expect(removeClip(project, "missing")).toBe(project);
    const locked = updateTrack(project, "track-video", { locked: true });
    expect(removeClip(locked, clipId)).toBe(locked);
  });

  it("removeClipsForAsset clears every referencing clip", () => {
    let p = freshProject();
    p = addClip(p, "track-video", createClip({ assetId: "x" }));
    p = addClip(p, "track-audio", createClip({ assetId: "x" }));
    p = addClip(p, "track-overlay", createClip({ assetId: "y" }));
    const after = removeClipsForAsset(p, "x");
    expect(after.tracks.flatMap((t) => t.clips).map((c) => c.assetId)).toEqual(["y"]);
    expect(removeClipsForAsset(p, "missing")).toBe(p);
  });
});

describe("splitClipAt", () => {
  it("produces two halves with correct start/duration/inPoint", () => {
    const { project, clipId } = withClip(freshProject(), "video", {
      assetId: "a",
      start: 2,
      duration: 8,
      inPoint: 1,
    });
    const res = splitClipAt(project, 5);
    expect(res).not.toBeNull();
    const clips = trackOf(res!.project, "video").clips;
    expect(clips).toHaveLength(2);
    const left = clips.find((c) => c.id === clipId)!;
    const right = clips.find((c) => c.id !== clipId)!;
    expect(left.start).toBe(2);
    expect(left.duration).toBe(3);
    expect(left.inPoint).toBe(1);
    expect(right.start).toBe(5);
    expect(right.duration).toBe(5);
    // source consumed by the left half: (5 - 2) * speed(1)
    expect(right.inPoint).toBe(4);
    expect(res!.createdIds).toEqual([right.id]);
    expect(res!.splitIds).toEqual([clipId]);
  });

  it("advances inPoint by speed-scaled source time", () => {
    const { project, clipId } = withClip(freshProject(), "video", {
      assetId: "a",
      start: 0,
      duration: 10,
      inPoint: 2,
      speed: 2,
    });
    const res = splitClipAt(project, 4)!;
    const right = trackOf(res.project, "video").clips.find((c) => c.id !== clipId)!;
    expect(right.inPoint).toBe(2 + 4 * 2); // 10
    expect(right.speed).toBe(2);
    expect(right.duration).toBe(6);
    expect(splitClipAt(res.project, 2, clipId)).not.toBeNull();
  });

  it("splits every spanning clip across tracks when no clipId is given", () => {
    let p = freshProject();
    p = addClip(p, "track-video", createClip({ assetId: "v", start: 0, duration: 10 }));
    p = addClip(p, "track-audio", createClip({ assetId: "s", start: 0, duration: 10 }));
    p = addClip(p, "track-overlay", createClip({ assetId: "o", start: 6, duration: 10 }));
    const res = splitClipAt(p, 5)!;
    expect(res.createdIds).toHaveLength(2); // video + audio (overlay starts later)
    expect(trackOf(res.project, "video").clips).toHaveLength(2);
    expect(trackOf(res.project, "audio").clips).toHaveLength(2);
    expect(trackOf(res.project, "overlay").clips).toHaveLength(1);
  });

  it("splits only the requested clip when clipId is given", () => {
    let p = freshProject();
    p = addClip(p, "track-video", createClip({ assetId: "v", start: 0, duration: 10 }));
    p = addClip(p, "track-audio", createClip({ assetId: "s", start: 0, duration: 10 }));
    const videoClip = trackOf(p, "video").clips[0];
    const res = splitClipAt(p, 5, videoClip.id)!;
    expect(res.createdIds).toHaveLength(1);
    expect(trackOf(res.project, "audio").clips).toHaveLength(1);
    expect(splitClipAt(res.project, 6, trackOf(res.project, "audio").clips[0].id)).not.toBeNull();
  });

  it("returns null outside a clip or when a side would be sub-frame", () => {
    const { project, clipId } = withClip(freshProject(), "video", {
      assetId: "a",
      start: 0,
      duration: 1,
    });
    expect(splitClipAt(project, 5)).toBeNull();
    expect(splitClipAt(project, 0)).toBeNull();
    expect(splitClipAt(project, 1)).toBeNull();
    // 30fps → 1/30s minimum side; 0.01s from the start is too close.
    expect(splitClipAt(project, 0.01)).toBeNull();
    expect(splitClipAt(project, 0.999)).toBeNull();
    expect(splitClipAt(project, 0.5)).not.toBeNull();
    expect(trackOf(project, "video").clips[0].id).toBe(clipId);
  });

  it("does not mutate the input project", () => {
    const { project } = withClip(freshProject(), "video", { assetId: "a", start: 0, duration: 10 });
    const before = snap(project);
    splitClipAt(project, 5);
    expect(snap(project)).toBe(before);
  });
});

describe("trimClip", () => {
  it("lengthens/shortens the end and keeps inPoint", () => {
    const { project, clipId } = withClip(freshProject(), "video", {
      assetId: "a",
      start: 0,
      duration: 4,
      inPoint: 3,
    });
    const longer = trimClip(project, clipId, "end", 2);
    expect(clipIn(longer, clipId).duration).toBe(6);
    expect(clipIn(longer, clipId).inPoint).toBe(3);
    const shorter = trimClip(project, clipId, "end", -1.5);
    expect(clipIn(shorter, clipId).duration).toBe(2.5);
  });

  it("clamps the end by min duration and available source", () => {
    const { project, clipId } = withClip(freshProject(), "video", {
      assetId: "a",
      start: 0,
      duration: 4,
      speed: 2,
    });
    // source available = 4s of timeline at speed 2 → 8s source → max 4s more
    const capped = trimClip(project, clipId, "end", 100, { maxSourceDuration: 8 });
    expect(clipIn(capped, clipId).duration).toBe(4);
    const clampedSmall = trimClip(project, clipId, "end", -100, { minDuration: 0.5 });
    expect(clipIn(clampedSmall, clipId).duration).toBe(0.5);
  });

  it("ripples later clips when the end changes", () => {
    let p = freshProject();
    p = addClip(p, "track-video", createClip({ assetId: "a", start: 0, duration: 4 }));
    p = addClip(p, "track-video", createClip({ assetId: "b", start: 4, duration: 4 }));
    const first = trackOf(p, "video").clips[0];
    const rippled = trimClip(p, first.id, "end", 2, { ripple: true });
    const clips = trackOf(rippled, "video").clips;
    expect(clips[0].duration).toBe(6);
    expect(clips[1].start).toBe(6);
    const noRipple = trimClip(p, first.id, "end", 2);
    expect(trackOf(noRipple, "video").clips[1].start).toBe(4);
  });

  it("ripples earlier clips when the start is trimmed back", () => {
    let p = freshProject();
    p = addClip(p, "track-video", createClip({ assetId: "a", start: 4, duration: 4, inPoint: 2 }));
    p = addClip(p, "track-video", createClip({ assetId: "b", start: 8, duration: 4 }));
    const first = trackOf(p, "video").clips[0];
    const rippled = trimClip(p, first.id, "start", -2, { ripple: true }); // extend backwards
    const clips = trackOf(rippled, "video").clips;
    expect(clips[0].start).toBe(2);
    expect(clips[0].duration).toBe(6);
    expect(clips[1].start).toBe(6);
  });

  it("moves the start forward with inPoint tracking source consumption", () => {
    const { project, clipId } = withClip(freshProject(), "video", {
      assetId: "a",
      start: 2,
      duration: 6,
      inPoint: 5,
      speed: 2,
    });
    const trimmed = trimClip(project, clipId, "start", 1.5);
    const c = clipIn(trimmed, clipId);
    expect(c.start).toBe(3.5);
    expect(c.duration).toBe(4.5);
    expect(c.inPoint).toBe(5 + 1.5 * 2); // 8
  });

  it("clamps start trimming so inPoint never goes below zero or start below 0", () => {
    const { project, clipId } = withClip(freshProject(), "video", {
      assetId: "a",
      start: 1,
      duration: 4,
      inPoint: 1,
      speed: 2,
    });
    const c1 = clipIn(trimClip(project, clipId, "start", -99), clipId);
    // max backward = inPoint / speed = 0.5
    expect(c1.inPoint).toBeCloseTo(0, 6);
    expect(c1.start).toBeCloseTo(0.5, 6);

    const c2 = clipIn(trimClip(project, clipId, "start", 99), clipId);
    // max forward = duration - minDuration, but also start >= 0 (not binding here)
    expect(c2.duration).toBeCloseTo(1 / 30, 6);
    expect(c2.start).toBeCloseTo(1 + 4 - 1 / 30, 6);
    expect(c2.inPoint).toBeCloseTo(1 + (4 - 1 / 30) * 2, 6);
  });

  it("is a no-op for zero delta, unknown ids and locked tracks", () => {
    const { project, clipId } = withClip(freshProject(), "video", { assetId: "a" });
    expect(trimClip(project, clipId, "end", 0)).toBe(project);
    expect(trimClip(project, "missing", "end", 1)).toBe(project);
    const locked = updateTrack(project, "track-video", { locked: true });
    expect(trimClip(locked, clipId, "end", 1)).toBe(locked);
  });
});

describe("moveClip", () => {
  it("moves and clamps at zero", () => {
    const { project, clipId } = withClip(freshProject(), "video", { assetId: "a", start: 1, duration: 2 });
    expect(clipIn(moveClip(project, clipId, 7), clipId).start).toBe(7);
    expect(clipIn(moveClip(project, clipId, -5), clipId).start).toBe(0);
  });

  it("snaps to targets within the threshold", () => {
    const { project, clipId } = withClip(freshProject(), "video", { assetId: "a", start: 0, duration: 2 });
    const snapped = moveClip(project, clipId, 5.1, {
      snapTargets: [5],
      snapThreshold: 0.3,
    });
    expect(clipIn(snapped, clipId).start).toBe(5);
    const untouched = moveClip(project, clipId, 5.9, {
      snapTargets: [5],
      snapThreshold: 0.3,
    });
    expect(clipIn(untouched, clipId).start).toBe(5.9);
  });

  it("snaps by whichever edge is closer", () => {
    const { project, clipId } = withClip(freshProject(), "video", { assetId: "a", start: 0, duration: 4 });
    // start at 3.8 → end at 7.8; target 8 is 0.2 from the end vs 0.2... use 3.9
    const moved = moveClip(project, clipId, 3.9, { snapTargets: [4], snapThreshold: 0.3 });
    // head distance 0.1, tail distance |7.9 - 4| — head wins
    expect(clipIn(moved, clipId).start).toBe(4);
    const moved2 = moveClip(project, clipId, 0.25, { snapTargets: [0.5], snapThreshold: 0.3 });
    expect(clipIn(moved2, clipId).start).toBeCloseTo(0.5, 6);
  });

  it("moves to another track of the same kind only", () => {
    let p = freshProject();
    p = addTrack(p, "video", "Video 2").project;
    const { project, clipId } = withClip(p, "video", { assetId: "a" });
    const target = project.tracks.filter((t) => t.kind === "video")[1];
    const moved = moveClip(project, clipId, 0, { toTrackId: target.id });
    expect(trackOf(moved, "video").clips).toHaveLength(0);
    expect(moved.tracks.filter((t) => t.kind === "video")[1].clips).toHaveLength(1);
    // different kind is rejected
    expect(moveClip(project, clipId, 0, { toTrackId: "track-audio" })).toBe(project);
    // unknown target rejected
    expect(moveClip(project, clipId, 0, { toTrackId: "nope" })).toBe(project);
  });

  it("rejects moves into locked tracks", () => {
    let p = freshProject();
    p = addTrack(p, "video", "Video 2").project;
    const { project, clipId } = withClip(p, "video", { assetId: "a" });
    const targetId = project.tracks.filter((t) => t.kind === "video")[1].id;
    const locked = updateTrack(project, targetId, { locked: true });
    expect(moveClip(locked, clipId, 0, { toTrackId: targetId })).toBe(locked);
  });
});

describe("duplicateClip", () => {
  it("appends a copy right after the original", () => {
    const { project, clipId } = withClip(freshProject(), "video", {
      assetId: "a",
      start: 2,
      duration: 3,
      text: { value: "hi", style: { fontSize: 10 } as never },
      filters: ["sepia"],
    });
    const res = duplicateClip(project, clipId)!;
    const clips = trackOf(res.project, "video").clips;
    expect(clips).toHaveLength(2);
    const copy = clips.find((c) => c.id === res.newClipId)!;
    expect(copy.start).toBe(5);
    expect(copy.assetId).toBe("a");
    expect(copy.id).not.toBe(clipId);
    // deep-copied mutable fields
    expect(copy.filters).not.toBe(clipIn(project, clipId).filters);
    expect(copy.filters).toEqual(["sepia"]);
  });

  it("honours an explicit offset and fails for missing/locked clips", () => {
    const { project, clipId } = withClip(freshProject(), "video", { assetId: "a", start: 0, duration: 2 });
    const res = duplicateClip(project, clipId, { offset: 10 })!;
    expect(clipIn(res.project, res.newClipId).start).toBe(10);
    expect(duplicateClip(project, "missing")).toBeNull();
    const locked = updateTrack(project, "track-video", { locked: true });
    expect(duplicateClip(locked, clipId)).toBeNull();
  });
});

describe("setSpeed", () => {
  it("adjusts duration to preserve the source range", () => {
    const { project, clipId } = withClip(freshProject(), "video", {
      assetId: "a",
      start: 0,
      duration: 4,
      speed: 1,
    });
    const fast = setSpeed(project, clipId, 2);
    expect(clipIn(fast, clipId).duration).toBe(2);
    expect(clipIn(fast, clipId).speed).toBe(2);
    const slow = setSpeed(project, clipId, 0.5);
    expect(clipIn(slow, clipId).duration).toBe(8);
  });

  it("cascades duration changes from a previous speed change", () => {
    const { project, clipId } = withClip(freshProject(), "video", { assetId: "a", duration: 4 });
    // 4s @1x covers 4s of source; @2x it is 2s; the same 4s of source at 0.5x
    // plays for 8s — speed changes always preserve the covered source range.
    const twice = setSpeed(setSpeed(project, clipId, 2), clipId, 0.5);
    expect(clipIn(twice, clipId).duration).toBe(8);
  });

  it("ripples neighbours and clamps to available source", () => {
    let p = freshProject();
    p = addClip(p, "track-video", createClip({ assetId: "a", start: 0, duration: 4 }));
    p = addClip(p, "track-video", createClip({ assetId: "b", start: 4, duration: 4 }));
    const first = trackOf(p, "video").clips[0];
    const rippled = setSpeed(p, first.id, 0.5, { ripple: true });
    const clips = trackOf(rippled, "video").clips;
    expect(clips[0].duration).toBe(8);
    expect(clips[1].start).toBe(8);
    // source of first clip is 4s; at 0.5x it may not exceed 4 / 0.5 = 8s… equal.
    const capped = setSpeed(p, first.id, 4, { maxSourceDuration: 4 });
    expect(clipIn(capped, first.id).duration).toBe(1);
  });

  it("rejects invalid speeds and same-value changes", () => {
    const { project, clipId } = withClip(freshProject(), "video", { assetId: "a" });
    expect(setSpeed(project, clipId, 0)).toBe(project);
    expect(setSpeed(project, clipId, -1)).toBe(project);
    expect(setSpeed(project, clipId, Number.NaN)).toBe(project);
    expect(setSpeed(project, clipId, 1)).toBe(project);
    expect(setSpeed(project, "missing", 2)).toBe(project);
  });
});

describe("tracks", () => {
  it("reorders within bounds and rejects out-of-range indices", () => {
    const p = freshProject();
    const kinds = (proj: Project) => proj.tracks.map((t) => t.kind);
    const moved = reorderTracks(p, 0, 2);
    expect(kinds(moved)).toEqual(["overlay", "video", "text", "audio"]);
    expect(reorderTracks(p, -1, 0)).toBe(p);
    expect(reorderTracks(p, 0, 99)).toBe(p);
    expect(reorderTracks(p, 1, 1)).toBe(p);
  });

  it("adds and removes tracks (never below one)", () => {
    const p = freshProject();
    const added = addTrack(p, "overlay", "Extra");
    expect(added.project.tracks).toHaveLength(5);
    expect(added.project.tracks[added.project.tracks.length - 1].name).toBe("Extra");
    const removed = removeTrack(added.project, added.trackId);
    expect(removed.tracks).toHaveLength(4);
    expect(removeTrack(added.project, "missing")).toBe(added.project);
    let single = createProject({ tracks: [createProject().tracks[0]] });
    single = { ...single, tracks: single.tracks.slice(0, 1) };
    expect(removeTrack(single, single.tracks[0].id)).toBe(single);
  });

  it("toggles mute/lock/visibility and renames", () => {
    const p = freshProject();
    const locked = updateTrack(p, "track-video", { locked: true, muted: true, visible: false });
    expect(trackOf(locked, "video")).toMatchObject({ locked: true, muted: true, visible: false });
    expect(updateTrack(p, "missing", { muted: true })).toBe(p);
    const named = updateTrack(p, "track-video", { name: "Main" });
    expect(trackOf(named, "video").name).toBe("Main");
  });
});

describe("updateClip (inspector patches)", () => {
  it("clamps volume/opacity and floors duration at one frame", () => {
    const { project, clipId } = withClip(freshProject(), "video", { assetId: "a" });
    const patched = updateClip(project, clipId, { volume: 5, opacity: -2, duration: 0.0001 });
    const c = clipIn(patched, clipId);
    expect(c.volume).toBe(1);
    expect(c.opacity).toBe(0);
    expect(c.duration).toBeCloseTo(1 / 30, 6);
  });

  it("clamps crop rects into the unit box and clears them with null", () => {
    const { project, clipId } = withClip(freshProject(), "video", { assetId: "a" });
    const cropped = updateClip(project, clipId, { crop: { x: -4, y: 0.5, w: 9, h: 9 } });
    expect(clipIn(cropped, clipId).crop).toEqual({ x: 0, y: 0.5, w: 1, h: 0.5 });
    const cleared = updateClip(cropped, clipId, { crop: null });
    expect(clipIn(cleared, clipId).crop).toBeUndefined();
  });

  it("merges transform and text style patches partially", () => {
    const { project, clipId } = withClip(freshProject(), "text", {
      assetId: "t",
      text: { value: "hello", style: { fontSize: 6, color: "#fff" } as never },
    });
    const patched = updateClip(project, clipId, {
      transform: { x: 10 },
      text: { style: { color: "#ff0000" } },
    });
    const c = clipIn(patched, clipId);
    expect(c.transform).toMatchObject({ x: 10, y: 0, scale: 1, rotation: 0 });
    expect(c.text!.value).toBe("hello");
    expect(c.text!.style.fontSize).toBe(6);
    expect(c.text!.style.color).toBe("#ff0000");
  });

  it("never mutates the source project", () => {
    const { project, clipId } = withClip(freshProject(), "video", { assetId: "a" });
    const before = snap(project);
    updateClip(project, clipId, { volume: 0.2, transform: { scale: 2 } });
    trimClip(project, clipId, "end", 1);
    setSpeed(project, clipId, 2);
    duplicateClip(project, clipId);
    splitClipAt(project, 1.5);
    expect(snap(project)).toBe(before);
  });
});

describe("renameProject", () => {
  it("trims and ignores empty names", () => {
    const p = freshProject();
    expect(renameProject(p, "  My Film  ").name).toBe("My Film");
    expect(renameProject(p, "   ")).toBe(p);
    expect(renameProject(p, p.name)).toBe(p);
  });
});

describe("findClip", () => {
  it("locates clips across tracks", () => {
    const { project, clipId } = withClip(freshProject(), "audio", { assetId: "s" });
    expect(findClip(project, clipId)?.assetId).toBe("s");
    expect(findClip(project, "missing")).toBeUndefined();
  });
});

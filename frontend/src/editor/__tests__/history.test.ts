import { describe, expect, it, beforeEach } from "vitest";
import {
  canRedo,
  canUndo,
  commit,
  createHistory,
  redo,
  undo,
  HISTORY_LIMIT,
} from "../model/history";
import {
  addClip,
  addTrack,
  duplicateClip,
  moveClip,
  removeClip,
  reorderTracks,
  setSpeed,
  splitClipAt,
  trimClip,
  updateClip,
} from "../model/ops";
import { createClip } from "../model/defaults";
import type { Project } from "../model/types";
import { clipIn, freshProject, trackOf, useSequentialIds, withClip } from "./helpers";

beforeEach(() => {
  useSequentialIds();
});

describe("history basics", () => {
  it("starts with nothing to undo/redo", () => {
    const h = createHistory("a");
    expect(canUndo(h)).toBe(false);
    expect(canRedo(h)).toBe(false);
    expect(undo(h)).toBe(h);
    expect(redo(h)).toBe(h);
  });

  it("commits, undoes and redoes", () => {
    const h0 = createHistory(1);
    const h1 = commit(h0, 2);
    const h2 = commit(h1, 3);
    expect(h2.present).toBe(3);
    const u1 = undo(h2);
    expect(u1.present).toBe(2);
    expect(canRedo(u1)).toBe(true);
    const u2 = undo(u1);
    expect(u2.present).toBe(1);
    expect(canUndo(u2)).toBe(false);
    expect(redo(u2).present).toBe(2);
    expect(redo(redo(u2)).present).toBe(3);
  });

  it("clears the redo stack on a new commit", () => {
    let h = commit(createHistory(1), 2);
    h = undo(h);
    expect(canRedo(h)).toBe(true);
    h = commit(h, 9);
    expect(canRedo(h)).toBe(false);
    expect(h.present).toBe(9);
  });

  it("ignores no-op commits", () => {
    const h = createHistory("x");
    expect(commit(h, "x")).toBe(h);
  });

  it("caps history depth at the limit", () => {
    let h = createHistory(0, 3);
    for (let i = 1; i <= 5; i++) h = commit(h, i);
    expect(h.past).toHaveLength(3);
    expect(h.past).toEqual([2, 3, 4]);
    let depth = 0;
    while (canUndo(h)) {
      h = undo(h);
      depth++;
    }
    expect(depth).toBe(3);
    expect(h.present).toBe(2);
  });

  it("defaults to HISTORY_LIMIT depth", () => {
    let h = createHistory(0);
    for (let i = 1; i <= HISTORY_LIMIT + 20; i++) h = commit(h, i);
    expect(h.past).toHaveLength(HISTORY_LIMIT);
  });

  it("coalesces consecutive commits with the same key", () => {
    const h0 = createHistory(0);
    const h1 = commit(h0, 1, { coalesceKey: "volume" });
    const h2 = commit(h1, 2, { coalesceKey: "volume" });
    const h3 = commit(h2, 3, { coalesceKey: "volume" });
    expect(h3.past).toHaveLength(1);
    expect(h3.past[0]).toBe(0);
    expect(undo(h3).present).toBe(0);
  });

  it("does not coalesce across different keys or outside the window", () => {
    const h0 = createHistory(0);
    const h1 = commit(h0, 1, { coalesceKey: "volume" });
    const h2 = commit(h1, 2, { coalesceKey: "opacity" });
    expect(h2.past).toHaveLength(2);
    const h3 = commit(h2, 3, { coalesceKey: "opacity", coalesceMs: -1 });
    expect(h3.past).toHaveLength(3);
    // an unkeyed commit breaks the chain too
    const h4 = commit(h3, 4);
    const h5 = commit(h4, 5, { coalesceKey: "opacity" });
    expect(h5.past).toHaveLength(5);
  });

  it("coalescing still allows a full round-trip", () => {
    const h0 = createHistory(10);
    let h = h0;
    for (const v of [11, 12, 13]) h = commit(h, v, { coalesceKey: "drag" });
    expect(h.present).toBe(13);
    expect(undo(h).present).toBe(10);
    expect(redo(undo(h)).present).toBe(13);
  });
});

/** Round-trip helper: apply `op`, undo back to the original, redo forward. */
function roundTrip(p0: Project, op: (p: Project) => Project, label: string): void {
  const h0 = createHistory(p0);
  const p1 = op(p0);
  const h1 = commit(h0, p1);
  const undone = undo(h1);
  expect(undone.present, `${label} — undo returns the original`).toEqual(p0);
  const redone = redo(undone);
  expect(redone.present, `${label} — redo returns the edited state`).toEqual(p1);
}

describe("undo/redo round-trips for every operation", () => {
  it("addClip", () => {
    const p0 = freshProject();
    roundTrip(p0, (p) => addClip(p, "track-video", createClip({ assetId: "v", start: 1 })), "addClip");
  });

  it("removeClip", () => {
    const { project, clipId } = withClip(freshProject(), "video", { assetId: "v" });
    roundTrip(project, (p) => removeClip(p, clipId), "removeClip");
  });

  it("splitClipAt", () => {
    const { project, clipId } = withClip(freshProject(), "video", {
      assetId: "v",
      start: 0,
      duration: 10,
      speed: 1.5,
      inPoint: 1,
    });
    const h0 = createHistory(project);
    const res = splitClipAt(project, 4)!;
    const h1 = commit(h0, res.project);
    expect(undo(h1).present).toEqual(project);
    const redone = redo(undo(h1));
    expect(redone.present).toEqual(res.project);
    expect(redone.present.tracks.find((t) => t.kind === "video")!.clips).toHaveLength(2);
    expect(clipIn(redone.present, res.createdIds[0]).inPoint).toBeCloseTo(1 + 4 * 1.5, 6);
    expect(clipIn(redone.present, clipId).duration).toBe(4);
  });

  it("trimClip end with ripple", () => {
    let p0 = freshProject();
    p0 = addClip(p0, "track-video", createClip({ assetId: "a", start: 0, duration: 4 }));
    p0 = addClip(p0, "track-video", createClip({ assetId: "b", start: 4, duration: 4 }));
    const first = trackOf(p0, "video").clips[0];
    roundTrip(p0, (p) => trimClip(p, first.id, "end", 2, { ripple: true }), "trim end ripple");
  });

  it("trimClip start with ripple", () => {
    let p0 = freshProject();
    p0 = addClip(p0, "track-video", createClip({ assetId: "a", start: 4, duration: 4, inPoint: 2 }));
    p0 = addClip(p0, "track-video", createClip({ assetId: "b", start: 8, duration: 4 }));
    const first = trackOf(p0, "video").clips[0];
    roundTrip(p0, (p) => trimClip(p, first.id, "start", -1, { ripple: true }), "trim start ripple");
  });

  it("moveClip", () => {
    const { project, clipId } = withClip(freshProject(), "video", { assetId: "v", start: 0 });
    roundTrip(project, (p) => moveClip(p, clipId, 6), "moveClip");
    roundTrip(
      project,
      (p) => moveClip(p, clipId, 3.2, { snapTargets: [3], snapThreshold: 0.5 }),
      "moveClip snap",
    );
  });

  it("duplicateClip", () => {
    const { project, clipId } = withClip(freshProject(), "video", { assetId: "v" });
    roundTrip(project, (p) => duplicateClip(p, clipId)!.project, "duplicateClip");
  });

  it("setSpeed", () => {
    const { project, clipId } = withClip(freshProject(), "video", { assetId: "v", duration: 4 });
    roundTrip(project, (p) => setSpeed(p, clipId, 2), "setSpeed");
  });

  it("updateClip", () => {
    const { project, clipId } = withClip(freshProject(), "text", {
      assetId: "t",
      text: { value: "hi", style: { fontSize: 5 } as never },
    });
    roundTrip(
      project,
      (p) => updateClip(p, clipId, { volume: 0.4, transform: { x: 20, scale: 1.5 }, text: { value: "yo" } }),
      "updateClip",
    );
  });

  it("reorderTracks", () => {
    const p0 = freshProject();
    roundTrip(p0, (p) => reorderTracks(p, 3, 0), "reorderTracks");
  });

  it("addTrack / removeTrack", () => {
    const p0 = freshProject();
    roundTrip(p0, (p) => addTrack(p, "overlay", "New").project, "addTrack");
  });

  it("a long mixed edit session rewinds to the exact starting project", () => {
    const start = freshProject();
    let h = createHistory(start);
    let clipId = "";
    h = commit(h, addClip(h.present, "track-video", createClip({ assetId: "v", start: 0, duration: 5 })));
    clipId = trackOf(h.present, "video").clips[0].id;
    h = commit(h, addClip(h.present, "track-text", createClip({ assetId: "txt", duration: 3, text: { value: "hi", style: { fontSize: 6 } as never } })));
    h = commit(h, splitClipAt(h.present, 2.5)!.project);
    h = commit(h, trimClip(h.present, clipId, "end", 1.5, { ripple: true }));
    h = commit(h, moveClip(h.present, clipId, 1));
    h = commit(h, setSpeed(h.present, clipId, 2));
    h = commit(h, reorderTracks(h.present, 0, 2));

    const edited = h.present;
    let steps = 0;
    while (canUndo(h)) {
      h = undo(h);
      steps++;
    }
    expect(steps).toBe(7);
    expect(h.present).toEqual(start);

    while (canRedo(h)) h = redo(h);
    expect(h.present).toEqual(edited);
  });
});

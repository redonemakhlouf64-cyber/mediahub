import { describe, expect, it } from "vitest";
import {
  buildSnapTargets,
  clipEdgesOf,
  gridStepForZoom,
  snapMove,
  snapTime,
} from "../model/snap";

describe("snapTime", () => {
  it("snaps to the nearest target within the threshold", () => {
    const r = snapTime(4.9, [{ time: 5, source: "playhead" }], 0.3);
    expect(r).toEqual({ time: 5, snapped: true, source: "playhead" });
  });

  it("leaves the value alone outside the threshold or without targets", () => {
    expect(snapTime(4.4, [{ time: 5, source: "clip" }], 0.3).snapped).toBe(false);
    expect(snapTime(4.9, [], 0.3).snapped).toBe(false);
    expect(snapTime(4.9, [{ time: 5, source: "clip" }], 0).snapped).toBe(false);
    const r = snapTime(4.4, [{ time: 5, source: "clip" }], 0.3);
    expect(r.time).toBe(4.4);
    expect(r.source).toBeNull();
  });

  it("picks the closest target", () => {
    const r = snapTime(3.95, [
      { time: 3, source: "grid" },
      { time: 4, source: "clip" },
    ], 0.3);
    expect(r.time).toBe(4);
    expect(r.source).toBe("clip");
  });

  it("breaks distance ties by priority: playhead > clip > grid", () => {
    const targets = [
      { time: 5, source: "grid" as const },
      { time: 5, source: "clip" as const },
      { time: 5, source: "playhead" as const },
    ];
    expect(snapTime(5.1, targets, 0.3).source).toBe("playhead");
    const withoutPlayhead = targets.filter((t) => t.source !== "playhead");
    expect(snapTime(5.1, withoutPlayhead, 0.3).source).toBe("clip");
  });
});

describe("snapMove", () => {
  it("snaps by the start edge when it is closer", () => {
    const r = snapMove(4.85, 2, [5], 0.3);
    expect(r).toEqual({ start: 5, snappedEdge: "start", source: "clip" });
  });

  it("snaps by the end edge, adjusting the start accordingly", () => {
    // clip [1.85 .. 3.85], end target 4 is 0.15 away, start target far
    const r = snapMove(1.85, 2, [4, 0], 0.3);
    expect(r.snappedEdge).toBe("end");
    expect(r.start).toBeCloseTo(2, 6); // 4 - 2
  });

  it("returns the original start when nothing is close", () => {
    expect(snapMove(1.1, 2, [5], 0.3)).toEqual({ start: 1.1, snappedEdge: null, source: null });
    expect(snapMove(1.1, 2, [], 0.3)).toEqual({ start: 1.1, snappedEdge: null, source: null });
  });

  it("accepts untagged numeric targets (treated as clip edges)", () => {
    const r = snapMove(4.9, 1, [5], 0.3);
    expect(r.start).toBe(5);
    expect(r.source).toBe("clip");
  });

  it("prefers playhead over an equally close clip edge", () => {
    const r = snapMove(4.9, 1, [
      { time: 5, source: "clip" },
      { time: 5, source: "playhead" },
    ], 0.3);
    expect(r.source).toBe("playhead");
  });
});

describe("gridStepForZoom", () => {
  it("grows with zoom-out and never returns a tiny step", () => {
    expect(gridStepForZoom(400)).toBeLessThanOrEqual(gridStepForZoom(100));
    expect(gridStepForZoom(1000)).toBe(0.1);
    expect(gridStepForZoom(1)).toBeGreaterThanOrEqual(60);
    // every returned step keeps ticks readable at that zoom
    for (const pps of [5, 20, 60, 200, 800]) {
      expect(gridStepForZoom(pps) * pps).toBeGreaterThanOrEqual(48);
    }
  });
});

describe("buildSnapTargets", () => {
  it("tags playhead, clip edges and grid lines", () => {
    const targets = buildSnapTargets({
      playhead: 2,
      grid: 1,
      clipEdges: [4, 6],
    });
    expect(targets.find((t) => t.source === "playhead")?.time).toBe(2);
    expect(targets.filter((t) => t.source === "clip").map((t) => t.time)).toEqual([4, 6]);
    const gridTimes = targets.filter((t) => t.source === "grid").map((t) => t.time);
    expect(gridTimes).toContain(0);
    expect(gridTimes).toContain(1);
    expect(gridTimes).toContain(2);
  });

  it("works without playhead/grid and skips negatives", () => {
    const targets = buildSnapTargets({ clipEdges: [-1, 3] });
    expect(targets).toEqual([{ time: 3, source: "clip" }]);
    expect(buildSnapTargets({})).toEqual([]);
  });

  it("caps grid targets on very long timelines", () => {
    const targets = buildSnapTargets({ grid: 0.1, clipEdges: [5000] });
    expect(targets.filter((t) => t.source === "grid")).toHaveLength(0);
  });
});

describe("clipEdgesOf", () => {
  it("collects start/end edges and excludes a dragged clip", () => {
    const tracks = [
      {
        id: "a",
        clips: [
          { id: "c1", start: 0, duration: 4 },
          { id: "c2", start: 4, duration: 2 },
        ],
      },
      { id: "b", clips: [{ id: "c3", start: 1, duration: 3 }] },
    ];
    // edges: c1→0,4 · c2→4,6 · c3→1,4
    expect(clipEdgesOf(tracks).sort((x, y) => x - y)).toEqual([0, 1, 4, 4, 4, 6]);
    // excluding c1 removes its 0 and 4
    expect(clipEdgesOf(tracks, "c1").sort((x, y) => x - y)).toEqual([1, 4, 4, 6]);
  });
});

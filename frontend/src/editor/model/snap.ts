/**
 * Snapping — pure helpers that decide where a dragged clip should land.
 *
 * Candidate targets, in priority order when distances tie:
 *   1. playhead, 2. other clip edges, 3. grid lines.
 */

export interface SnapResult {
  time: number;
  snapped: boolean;
  source: SnapSource | null;
}

export type SnapSource = "playhead" | "clip" | "grid";

/**
 * Snap a single time value to the nearest candidate within `threshold`.
 * Targets are tagged by priority via `SnapTarget`.
 */
export interface SnapTarget {
  time: number;
  source: SnapSource;
}

const SOURCE_PRIORITY: Record<SnapSource, number> = { playhead: 0, clip: 1, grid: 2 };

export function snapTime(
  t: number,
  targets: readonly SnapTarget[],
  threshold: number,
): SnapResult {
  if (!(threshold > 0) || targets.length === 0) return { time: t, snapped: false, source: null };
  let best: SnapTarget | null = null;
  let bestDist = Infinity;
  for (const target of targets) {
    const dist = Math.abs(target.time - t);
    if (dist > threshold) continue;
    if (
      dist < bestDist - 1e-9 ||
      (Math.abs(dist - bestDist) <= 1e-9 && best !== null && SOURCE_PRIORITY[target.source] < SOURCE_PRIORITY[best.source])
    ) {
      best = target;
      bestDist = dist;
    }
  }
  if (!best) return { time: t, snapped: false, source: null };
  return { time: best.time, snapped: true, source: best.source };
}

/**
 * Snap a moving clip by whichever of its two edges lands closest to a target.
 * Returns the (possibly unchanged) new start plus which edge/source snapped.
 */
export function snapMove(
  start: number,
  duration: number,
  targets: readonly SnapTarget[] | readonly number[],
  threshold: number,
): { start: number; snappedEdge: "start" | "end" | null; source: SnapSource | null } {
  const tagged: SnapTarget[] = targets.length > 0 && typeof targets[0] === "object"
    ? (targets as SnapTarget[])
    : (targets as number[]).map((time) => ({ time, source: "clip" as SnapSource }));

  const head = snapTime(start, tagged, threshold);
  const tail = snapTime(start + duration, tagged, threshold);

  const headGain = head.snapped ? Math.abs(head.time - start) : Infinity;
  const tailGain = tail.snapped ? Math.abs(tail.time - (start + duration)) : Infinity;

  if (headGain === Infinity && tailGain === Infinity) {
    return { start, snappedEdge: null, source: null };
  }
  if (headGain <= tailGain) {
    return { start: head.time, snappedEdge: head.snapped ? "start" : null, source: head.source };
  }
  return { start: tail.time - duration, snappedEdge: tail.snapped ? "end" : null, source: tail.source };
}

/** Grid line spacing in seconds for a given zoom (never smaller than 1/10 s). */
export function gridStepForZoom(pxPerSec: number): number {
  const candidates = [0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300];
  for (const step of candidates) {
    if (step * pxPerSec >= 48) return step;
  }
  return 600;
}

export interface SnapContextInput {
  playhead?: number | null;
  /** Grid spacing in seconds; null disables grid snapping. */
  grid?: number | null;
  /** All clip edges on the timeline (already excluding the dragged clip). */
  clipEdges?: readonly number[];
}

/** Build the tagged target list used while dragging. */
export function buildSnapTargets(input: SnapContextInput): SnapTarget[] {
  const targets: SnapTarget[] = [];
  if (input.playhead !== null && input.playhead !== undefined && input.playhead >= 0) {
    targets.push({ time: input.playhead, source: "playhead" });
  }
  for (const edge of input.clipEdges ?? []) {
    if (edge >= 0) targets.push({ time: edge, source: "clip" });
  }
  if (input.grid && input.grid > 0) {
    const max = Math.max(input.playhead ?? 0, ...(input.clipEdges ?? [0]));
    // Guard against pathological target lists on very long timelines.
    const count = Math.ceil((max + input.grid) / input.grid);
    if (count <= 4000) {
      for (let g = 0; g <= max + input.grid; g += input.grid) {
        targets.push({ time: g, source: "grid" });
      }
    }
  }
  return targets;
}

/** Every clip edge (start/end) on the timeline, optionally excluding one clip. */
export function clipEdgesOf(
  tracks: ReadonlyArray<{ id: string; clips: ReadonlyArray<{ id: string; start: number; duration: number }> }>,
  excludeClipId?: string,
): number[] {
  const edges: number[] = [];
  for (const track of tracks) {
    for (const clip of track.clips) {
      if (clip.id === excludeClipId) continue;
      edges.push(clip.start, clip.start + clip.duration);
    }
  }
  return edges;
}

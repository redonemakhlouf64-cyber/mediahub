/**
 * Pure timeline operations. Every function:
 *   - never mutates its input (returns a new Project, structural sharing),
 *   - returns the same project when the operation is a no-op or rejected
 *     (unknown id, locked track, out-of-range values),
 *   - is deterministic given an id source.
 *
 * Together with `history.ts` these form the entire write path of the editor.
 */

import { clampCrop, uid } from "./defaults";
import { snapMove } from "./snap";
import type {
  Clip,
  DuplicateOptions,
  MoveOptions,
  Project,
  SpeedOptions,
  TextContent,
  TextStyle,
  Track,
  TrackKind,
  TrimEdge,
  TrimOptions,
  Transform,
} from "./types";

const EPS = 1e-6;

/* ------------------------------- helpers -------------------------------- */

export function findTrackOfClip(project: Project, clipId: string): Track | undefined {
  return project.tracks.find((t) => t.clips.some((c) => c.id === clipId));
}

export function findClip(project: Project, clipId: string): Clip | undefined {
  for (const track of project.tracks) {
    const clip = track.clips.find((c) => c.id === clipId);
    if (clip) return clip;
  }
  return undefined;
}

export function findClipLocation(
  project: Project,
  clipId: string,
): { track: Track; clip: Clip; trackIndex: number; clipIndex: number } | null {
  for (let ti = 0; ti < project.tracks.length; ti++) {
    const track = project.tracks[ti];
    const ci = track.clips.findIndex((c) => c.id === clipId);
    if (ci >= 0) return { track, clip: track.clips[ci], trackIndex: ti, clipIndex: ci };
  }
  return null;
}

function sortClips(clips: Clip[]): Clip[] {
  return [...clips].sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));
}

function replaceTrack(project: Project, trackId: string, next: Track): Project {
  const idx = project.tracks.findIndex((t) => t.id === trackId);
  if (idx < 0) return project;
  const tracks = [...project.tracks];
  tracks[idx] = next;
  return { ...project, tracks };
}

function mapClip(
  project: Project,
  clipId: string,
  fn: (clip: Clip) => Clip,
): Project {
  const loc = findClipLocation(project, clipId);
  if (!loc) return project;
  const clips = [...loc.track.clips];
  clips[loc.clipIndex] = fn(loc.clip);
  return replaceTrack(project, loc.track.id, { ...loc.track, clips: sortClips(clips) });
}

function frameDuration(project: Project): number {
  return project.fps > 0 ? 1 / project.fps : 1 / 30;
}

/* ------------------------------ clip CRUD ------------------------------- */

/**
 * Add a clip to a track. The clip keeps its own id (caller supplies it via
 * `createClip`); clips are kept sorted by start time.
 */
export function addClip(
  project: Project,
  trackId: string,
  clip: Clip,
  opts: { index?: number } = {},
): Project {
  const track = project.tracks.find((t) => t.id === trackId);
  if (!track || track.locked) return project;
  if (track.clips.some((c) => c.id === clip.id)) return project;
  const clips = [...track.clips];
  if (opts.index !== undefined && opts.index >= 0 && opts.index <= clips.length) {
    clips.splice(opts.index, 0, clip);
  } else {
    clips.push(clip);
  }
  return replaceTrack(project, trackId, { ...track, clips: sortClips(clips) });
}

/** Remove a clip by id. Unknown ids are a no-op. */
export function removeClip(project: Project, clipId: string): Project {
  const loc = findClipLocation(project, clipId);
  if (!loc || loc.track.locked) return project;
  const clips = loc.track.clips.filter((c) => c.id !== clipId);
  if (clips.length === loc.track.clips.length) return project;
  return replaceTrack(project, loc.track.id, { ...loc.track, clips });
}

/** Alias — the timeline's Delete key maps to this. */
export const deleteClip = removeClip;

/** Remove every clip that references an asset (used when deleting media). */
export function removeClipsForAsset(project: Project, assetId: string): Project {
  let next = project;
  for (const track of project.tracks) {
    if (track.locked) continue;
    if (track.clips.some((c) => c.assetId === assetId)) {
      next = replaceTrack(next, track.id, {
        ...track,
        clips: track.clips.filter((c) => c.assetId !== assetId),
      });
    }
  }
  return next;
}

export interface SplitResult {
  project: Project;
  /** Ids of the newly created (right-hand) halves. */
  createdIds: string[];
  /** Ids of every clip that was split (left-hand halves keep their id). */
  splitIds: string[];
}

/**
 * Split clip(s) at timeline second `t`. Both halves keep the original
 * settings; the right half's `inPoint` advances by the source time consumed
 * by the left half (`(t - start) * speed`).
 *
 * Without `clipId` every clip spanning `t` is split (multi-track split).
 * Returns null when nothing spans `t` (or both sides would be sub-frame).
 */
export function splitClipAt(project: Project, t: number, clipId?: string): SplitResult | null {
  const minDur = frameDuration(project);
  const targets: { track: Track; clip: Clip }[] = [];

  for (const track of project.tracks) {
    if (track.locked) continue;
    for (const clip of track.clips) {
      if (clipId && clip.id !== clipId) continue;
      const end = clip.start + clip.duration;
      if (t > clip.start + EPS && t < end - EPS && t - clip.start >= minDur - EPS && end - t >= minDur - EPS) {
        targets.push({ track, clip });
      }
    }
  }
  if (targets.length === 0) return null;

  const createdIds: string[] = [];
  const splitIds: string[] = [];
  let next = project;

  for (const { track, clip } of targets) {
    const left: Clip = { ...clip, duration: t - clip.start };
    const right: Clip = {
      ...clip,
      id: uid(),
      start: t,
      duration: clip.start + clip.duration - t,
      inPoint: clip.inPoint + (t - clip.start) * clip.speed,
    };
    splitIds.push(clip.id);
    createdIds.push(right.id);
    const clips = sortClips([...track.clips.filter((c) => c.id !== clip.id), left, right]);
    next = replaceTrack(next, track.id, { ...track, clips });
  }

  return { project: next, createdIds, splitIds };
}

/**
 * Trim a clip edge by `delta` seconds (positive = lengthen for "end",
 * move the start later for "start"). With `ripple`, neighbouring clips on
 * the same track shift to keep the timeline gap-free.
 */
export function trimClip(
  project: Project,
  clipId: string,
  edge: TrimEdge,
  delta: number,
  opts: TrimOptions = {},
): Project {
  const loc = findClipLocation(project, clipId);
  if (!loc || loc.track.locked || delta === 0) return project;
  const { track, clip } = loc;
  const minDur = opts.minDuration ?? frameDuration(project);
  const maxDur = opts.maxSourceDuration !== undefined ? opts.maxSourceDuration / clip.speed : Infinity;
  const ripple = opts.ripple ?? false;

  if (edge === "end") {
    const newDur = Math.min(Math.max(clip.duration + delta, minDur), Math.max(maxDur, minDur));
    const applied = newDur - clip.duration;
    if (Math.abs(applied) < EPS) return project;
    let clips = track.clips.map((c) => (c.id === clipId ? { ...c, duration: newDur } : c));
    if (ripple) {
      const oldEnd = clip.start + clip.duration;
      clips = clips.map((c) =>
        c.id !== clipId && c.start >= oldEnd - EPS ? { ...c, start: c.start + applied } : c,
      );
    }
    return replaceTrack(project, track.id, { ...track, clips: sortClips(clips) });
  }

  // "start": move the head, consuming/producing source at the clip's speed.
  // Forward is limited by the minimum duration; backward by the source already
  // consumed (inPoint) and by the clip's position on the timeline (start >= 0).
  const maxForward = clip.duration - minDur;
  const maxBackward = Math.min(clip.inPoint / clip.speed, clip.start);
  const applied = Math.min(Math.max(delta, -maxBackward), maxForward);
  if (Math.abs(applied) < EPS) return project;

  const moved: Clip = {
    ...clip,
    start: clip.start + applied,
    duration: clip.duration - applied,
    inPoint: clip.inPoint + applied * clip.speed,
  };
  let clips = track.clips.map((c) => (c.id === clipId ? moved : c));
  if (ripple) {
    const oldStart = clip.start;
    clips = clips.map((c) =>
      c.id !== clipId && c.start >= oldStart - EPS ? { ...c, start: Math.max(0, c.start + applied) } : c,
    );
  }
  return replaceTrack(project, track.id, { ...track, clips: sortClips(clips) });
}

/**
 * Move a clip to a new timeline start (seconds). `snapTargets` + `snapThreshold`
 * snap whichever clip edge lands closest to a target. `toTrackId` moves the
 * clip across tracks of the same kind.
 */
export function moveClip(
  project: Project,
  clipId: string,
  newStart: number,
  opts: MoveOptions = {},
): Project {
  const loc = findClipLocation(project, clipId);
  if (!loc) return project;

  let start = Math.max(0, newStart);
  if (opts.snapTargets && opts.snapTargets.length > 0 && opts.snapThreshold && opts.snapThreshold > 0) {
    start = snapMove(start, loc.clip.duration, opts.snapTargets, opts.snapThreshold).start;
  }

  if (opts.toTrackId !== undefined && opts.toTrackId !== loc.track.id) {
    const target = project.tracks.find((t) => t.id === opts.toTrackId);
    if (loc.track.locked || !target || target.locked || target.kind !== loc.track.kind) {
      return project;
    }
    const moved: Clip = { ...loc.clip, start };
    const from = { ...loc.track, clips: loc.track.clips.filter((c) => c.id !== clipId) };
    const to = { ...target, clips: sortClips([...target.clips, moved]) };
    const tracks = [...project.tracks];
    tracks[tracks.findIndex((t) => t.id === from.id)] = from;
    tracks[tracks.findIndex((t) => t.id === to.id)] = to;
    return { ...project, tracks };
  }

  if (loc.track.locked) return project;
  return mapClip(project, clipId, (c) => ({ ...c, start }));
}

/** Duplicate a clip; the copy lands `offset` seconds later (default: appended). */
export function duplicateClip(
  project: Project,
  clipId: string,
  opts: DuplicateOptions = {},
): { project: Project; newClipId: string } | null {
  const loc = findClipLocation(project, clipId);
  if (!loc || loc.track.locked) return null;
  const offset = opts.offset ?? loc.clip.duration;
  const copy: Clip = {
    ...loc.clip,
    id: uid(),
    start: Math.max(0, loc.clip.start + offset),
    transform: { ...loc.clip.transform },
    filters: [...loc.clip.filters],
    transitionIn: { ...loc.clip.transitionIn },
    transitionOut: { ...loc.clip.transitionOut },
    text: loc.clip.text ? { ...loc.clip.text, style: { ...loc.clip.text.style } } : undefined,
  };
  const clips = sortClips([...loc.track.clips, copy]);
  return {
    project: replaceTrack(project, loc.track.id, { ...loc.track, clips }),
    newClipId: copy.id,
  };
}

/**
 * Change playback speed. The source range covered by the clip is preserved,
 * so the timeline duration changes: `newDuration = duration * speed / newSpeed`.
 */
export function setSpeed(
  project: Project,
  clipId: string,
  speed: number,
  opts: SpeedOptions = {},
): Project {
  const loc = findClipLocation(project, clipId);
  if (!loc || loc.track.locked) return project;
  if (!(speed > 0) || !Number.isFinite(speed)) return project;
  const { track, clip } = loc;
  if (Math.abs(speed - clip.speed) < EPS) return project;

  const minDur = frameDuration(project);
  let newDur = (clip.duration * clip.speed) / speed;
  if (opts.maxSourceDuration !== undefined) {
    newDur = Math.min(newDur, opts.maxSourceDuration / speed);
  }
  newDur = Math.max(newDur, minDur);
  const applied = newDur - clip.duration;

  let clips = track.clips.map((c) => (c.id === clipId ? { ...c, speed, duration: newDur } : c));
  if (opts.ripple) {
    const oldEnd = clip.start + clip.duration;
    clips = clips.map((c) =>
      c.id !== clipId && c.start >= oldEnd - EPS ? { ...c, start: Math.max(0, c.start + applied) } : c,
    );
  }
  return replaceTrack(project, track.id, { ...track, clips: sortClips(clips) });
}

export interface ClipPatch {
  start?: number;
  duration?: number;
  inPoint?: number;
  volume?: number;
  opacity?: number;
  filters?: string[];
  transitionIn?: Clip["transitionIn"];
  transitionOut?: Clip["transitionOut"];
  transform?: Partial<Transform>;
  /** Crop rect, or `null` to remove the mask. */
  crop?: Clip["crop"] | null;
  text?: Partial<Omit<TextContent, "style">> & { style?: Partial<TextStyle> };
}

/** Generic property patch used by the inspector. */
export function updateClip(project: Project, clipId: string, patch: ClipPatch): Project {
  const loc = findClipLocation(project, clipId);
  if (!loc || loc.track.locked) return project;
  return mapClip(project, clipId, (c) => {
    const next: Clip = { ...c };
    if (patch.start !== undefined) next.start = Math.max(0, patch.start);
    if (patch.duration !== undefined) {
      next.duration = Math.max(frameDuration(project), patch.duration);
    }
    if (patch.inPoint !== undefined) next.inPoint = Math.max(0, patch.inPoint);
    if (patch.volume !== undefined) next.volume = Math.min(1, Math.max(0, patch.volume));
    if (patch.opacity !== undefined) next.opacity = Math.min(1, Math.max(0, patch.opacity));
    if (patch.filters !== undefined) next.filters = [...patch.filters];
    if (patch.transitionIn !== undefined) next.transitionIn = { ...patch.transitionIn };
    if (patch.transitionOut !== undefined) next.transitionOut = { ...patch.transitionOut };
    if (patch.transform !== undefined) next.transform = { ...c.transform, ...patch.transform };
    if (patch.crop !== undefined) {
      if (patch.crop === null) delete next.crop;
      else next.crop = clampCrop(patch.crop);
    }
    if (patch.text !== undefined) {
      const base = c.text ?? { value: "", style: {} as TextStyle };
      const { style, ...textRest } = patch.text;
      next.text = { ...base, ...textRest, style: { ...base.style, ...style } } as TextContent;
    }
    return next;
  });
}

/* ------------------------------- tracks --------------------------------- */

export function addTrack(
  project: Project,
  kind: TrackKind,
  name?: string,
  index?: number,
): { project: Project; trackId: string } {
  const id = uid();
  const track: Track = {
    id,
    kind,
    name: name ?? `${kind[0].toUpperCase()}${kind.slice(1)} ${project.tracks.filter((t) => t.kind === kind).length + 1}`,
    muted: false,
    locked: false,
    visible: true,
    clips: [],
  };
  const tracks = [...project.tracks];
  const at = index !== undefined ? Math.min(Math.max(index, 0), tracks.length) : tracks.length;
  tracks.splice(at, 0, track);
  return { project: { ...project, tracks }, trackId: id };
}

export function removeTrack(project: Project, trackId: string): Project {
  if (project.tracks.length <= 1) return project;
  const tracks = project.tracks.filter((t) => t.id !== trackId);
  if (tracks.length === project.tracks.length) return project;
  return { ...project, tracks };
}

export function updateTrack(
  project: Project,
  trackId: string,
  patch: Partial<Pick<Track, "name" | "muted" | "locked" | "visible">>,
): Project {
  const track = project.tracks.find((t) => t.id === trackId);
  if (!track) return project;
  return replaceTrack(project, trackId, { ...track, ...patch });
}

export function reorderTracks(project: Project, fromIndex: number, toIndex: number): Project {
  const len = project.tracks.length;
  if (fromIndex === toIndex) return project;
  if (fromIndex < 0 || fromIndex >= len || toIndex < 0 || toIndex >= len) return project;
  const tracks = [...project.tracks];
  const [moved] = tracks.splice(fromIndex, 1);
  tracks.splice(toIndex, 0, moved);
  return { ...project, tracks };
}

/* ------------------------------ project --------------------------------- */

export function renameProject(project: Project, name: string): Project {
  const trimmed = name.trim();
  if (!trimmed || trimmed === project.name) return project;
  return { ...project, name: trimmed };
}

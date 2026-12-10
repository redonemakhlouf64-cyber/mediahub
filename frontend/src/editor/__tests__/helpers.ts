/** Shared fixtures for editor model tests. */

import { createClip, createProject, setIdSource } from "../model/defaults";
import type { Clip, Project } from "../model/types";

/** Deterministic id source so snapshots are reproducible. */
let counter = 0;
export function useSequentialIds(): void {
  counter = 0;
  setIdSource(() => `t-${++counter}`);
}

useSequentialIds();

export function freshProject(): Project {
  useSequentialIds();
  return createProject({ id: "p1", name: "Test project", fps: 30 });
}

/** Add a clip to a track by kind (first matching track). */
export function withClip(
  project: Project,
  trackKind: "video" | "audio" | "text" | "overlay",
  patch: Partial<Clip> & { assetId: string },
): { project: Project; clipId: string } {
  const track = project.tracks.find((t) => t.kind === trackKind);
  if (!track) throw new Error(`no ${trackKind} track`);
  const clip = createClip(patch);
  const idx = project.tracks.findIndex((t) => t.id === track.id);
  const tracks = [...project.tracks];
  tracks[idx] = { ...track, clips: [...track.clips, clip].sort((a, b) => a.start - b.start) };
  return { project: { ...project, tracks }, clipId: clip.id };
}

export function clipIn(project: Project, clipId: string): Clip {
  for (const t of project.tracks) {
    const c = t.clips.find((x) => x.id === clipId);
    if (c) return c;
  }
  throw new Error(`clip ${clipId} not found`);
}

export function trackOf(project: Project, kind: string) {
  const t = project.tracks.find((x) => x.kind === kind);
  if (!t) throw new Error(`no ${kind} track`);
  return t;
}

/** JSON round-trip snapshot for immutability assertions. */
export function snap(project: Project): string {
  return JSON.stringify(project);
}

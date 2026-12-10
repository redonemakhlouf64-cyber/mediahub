/**
 * Project serialization — export/import + autosave envelope.
 *
 * The format is versioned and validated on import; blob URLs (session-scoped)
 * are stripped from assets because they cannot survive a page reload.
 */

import type { Clip, MediaAsset, Project, Track } from "./types";
import { clampCrop } from "./defaults";

export const PROJECT_FILE_FORMAT = "kaleido.video-project";
export const PROJECT_FILE_VERSION = 1;

export interface SerializedAsset {
  id: string;
  name: string;
  kind: MediaAsset["kind"];
  mimeType: string;
  duration: number;
  width: number;
  height: number;
  size: number;
}

export interface ProjectFile {
  format: typeof PROJECT_FILE_FORMAT;
  version: number;
  savedAt: string;
  project: Project;
  assets: SerializedAsset[];
}

export class ProjectFileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProjectFileError";
  }
}

export function serializeAsset(asset: MediaAsset): SerializedAsset {
  const { id, name, kind, mimeType, duration, width, height, size } = asset;
  return { id, name, kind, mimeType, duration, width, height, size };
}

export function assetFromSerialized(s: SerializedAsset): MediaAsset {
  return { ...s, url: "" };
}

export function buildProjectFile(project: Project, assets: readonly MediaAsset[]): ProjectFile {
  return {
    format: PROJECT_FILE_FORMAT,
    version: PROJECT_FILE_VERSION,
    savedAt: new Date().toISOString(),
    project: structuredCloneSafe(project),
    assets: assets.map(serializeAsset),
  };
}

export function stringifyProjectFile(project: Project, assets: readonly MediaAsset[]): string {
  return JSON.stringify(buildProjectFile(project, assets), null, 2);
}

function structuredCloneSafe<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/* ------------------------------ validation ------------------------------ */

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function num(v: unknown, field: string): number {
  if (typeof v !== "number" || !Number.isFinite(v)) {
    throw new ProjectFileError(`Invalid number for "${field}".`);
  }
  return v;
}

function str(v: unknown, field: string): string {
  if (typeof v !== "string") throw new ProjectFileError(`Invalid string for "${field}".`);
  return v;
}

function parseTransform(v: unknown, field: string) {
  if (!isRecord(v)) throw new ProjectFileError(`Invalid transform for "${field}".`);
  return {
    x: num(v.x, `${field}.x`),
    y: num(v.y, `${field}.y`),
    scale: num(v.scale, `${field}.scale`),
    rotation: num(v.rotation, `${field}.rotation`),
  };
}

function parseTransition(v: unknown, field: string) {
  if (!isRecord(v)) throw new ProjectFileError(`Invalid transition for "${field}".`);
  const type = v.type === "fade" ? "fade" : "none";
  const duration = typeof v.duration === "number" && Number.isFinite(v.duration) ? Math.max(0, v.duration) : 0;
  return { type: type as "none" | "fade", duration };
}

function parseClip(v: unknown, field: string): Clip {
  if (!isRecord(v)) throw new ProjectFileError(`Invalid clip "${field}".`);
  const clip: Clip = {
    id: str(v.id, `${field}.id`),
    assetId: str(v.assetId, `${field}.assetId`),
    start: Math.max(0, num(v.start, `${field}.start`)),
    duration: Math.max(0, num(v.duration, `${field}.duration`)),
    inPoint: Math.max(0, num(v.inPoint, `${field}.inPoint`)),
    speed: num(v.speed, `${field}.speed`),
    volume: typeof v.volume === "number" ? Math.min(1, Math.max(0, v.volume)) : 1,
    opacity: typeof v.opacity === "number" ? Math.min(1, Math.max(0, v.opacity)) : 1,
    transform: parseTransform(v.transform, field),
    filters: Array.isArray(v.filters) ? v.filters.filter((f): f is string => typeof f === "string") : [],
    transitionIn: parseTransition(v.transitionIn, `${field}.transitionIn`),
    transitionOut: parseTransition(v.transitionOut, `${field}.transitionOut`),
  };
  if (!(clip.speed > 0)) throw new ProjectFileError(`Clip "${field}" has a non-positive speed.`);
  if (isRecord(v.crop)) {
    clip.crop = clampCrop({
      x: num(v.crop.x, `${field}.crop.x`),
      y: num(v.crop.y, `${field}.crop.y`),
      w: num(v.crop.w, `${field}.crop.w`),
      h: num(v.crop.h, `${field}.crop.h`),
    });
  }
  if (isRecord(v.text)) {
    const style = isRecord(v.text.style) ? v.text.style : {};
    clip.text = {
      value: typeof v.text.value === "string" ? v.text.value : "",
      style: {
        fontFamily: typeof style.fontFamily === "string" ? style.fontFamily : "sans-serif",
        fontSize: typeof style.fontSize === "number" ? style.fontSize : 8,
        color: typeof style.color === "string" ? style.color : "#ffffff",
        bold: style.bold === true,
        italic: style.italic === true,
        strokeWidth: typeof style.strokeWidth === "number" ? style.strokeWidth : 0,
        strokeColor: typeof style.strokeColor === "string" ? style.strokeColor : "#000000",
        backgroundColor: typeof style.backgroundColor === "string" ? style.backgroundColor : "#000000",
        backgroundOpacity: typeof style.backgroundOpacity === "number" ? style.backgroundOpacity : 0,
        align: style.align === "left" || style.align === "right" ? style.align : "center",
      },
    };
  }
  return clip;
}

function parseTrack(v: unknown, index: number): Track {
  const field = `tracks[${index}]`;
  if (!isRecord(v)) throw new ProjectFileError(`Invalid track "${field}".`);
  const kind = v.kind;
  if (kind !== "video" && kind !== "audio" && kind !== "text" && kind !== "overlay") {
    throw new ProjectFileError(`Unknown track kind "${String(kind)}".`);
  }
  if (!Array.isArray(v.clips)) throw new ProjectFileError(`Track "${field}" is missing clips.`);
  return {
    id: str(v.id, `${field}.id`),
    kind,
    name: typeof v.name === "string" ? v.name : kind,
    muted: v.muted === true,
    locked: v.locked === true,
    visible: v.visible !== false,
    clips: v.clips.map((c, i) => parseClip(c, `${field}.clips[${i}]`)),
  };
}

export function parseProjectFile(raw: string): { project: Project; assets: MediaAsset[] } {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new ProjectFileError("File is not valid JSON.");
  }
  if (!isRecord(data)) throw new ProjectFileError("File is not a Kaleido project.");
  if (data.format !== PROJECT_FILE_FORMAT) {
    throw new ProjectFileError(`Unrecognized format "${String(data.format)}".`);
  }
  if (typeof data.version !== "number" || data.version > PROJECT_FILE_VERSION) {
    throw new ProjectFileError(`Unsupported project version "${String(data.version)}".`);
  }
  const p = data.project;
  if (!isRecord(p)) throw new ProjectFileError("Missing project data.");
  if (!Array.isArray(p.tracks) || p.tracks.length === 0) {
    throw new ProjectFileError("Project has no tracks.");
  }
  const canvasSize = isRecord(p.canvasSize)
    ? { width: num(p.canvasSize.width, "canvasSize.width"), height: num(p.canvasSize.height, "canvasSize.height") }
    : { width: 1920, height: 1080 };

  const project: Project = {
    id: str(p.id, "project.id"),
    name: typeof p.name === "string" ? p.name : "Imported project",
    canvasSize,
    fps: num(p.fps, "project.fps"),
    tracks: p.tracks.map(parseTrack),
  };
  if (!(project.fps > 0)) throw new ProjectFileError("Project fps must be positive.");

  const assets: MediaAsset[] = [];
  if (Array.isArray(data.assets)) {
    for (const a of data.assets) {
      if (!isRecord(a)) continue;
      assets.push(
        assetFromSerialized({
          id: str(a.id, "asset.id"),
          name: typeof a.name === "string" ? a.name : "media",
          kind: a.kind === "audio" || a.kind === "image" ? a.kind : "video",
          mimeType: typeof a.mimeType === "string" ? a.mimeType : "",
          duration: typeof a.duration === "number" ? a.duration : 0,
          width: typeof a.width === "number" ? a.width : 0,
          height: typeof a.height === "number" ? a.height : 0,
          size: typeof a.size === "number" ? a.size : 0,
        }),
      );
    }
  }
  return { project, assets };
}

/**
 * Factories for editor entities. Ids come from `crypto.randomUUID` with a
 * deterministic fallback so tests (jsdom) can inject their own id source.
 */

import type {
  Clip,
  CropRect,
  MediaAsset,
  MediaKind,
  Project,
  TextContent,
  TextStyle,
  Track,
  TrackKind,
  Transform,
} from "./types";

let idSource: () => string = () =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `id-${Math.random().toString(36).slice(2)}-${Date.now().toString(36)}`;

/** Swap the id generator (tests use a counter for stable snapshots). */
export function setIdSource(fn: () => string): void {
  idSource = fn;
}

export function uid(): string {
  return idSource();
}

export const CANVAS_SIZES: ReadonlyArray<{ label: string; width: number; height: number }> = [
  { label: "16:9 · 1080p", width: 1920, height: 1080 },
  { label: "16:9 · 720p", width: 1280, height: 720 },
  { label: "9:16 · Vertical", width: 1080, height: 1920 },
  { label: "1:1 · Square", width: 1080, height: 1080 },
  { label: "4:3 · Classic", width: 1440, height: 1080 },
];

export const FPS_OPTIONS = [24, 25, 30, 60] as const;

export function defaultTransform(): Transform {
  return { x: 0, y: 0, scale: 1, rotation: 0 };
}

/** Clamp a crop rect into the unit box with a minimum visible size. */
export function clampCrop(c: CropRect): CropRect {
  const x = Math.min(0.99, Math.max(0, c.x));
  const y = Math.min(0.99, Math.max(0, c.y));
  const w = Math.min(1 - x, Math.max(0.02, c.w));
  const h = Math.min(1 - y, Math.max(0.02, c.h));
  return { x, y, w, h };
}

export function defaultTextStyle(): TextStyle {
  return {
    fontFamily: "Inter, Segoe UI, system-ui, sans-serif",
    fontSize: 8,
    color: "#ffffff",
    bold: true,
    italic: false,
    strokeWidth: 0,
    strokeColor: "#000000",
    backgroundColor: "#000000",
    backgroundOpacity: 0,
    align: "center",
  };
}

export function defaultTextContent(value = "Your text here"): TextContent {
  return { value, style: defaultTextStyle() };
}

export function createClip(patch: Partial<Clip> & { assetId: string }): Clip {
  return {
    id: uid(),
    assetId: patch.assetId,
    start: patch.start ?? 0,
    duration: patch.duration ?? 3,
    inPoint: patch.inPoint ?? 0,
    speed: patch.speed ?? 1,
    volume: patch.volume ?? 1,
    opacity: patch.opacity ?? 1,
    transform: patch.transform ?? defaultTransform(),
    crop: patch.crop,
    filters: patch.filters ?? [],
    text: patch.text,
    transitionIn: patch.transitionIn ?? { type: "none", duration: 0.5 },
    transitionOut: patch.transitionOut ?? { type: "none", duration: 0.5 },
  };
}

const TRACK_COLOR: Record<TrackKind, string> = {
  video: "var(--cat-video)",
  audio: "var(--cat-audio)",
  text: "var(--cat-subtitle)",
  overlay: "var(--cat-ai)",
};

export function trackColor(kind: TrackKind): string {
  return TRACK_COLOR[kind];
}

export function createTrack(kind: TrackKind, name?: string, id?: string): Track {
  const fallback: Record<TrackKind, string> = {
    video: "Video 1",
    audio: "Audio 1",
    text: "Text 1",
    overlay: "Overlay 1",
  };
  return {
    id: id ?? uid(),
    kind,
    name: name ?? fallback[kind],
    muted: false,
    locked: false,
    visible: true,
    clips: [],
  };
}

export function createProject(patch: Partial<Project> = {}): Project {
  return {
    id: patch.id ?? uid(),
    name: patch.name ?? "Untitled project",
    canvasSize: patch.canvasSize ?? { width: 1920, height: 1080 },
    fps: patch.fps ?? 30,
    // Composite order: index 0 on top. Text > overlay > video > audio.
    tracks: patch.tracks ?? [
      createTrack("text", "Text", "track-text"),
      createTrack("overlay", "Overlay", "track-overlay"),
      createTrack("video", "Video", "track-video"),
      createTrack("audio", "Audio", "track-audio"),
    ],
  };
}

/** A synthetic asset record used by text clips (no file behind it). */
export function createTextAsset(name = "Text"): MediaAsset {
  return {
    id: `text-${uid()}`,
    name,
    kind: "image",
    mimeType: "text/kaleido",
    duration: 0,
    width: 0,
    height: 0,
    size: 0,
    url: "",
  };
}

export function assetKindFromMimeType(mime: string): MediaKind | null {
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "audio";
  if (mime.startsWith("image/")) return "image";
  return null;
}

export function assetKindFromFilename(name: string): MediaKind | null {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  if (["mp4", "webm", "mov", "mkv", "m4v", "avi", "ogv"].includes(ext)) return "video";
  if (["mp3", "wav", "ogg", "m4a", "aac", "flac", "opus"].includes(ext)) return "audio";
  if (["png", "jpg", "jpeg", "webp", "gif", "avif", "bmp", "svg"].includes(ext)) return "image";
  return null;
}

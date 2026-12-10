/**
 * Timeline read helpers — everything the preview, the ruler and the exporter
 * need to answer "what is on screen at time t?". Pure and unit-tested.
 */

import type { Clip, MediaAsset, Project, TextStyle, Track } from "./types";

const EPS = 1e-6;

/* ------------------------------ duration -------------------------------- */

export function clipEnd(clip: Clip): number {
  return clip.start + clip.duration;
}

/** Total timeline length in seconds (0 for an empty project). */
export function projectDuration(project: Project): number {
  let max = 0;
  for (const track of project.tracks) {
    for (const clip of track.clips) max = Math.max(max, clipEnd(clip));
  }
  return max;
}

/* ------------------------------ playback -------------------------------- */

/** Quantize a time value to the nearest frame boundary. */
export function quantizeToFrame(t: number, fps: number): number {
  if (!(fps > 0)) return Math.max(0, t);
  return Math.max(0, Math.round(t * fps) / fps);
}

export function frameStep(fps: number): number {
  return fps > 0 ? 1 / fps : 1 / 30;
}

/** Source media time for a clip at timeline time `t` (accounts for speed). */
export function sourceTimeAt(clip: Clip, t: number): number {
  return clip.inPoint + (t - clip.start) * clip.speed;
}

export function isActiveAt(clip: Clip, t: number): boolean {
  return t >= clip.start - EPS && t < clipEnd(clip) - EPS;
}

/**
 * Clips active at `t` on a track, in paint order (later = on top).
 * Hidden tracks yield nothing; muted audio is still "active" (the player
 * multiplies volume by 0) so the UI can show it.
 */
export function activeClipsInTrack(track: Track, t: number): Clip[] {
  if (!track.visible) return [];
  return track.clips.filter((c) => isActiveAt(c, t));
}

/** Topmost active clip of a track (used for the main preview video). */
export function topActiveClip(track: Track, t: number): Clip | undefined {
  const active = activeClipsInTrack(track, t);
  return active[active.length - 1];
}

/**
 * Composite frame at time `t`: every visible track's active clips, ordered
 * so that the first entry (project.tracks[0]) paints last — i.e. on top.
 */
export interface ActiveFrame {
  /** Text clips, top track first. */
  text: { track: Track; clip: Clip }[];
  /** Overlay clips, top track first. */
  overlay: { track: Track; clip: Clip }[];
  /** The single video/image clip that drives the main preview surface. */
  main: { track: Track; clip: Clip } | null;
  /** Additional video clips on lower video tracks (not composited). */
  lowerVideos: { track: Track; clip: Clip }[];
  /** Audio clips from audio tracks + video clips' own audio. */
  audio: { track: Track; clip: Clip }[];
}

export function frameAt(project: Project, t: number): ActiveFrame {
  const frame: ActiveFrame = { text: [], overlay: [], main: null, lowerVideos: [], audio: [] };
  for (const track of project.tracks) {
    if (!track.visible) continue;
    const active = activeClipsInTrack(track, t);
    if (active.length === 0) continue;
    for (const clip of active) {
      const entry = { track, clip };
      switch (track.kind) {
        case "text":
          frame.text.push(entry);
          break;
        case "overlay":
          frame.overlay.push(entry);
          break;
        case "audio":
          frame.audio.push(entry);
          break;
        case "video":
          if (!frame.main) frame.main = entry;
          else frame.lowerVideos.push(entry);
          break;
      }
    }
  }
  return frame;
}

/* --------------------------- transitions -------------------------------- */

/**
 * Effective opacity of a clip at time `t`, combining the clip's own opacity
 * with its fade-in / fade-out transitions.
 */
export function clipOpacityAt(clip: Clip, t: number): number {
  let opacity = clip.opacity;
  const rel = t - clip.start;
  const end = clipEnd(clip);

  if (clip.transitionIn.type === "fade" && clip.transitionIn.duration > EPS && rel < clip.transitionIn.duration) {
    opacity *= Math.max(0, rel / clip.transitionIn.duration);
  }
  if (clip.transitionOut.type === "fade" && clip.transitionOut.duration > EPS) {
    const outStart = end - clip.transitionOut.duration;
    if (t >= outStart) opacity *= Math.max(0, (end - t) / clip.transitionOut.duration);
  }
  return Math.min(1, Math.max(0, opacity));
}

/* ------------------------------ filters --------------------------------- */

export const FILTER_PRESETS: ReadonlyArray<{ id: string; label: string }> = [
  { id: "grayscale", label: "Mono" },
  { id: "sepia", label: "Sepia" },
  { id: "invert", label: "Invert" },
  { id: "blur", label: "Blur" },
  { id: "brightness", label: "Bright" },
  { id: "contrast", label: "Contrast" },
  { id: "saturate", label: "Vivid" },
];

/** CSS filter chain for a clip's selected presets (DOM + canvas compatible). */
export function filtersToCss(ids: readonly string[]): string {
  const parts: string[] = [];
  for (const id of ids) {
    switch (id) {
      case "grayscale":
        parts.push("grayscale(1)");
        break;
      case "sepia":
        parts.push("sepia(0.8)");
        break;
      case "invert":
        parts.push("invert(1)");
        break;
      case "blur":
        parts.push("blur(6px)");
        break;
      case "brightness":
        parts.push("brightness(1.35)");
        break;
      case "contrast":
        parts.push("contrast(1.4)");
        break;
      case "saturate":
        parts.push("saturate(1.8)");
        break;
    }
  }
  return parts.join(" ");
}

/* --------------------------- text layout -------------------------------- */

export interface TextLayout {
  /** Absolute font size in px. */
  fontSizePx: number;
  /** Anchor point in canvas pixels. */
  x: number;
  y: number;
  textAlign: CanvasTextAlign;
  maxWidth: number;
}

/**
 * Layout math shared by the DOM preview and the canvas exporter so both
 * render text in the same place. `transform.x/y` are percentages of the
 * canvas; `style.fontSize` is a percentage of canvas height.
 */
export function textLayout(clip: Clip, canvasW: number, canvasH: number): TextLayout {
  const style = clip.text?.style;
  const transform = clip.transform;
  const fontSizePx = ((style?.fontSize ?? 8) / 100) * canvasH;
  const align = style?.align ?? "center";
  const centerX = canvasW / 2 + (transform.x / 100) * canvasW;
  const centerY = canvasH / 2 + (transform.y / 100) * canvasH;
  const x =
    align === "left"
      ? centerX - canvasW * 0.4
      : align === "right"
        ? centerX + canvasW * 0.4
        : centerX;
  return {
    fontSizePx,
    x,
    y: centerY,
    textAlign: align === "left" ? "left" : align === "right" ? "right" : "center",
    maxWidth: canvasW * 0.8,
  };
}

export function textStyleToFont(style: TextStyle, fontSizePx: number): string {
  const weight = style.bold ? "700" : "400";
  const italic = style.italic ? "italic " : "";
  return `${italic}${weight} ${fontSizePx}px ${style.fontFamily}`;
}

/* ------------------------------ formatting ------------------------------ */

/** `1:02.5` style timecode (minutes:seconds.tenths). */
export function formatTimecode(t: number): string {
  if (!Number.isFinite(t) || t < 0) t = 0;
  const mins = Math.floor(t / 60);
  const secs = Math.floor(t % 60);
  const tenths = Math.floor((t * 10) % 10);
  return `${mins}:${String(secs).padStart(2, "0")}.${tenths}`;
}

/** `hh:mm:ss:ff` SMPTE-style label used in the monitor readout. */
export function formatFrames(t: number, fps: number): string {
  const total = Math.max(0, Math.round(t * fps));
  const frames = total % fps;
  const secs = Math.floor(total / fps) % 60;
  const mins = Math.floor(total / (fps * 60)) % 60;
  const hours = Math.floor(total / (fps * 3600));
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(hours)}:${p(mins)}:${p(secs)}:${p(frames)}`;
}

/* --------------------------- media resolution --------------------------- */

/** Effective pixel size for an asset (falls back to project canvas). */
export function assetSize(
  asset: MediaAsset | undefined,
  project: Project,
): { width: number; height: number } {
  if (asset && asset.width > 0 && asset.height > 0) {
    return { width: asset.width, height: asset.height };
  }
  return project.canvasSize;
}

/**
 * Kaleido Video Editor — data model.
 *
 * Everything in this file is plain serializable data. All mutation happens
 * through the pure operations in `ops.ts`; components never edit the project
 * in place. The model is intentionally free of runtime objects (media
 * elements, object URLs, class instances) so it round-trips through JSON.
 */

export type TrackKind = "video" | "audio" | "text" | "overlay";

export interface CanvasSize {
  width: number;
  height: number;
}

/** Non-destructive crop mask over a media clip's box, as fractions (0..1). */
export interface CropRect {
  /** Left edge (0..1 of media width). */
  x: number;
  /** Top edge (0..1 of media height). */
  y: number;
  /** Visible width (0..1). */
  w: number;
  /** Visible height (0..1). */
  h: number;
}

export interface Transform {
  /** Horizontal offset as a percentage of canvas width (-100..100, 0 = center). */
  x: number;
  /** Vertical offset as a percentage of canvas height (-100..100, 0 = center). */
  y: number;
  /** 1 = 100%. */
  scale: number;
  /** Degrees, clockwise. */
  rotation: number;
}

export type TextAlign = "left" | "center" | "right";

export interface TextStyle {
  fontFamily: string;
  /** Font size in canvas-height relative units (100 = 100% of canvas height). */
  fontSize: number;
  color: string;
  bold: boolean;
  italic: boolean;
  strokeWidth: number;
  strokeColor: string;
  backgroundColor: string;
  /** 0..1 */
  backgroundOpacity: number;
  align: TextAlign;
}

export interface TextContent {
  value: string;
  style: TextStyle;
}

export type TransitionType = "none" | "fade";

export interface Transition {
  type: TransitionType;
  /** Seconds. */
  duration: number;
}

/** Filter preset ids — see FILTER_PRESETS in `timeline.ts`. */
export type FilterId = string;

export interface Clip {
  id: string;
  /** Id of the imported media asset (or a synthetic asset for text clips). */
  assetId: string;
  /** Timeline position of the clip's first frame, in seconds. */
  start: number;
  /** Timeline length in seconds. */
  duration: number;
  /** Offset into the source media, in seconds (before speed). */
  inPoint: number;
  /** Playback rate multiplier (> 0). */
  speed: number;
  /** 0..1 */
  volume: number;
  /** 0..1 */
  opacity: number;
  transform: Transform;
  /** Optional non-destructive crop mask (media clips only). */
  crop?: CropRect;
  filters: FilterId[];
  /** Present on text-track clips. */
  text?: TextContent;
  transitionIn: Transition;
  transitionOut: Transition;
}

export interface Track {
  id: string;
  kind: TrackKind;
  name: string;
  muted: boolean;
  locked: boolean;
  visible: boolean;
  clips: Clip[];
}

export interface Project {
  id: string;
  name: string;
  canvasSize: CanvasSize;
  fps: number;
  /**
   * Compositing order: index 0 renders on top of index 1, and so on.
   * The timeline UI lists them in array order (first lane at the top), so the
   * visual stack matches the lane stack.
   */
  tracks: Track[];
}

/* ------------------------------ media assets ------------------------------ */

export type MediaKind = "video" | "audio" | "image";

/**
 * An imported media file. `url` is a session-scoped blob URL and is stripped
 * on serialization — after a JSON import the asset metadata survives but the
 * media itself must be re-imported (clips render as "media offline").
 */
export interface MediaAsset {
  id: string;
  name: string;
  kind: MediaKind;
  mimeType: string;
  /** Seconds; 0 when unknown. */
  duration: number;
  width: number;
  height: number;
  size: number;
  url: string;
}

/* ------------------------------- selection ------------------------------- */

export interface Selection {
  trackId: string;
  clipId: string;
}

/* ------------------------------ operations ------------------------------- */

export type TrimEdge = "start" | "end";

export interface TrimOptions {
  /** Shift neighbouring clips to close/open the gap. */
  ripple?: boolean;
  /** Minimum resulting clip duration (defaults to one frame at project fps). */
  minDuration?: number;
  /** Maximum source media available for this clip, in seconds. */
  maxSourceDuration?: number;
}

export interface MoveOptions {
  /** Move the clip to another track (must be the same kind). */
  toTrackId?: string;
  /** Candidate timeline positions the start may snap to. */
  snapTargets?: number[];
  /** Snap radius in seconds. */
  snapThreshold?: number;
}

export interface SpeedOptions {
  ripple?: boolean;
  /** Maximum source media available for this clip, in seconds. */
  maxSourceDuration?: number;
}

export interface DuplicateOptions {
  /** Offset from the original start; defaults to the clip's duration (append). */
  offset?: number;
}

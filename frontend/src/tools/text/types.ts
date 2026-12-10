/**
 * Shared data model for the Text & Typography Studio.
 *
 * A preset is pure DATA: font stack, metrics, colors, decoration and an
 * animation type. Rendering (DOM preview, canvas PNG, CSS export) all read
 * from this one shape so the three stay in sync.
 */

export type AnimationType =
  | "none"
  | "fade"
  | "slide-up"
  | "slide-down"
  | "slide-left"
  | "slide-right"
  | "pop"
  | "bounce"
  | "zoom"
  | "typewriter"
  | "word-highlight"
  | "tracking-in";

export const ANIMATION_TYPES: readonly AnimationType[] = [
  "none",
  "fade",
  "slide-up",
  "slide-down",
  "slide-left",
  "slide-right",
  "pop",
  "bounce",
  "zoom",
  "typewriter",
  "word-highlight",
  "tracking-in",
] as const;

export const ANIMATION_LABELS: Record<AnimationType, string> = {
  none: "None (static)",
  fade: "Fade in",
  "slide-up": "Slide up",
  "slide-down": "Slide down",
  "slide-left": "Slide left",
  "slide-right": "Slide right",
  pop: "Pop",
  bounce: "Bounce",
  zoom: "Zoom in",
  typewriter: "Typewriter (char by char)",
  "word-highlight": "Word-by-word highlight",
  "tracking-in": "Tracking in (letter spacing)",
};

export type PresetCategory =
  | "titles"
  | "lower-thirds"
  | "captions"
  | "end-credits"
  | "labels"
  | "neon"
  | "outline"
  | "gradient"
  | "shadowed"
  | "rounded"
  | "stamped";

export const PRESET_CATEGORIES: readonly PresetCategory[] = [
  "titles",
  "lower-thirds",
  "captions",
  "end-credits",
  "labels",
  "neon",
  "outline",
  "gradient",
  "shadowed",
  "rounded",
  "stamped",
] as const;

export const CATEGORY_LABELS: Record<PresetCategory, string> = {
  titles: "Titles",
  "lower-thirds": "Lower thirds",
  captions: "Captions",
  "end-credits": "End credits",
  labels: "Labels",
  neon: "Neon",
  outline: "Outline",
  gradient: "Gradient",
  shadowed: "Shadowed",
  rounded: "Rounded background",
  stamped: "Stamped",
};

export interface GradientStop {
  /** Color at this position, 0–100. */
  at: number;
  color: string;
}

export interface GradientSpec {
  /** CSS angle in degrees (0 = to top, 90 = to right). */
  angle: number;
  stops: GradientStop[];
}

export interface ShadowSpec {
  color: string;
  offsetX: number;
  offsetY: number;
  blur: number;
}

export interface BackgroundSpec {
  color: string;
  /** Corner radius in px. */
  radius: number;
  paddingX: number;
  paddingY: number;
}

export type TextAlign = "left" | "center" | "right";

export interface TextPreset {
  id: string;
  name: string;
  category: PresetCategory;
  description: string;
  fontFamily: string;
  fontWeight: number;
  fontStyle: "normal" | "italic";
  /** Font size in px at the base (preview) scale. */
  fontSize: number;
  /** Letter spacing in em. */
  letterSpacing: number;
  /** Unitless line height, CSS-style. */
  lineHeight: number;
  color: string;
  /** When set, fills the text instead of `color`. */
  gradient: GradientSpec | null;
  /** Stroke width in px; 0 disables the stroke. */
  strokeWidth: number;
  strokeColor: string;
  shadow: ShadowSpec | null;
  background: BackgroundSpec | null;
  textAlign: TextAlign;
  uppercase: boolean;
  animation: AnimationType;
  /** Default animation duration in ms. */
  durationMs: number;
}

/** Fields every preset must define; used by the schema tests. */
export const REQUIRED_PRESET_FIELDS = [
  "id",
  "name",
  "category",
  "description",
  "fontFamily",
  "fontWeight",
  "fontStyle",
  "fontSize",
  "letterSpacing",
  "lineHeight",
  "color",
  "gradient",
  "strokeWidth",
  "strokeColor",
  "shadow",
  "background",
  "textAlign",
  "uppercase",
  "animation",
  "durationMs",
] as const satisfies readonly (keyof TextPreset)[];

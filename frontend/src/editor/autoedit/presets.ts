/**
 * Auto-edit presets for "Generate My Video".
 *
 * Each preset is a real, deterministic editing recipe: pacing, transition
 * style, consistent filters, ordering behaviour and default analysis options.
 * Nothing here talks to a server — the whole pipeline runs in the browser.
 */

export interface AutoEditPreset {
  id: string;
  label: string;
  description: string;
  /** Target canvas the edit is rebuilt on (portrait presets re-frame). */
  canvas: { width: number; height: number };
  /** Target seconds per cut before jitter. */
  clipLen: number;
  /** 0..1 duration randomization around clipLen. */
  jitter: number;
  minClip: number;
  transition: "none" | "fade";
  transitionDur: number;
  /** Consistent look: FILTER_PRESETS ids applied to every media clip. */
  filters: string[];
  /** Default state of the "sync cuts to beats" option. */
  musicSync: boolean;
  /** Default state of the "remove silent pauses" option. */
  removePauses: boolean;
  /** "none" | opening title | opening + closing card. */
  titles: "none" | "opening" | "opening-closing";
  /** 0 = keep source order, 1 = highlight-driven shuffle. */
  randomness: number;
  /** Force chronological ordering (documentary / presentation). */
  chronological?: boolean;
  /** Default seconds per still image. */
  imageLen: number;
}

export const AUTO_EDIT_PRESETS: readonly AutoEditPreset[] = [
  {
    id: "tiktok",
    label: "TikTok / Reels / Shorts",
    description: "9:16 vertical, fast2–3s cuts, punchy contrast, beat-aligned.",
    canvas: { width: 1080, height: 1920 },
    clipLen: 2.5,
    jitter: 0.35,
    minClip: 0.8,
    transition: "fade",
    transitionDur: 0.2,
    filters: ["contrast"],
    musicSync: true,
    removePauses: true,
    titles: "opening",
    randomness: 0.8,
    imageLen: 2.5,
  },
  {
    id: "youtube",
    label: "YouTube video",
    description: "Balanced 16:9 pacing with an opening title and end card.",
    canvas: { width: 1920, height: 1080 },
    clipLen: 5,
    jitter: 0.3,
    minClip: 1.2,
    transition: "fade",
    transitionDur: 0.3,
    filters: [],
    musicSync: true,
    removePauses: true,
    titles: "opening-closing",
    randomness: 0.4,
    imageLen: 4,
  },
  {
    id: "cinematic",
    label: "Cinematic montage",
    description: "Longer takes, slow fade transitions, contrast grade, no music cuts.",
    canvas: { width: 1920, height: 1080 },
    clipLen: 3.5,
    jitter: 0.2,
    minClip: 1.5,
    transition: "fade",
    transitionDur: 0.7,
    filters: ["contrast"],
    musicSync: false,
    removePauses: false,
    titles: "opening",
    randomness: 0.5,
    imageLen: 4,
  },
  {
    id: "travel",
    label: "Travel video",
    description: "Lively highlight order, bright look, beat-synced cuts.",
    canvas: { width: 1920, height: 1080 },
    clipLen: 4,
    jitter: 0.4,
    minClip: 1,
    transition: "fade",
    transitionDur: 0.4,
    filters: ["brightness"],
    musicSync: true,
    removePauses: true,
    titles: "opening",
    randomness: 0.75,
    imageLen: 3.5,
  },
  {
    id: "product",
    label: "Product advertisement",
    description: "Square1:1, tight3s cuts, consistent bright contrast, CTA end card.",
    canvas: { width: 1080, height: 1080 },
    clipLen: 3,
    jitter: 0.15,
    minClip: 1,
    transition: "fade",
    transitionDur: 0.3,
    filters: ["contrast", "brightness"],
    musicSync: true,
    removePauses: true,
    titles: "opening-closing",
    randomness: 0.3,
    imageLen: 3,
  },
  {
    id: "family",
    label: "Family memories",
    description: "Gentle5s moments, soft fades, pause removal, warm title.",
    canvas: { width: 1920, height: 1080 },
    clipLen: 5,
    jitter: 0.5,
    minClip: 1.5,
    transition: "fade",
    transitionDur: 0.5,
    filters: [],
    musicSync: false,
    removePauses: true,
    titles: "opening",
    randomness: 0.6,
    imageLen: 4.5,
  },
  {
    id: "gaming",
    label: "Gaming montage",
    description: "Aggressive2s cuts, high energy, contrast, beat-driven.",
    canvas: { width: 1920, height: 1080 },
    clipLen: 2,
    jitter: 0.3,
    minClip: 0.6,
    transition: "fade",
    transitionDur: 0.15,
    filters: ["contrast"],
    musicSync: true,
    removePauses: false,
    titles: "none",
    randomness: 0.9,
    imageLen: 2,
  },
  {
    id: "music-video",
    label: "Music video",
    description: "Rapid1.5–2s hits locked to detected beats, minimal titles.",
    canvas: { width: 1920, height: 1080 },
    clipLen: 1.6,
    jitter: 0.15,
    minClip: 0.5,
    transition: "fade",
    transitionDur: 0.1,
    filters: [],
    musicSync: true,
    removePauses: false,
    titles: "none",
    randomness: 0.85,
    imageLen: 1.8,
  },
  {
    id: "documentary",
    label: "Documentary",
    description: "Chronological story order, long6s takes, calm fades.",
    canvas: { width: 1920, height: 1080 },
    clipLen: 6,
    jitter: 0.2,
    minClip: 2,
    transition: "fade",
    transitionDur: 0.4,
    filters: [],
    musicSync: false,
    removePauses: true,
    titles: "opening",
    chronological: true,
    randomness: 0,
    imageLen: 5,
  },
  {
    id: "presentation",
    label: "Professional presentation",
    description: "Steady source order, slide-like stills, opening + closing card.",
    canvas: { width: 1920, height: 1080 },
    clipLen: 5,
    jitter: 0.1,
    minClip: 2,
    transition: "fade",
    transitionDur: 0.35,
    filters: [],
    musicSync: false,
    removePauses: false,
    titles: "opening-closing",
    chronological: true,
    randomness: 0,
    imageLen: 5,
  },
];

export function getPreset(id: string): AutoEditPreset {
  return AUTO_EDIT_PRESETS.find((p) => p.id === id) ?? AUTO_EDIT_PRESETS[1];
}

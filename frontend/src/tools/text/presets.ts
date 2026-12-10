/**
 * Original preset library for the Text & Typography Studio.
 *
 * Every entry is data (no CSS strings, no proprietary fonts, no branded
 * templates): font stack, metrics, color/gradient, stroke, shadow,
 * background pill, alignment, case and an animation. Names and looks are
 * original to Kaleido Studio.
 */

import type { PresetCategory, TextPreset } from "./types";
import { DEFAULT_FONT_STACK } from "./fonts";

type Overrides = Partial<Omit<TextPreset, "id" | "name" | "category" | "description">>;

const DEFAULTS: Omit<TextPreset, "id" | "name" | "category" | "description"> = {
  fontFamily: DEFAULT_FONT_STACK,
  fontWeight: 700,
  fontStyle: "normal",
  fontSize: 52,
  letterSpacing: 0,
  lineHeight: 1.15,
  color: "#f2f3f6",
  gradient: null,
  strokeWidth: 0,
  strokeColor: "#000000",
  shadow: null,
  background: null,
  textAlign: "center",
  uppercase: false,
  animation: "fade",
  durationMs: 900,
};

function p(
  id: string,
  name: string,
  category: PresetCategory,
  description: string,
  o: Overrides = {},
): TextPreset {
  return { ...DEFAULTS, id, name, category, description, ...o };
}

const SERIF = 'Georgia, "Times New Roman", serif';
const MONO =
  'ui-monospace, "SFMono-Regular", Menlo, Consolas, "Liberation Mono", monospace';
const GROTESK = '"Helvetica Neue", Helvetica, Arial, sans-serif';
const HEAVY = '"DejaVu Sans", "Bitstream Vera Sans", Verdana, sans-serif';

export const TEXT_PRESETS: readonly TextPreset[] = [
  /* ---------------------------------------------------------------- titles */
  p("title-impact-block", "Impact Block", "titles",
    "Heavy uppercase system sans, tight tracking, drops in from below.",
    { fontFamily: HEAVY, fontWeight: 900, fontSize: 76, letterSpacing: -0.02, uppercase: true, textAlign: "center", animation: "slide-up", durationMs: 800 }),
  p("title-clean-editorial", "Clean Editorial", "titles",
    "Serif headline at book weight with generous line height — magazine feel.",
    { fontFamily: SERIF, fontWeight: 400, fontSize: 60, lineHeight: 1.2, color: "#14161b", textAlign: "left", animation: "fade" }),
  p("title-gradient-hero", "Gradient Hero", "titles",
    "Wide-tracking hero title with a violet-to-teal gradient fill.",
    { fontWeight: 800, fontSize: 68, letterSpacing: 0.01, uppercase: true, gradient: { angle: 110, stops: [{ at: 0, color: "#7c5cff" }, { at: 100, color: "#21d0b2" }] }, animation: "tracking-in", durationMs: 1100 }),
  p("title-punch-outline", "Punch Outline", "titles",
    "Ultra-bold fill with a hard dark outline — comic-book punch.",
    { fontFamily: HEAVY, fontWeight: 900, fontSize: 70, uppercase: true, color: "#ffd166", strokeWidth: 4, strokeColor: "#101115", textAlign: "center", animation: "pop", durationMs: 700 }),
  p("title-minimal-thin", "Minimal Thin", "titles",
    "Hairline weight with airy tracking for quiet, elegant openers.",
    { fontWeight: 200, fontSize: 56, letterSpacing: 0.12, uppercase: true, color: "#a8aebc", animation: "fade", durationMs: 1200 }),
  p("title-left-rail", "Bold Left Rail", "titles",
    "Left-aligned bold statement sliding in from the right edge.",
    { fontWeight: 800, fontSize: 62, lineHeight: 1.1, textAlign: "left", color: "#f2f3f6", animation: "slide-left", durationMs: 800 }),
  p("title-kinetic-stack", "Kinetic Stack", "titles",
    "Words light up one after another for a kinetic, beat-driven title.",
    { fontFamily: HEAVY, fontWeight: 900, fontSize: 66, uppercase: true, letterSpacing: 0.02, color: "#ffffff", background: { color: "#101115", radius: 10, paddingX: 24, paddingY: 14 }, animation: "word-highlight", durationMs: 1600 }),
  p("title-serif-pop", "Serif Pop", "titles",
    "Italic serif headline that springs in oversized then settles.",
    { fontFamily: SERIF, fontWeight: 700, fontStyle: "italic", fontSize: 64, color: "#ff7a59", animation: "pop", durationMs: 750 }),
  p("title-caps-track", "Caps Track", "titles",
    "Condensed-feel grotesk caps with measured tracking and a clean fade.",
    { fontFamily: GROTESK, fontWeight: 700, fontSize: 46, letterSpacing: 0.08, uppercase: true, color: "#e8eaf0", animation: "fade", durationMs: 900 }),
  p("title-question-hook", "Question Hook", "titles",
    "Types the question out character by character — great for openers.",
    { fontWeight: 700, fontSize: 54, textAlign: "left", color: "#f2f3f6", animation: "typewriter", durationMs: 1500 }),

  /* ----------------------------------------------------------- lower thirds */
  p("lower-news-bar", "News Bar", "lower-thirds",
    "Classic broadcast name bar: solid blue plate, white caps, slides left.",
    { fontWeight: 700, fontSize: 34, letterSpacing: 0.03, uppercase: true, color: "#ffffff", background: { color: "#1d4ed8", radius: 2, paddingX: 22, paddingY: 12 }, textAlign: "left", animation: "slide-left", durationMs: 700 }),
  p("lower-name-underline", "Name Underline", "lower-thirds",
    "Dark plate with a name line that rises into place from the bottom.",
    { fontWeight: 600, fontSize: 32, color: "#ffffff", background: { color: "#14161b", radius: 6, paddingX: 20, paddingY: 10 }, textAlign: "left", animation: "slide-up", durationMs: 700 }),
  p("lower-glass-chip", "Glass Chip", "lower-thirds",
    "Translucent chip with soft shadow, drifting in from the right.",
    { fontWeight: 600, fontSize: 30, color: "#f2f3f6", background: { color: "#1b1e25cc", radius: 14, paddingX: 20, paddingY: 10 }, shadow: { color: "rgba(0,0,0,0.45)", offsetX: 0, offsetY: 6, blur: 18 }, animation: "slide-right", durationMs: 750 }),
  p("lower-accent-edge", "Accent Edge", "lower-thirds",
    "Coral plate with tight padding — a compact credit chip.",
    { fontWeight: 700, fontSize: 28, letterSpacing: 0.02, color: "#101115", background: { color: "#ff7a59", radius: 6, paddingX: 18, paddingY: 9 }, textAlign: "left", animation: "slide-left", durationMs: 650 }),
  p("lower-gradient-strip", "Gradient Strip", "lower-thirds",
    "Dark strip carrying a teal gradient name — modern documentary style.",
    { fontWeight: 700, fontSize: 30, color: "#ffffff", gradient: { angle: 90, stops: [{ at: 0, color: "#21d0b2" }, { at: 100, color: "#7c5cff" }] }, background: { color: "#0c0d10", radius: 8, paddingX: 20, paddingY: 11 }, textAlign: "left", animation: "fade", durationMs: 800 }),
  p("lower-minimal-line", "Minimal Line", "lower-thirds",
    "Small tracked caps with no plate — quiet, modern lower third.",
    { fontWeight: 600, fontSize: 26, letterSpacing: 0.14, uppercase: true, color: "#e8eaf0", textAlign: "left", animation: "tracking-in", durationMs: 900 }),
  p("lower-sub-author", "Subtitle Author", "lower-thirds",
    "Centered author credit with a deep readable shadow.",
    { fontWeight: 500, fontSize: 28, color: "#ffffff", shadow: { color: "rgba(0,0,0,0.85)", offsetX: 0, offsetY: 2, blur: 8 }, textAlign: "center", animation: "fade", durationMs: 800 }),
  p("lower-live-badge", "Live Badge", "lower-thirds",
    "Red live-style badge that pops onto the screen.",
    { fontFamily: HEAVY, fontWeight: 900, fontSize: 28, letterSpacing: 0.1, uppercase: true, color: "#ffffff", background: { color: "#dc2626", radius: 999, paddingX: 20, paddingY: 9 }, animation: "pop", durationMs: 600 }),

  /* --------------------------------------------------------------- captions */
  p("caption-classic-white", "Classic White", "captions",
    "The default subtitle look: white text, soft shadow, bottom center.",
    { fontWeight: 600, fontSize: 38, color: "#ffffff", shadow: { color: "rgba(0,0,0,0.9)", offsetX: 0, offsetY: 2, blur: 6 }, textAlign: "center", animation: "fade", durationMs: 500 }),
  p("caption-boxed-black", "Boxed Black", "captions",
    "White on a tight black box — readable over any footage.",
    { fontWeight: 600, fontSize: 34, color: "#ffffff", background: { color: "#000000", radius: 4, paddingX: 14, paddingY: 8 }, textAlign: "center", animation: "none", durationMs: 600 }),
  p("caption-karaoke-pop", "Karaoke Pop", "captions",
    "Words pop in sequence like a karaoke bounce.",
    { fontFamily: HEAVY, fontWeight: 900, fontSize: 44, uppercase: true, color: "#facc15", animation: "word-highlight", durationMs: 1400 }),
  p("caption-typewriter-note", "Typewriter Note", "captions",
    "Monospace caption typed out one character at a time.",
    { fontFamily: MONO, fontWeight: 500, fontSize: 30, color: "#4ade80", background: { color: "#05060a", radius: 6, paddingX: 16, paddingY: 10 }, textAlign: "left", animation: "typewriter", durationMs: 1600 }),
  p("caption-marker", "Marker Highlight", "captions",
    "Yellow highlighter plate with dark text — hand-marked emphasis.",
    { fontWeight: 700, fontSize: 34, color: "#101115", background: { color: "#fde047", radius: 4, paddingX: 12, paddingY: 7 }, textAlign: "center", animation: "none", durationMs: 600 }),
  p("caption-outlined-bold", "Outlined Bold", "captions",
    "Bold white caption with a 2px dark outline, no plate needed.",
    { fontFamily: HEAVY, fontWeight: 900, fontSize: 40, color: "#ffffff", strokeWidth: 2, strokeColor: "#000000", textAlign: "center", animation: "fade", durationMs: 550 }),
  p("caption-soft-rounded", "Soft Rounded", "captions",
    "Light gray rounded plate with medium radius — friendly captions.",
    { fontWeight: 500, fontSize: 32, color: "#e8eaf0", background: { color: "#22262f", radius: 16, paddingX: 18, paddingY: 10 }, textAlign: "center", animation: "slide-up", durationMs: 650 }),
  p("caption-minimal-track", "Minimal Track", "captions",
    "Small tracked caption that tightens into place.",
    { fontWeight: 500, fontSize: 26, letterSpacing: 0.06, color: "#d5d9e2", shadow: { color: "rgba(0,0,0,0.8)", offsetX: 0, offsetY: 1, blur: 4 }, textAlign: "center", animation: "tracking-in", durationMs: 900 }),

  /* ------------------------------------------------------------ end credits */
  p("credits-role-line", "Role Line", "end-credits",
    "Small-caps crew role that fades in — the classic credit line.",
    { fontFamily: SERIF, fontWeight: 400, fontSize: 30, letterSpacing: 0.2, uppercase: true, color: "#d5d9e2", textAlign: "center", animation: "fade", durationMs: 900 }),
  p("credits-cast-list", "Cast List", "end-credits",
    "Left-aligned list style with open line height for scrolling credits.",
    { fontFamily: SERIF, fontWeight: 400, fontSize: 34, lineHeight: 1.7, color: "#e8eaf0", textAlign: "left", animation: "slide-up", durationMs: 1200 }),
  p("credits-fade-center", "Fade Center", "end-credits",
    "Centered serif credit that simply dissolves in.",
    { fontFamily: SERIF, fontWeight: 400, fontSize: 44, color: "#f2f3f6", textAlign: "center", animation: "fade", durationMs: 1400 }),
  p("credits-outline-scroll", "Outline Scroll", "end-credits",
    "Hollow outlined credit rising slowly like a crawl.",
    { fontFamily: HEAVY, fontWeight: 900, fontSize: 52, uppercase: true, color: "#0c0d10", strokeWidth: 2, strokeColor: "#e8eaf0", textAlign: "center", animation: "slide-up", durationMs: 1600 }),
  p("credits-thanks-gradient", "Thanks Gradient", "end-credits",
    "Warm gradient thank-you card for the closing frame.",
    { fontFamily: SERIF, fontWeight: 700, fontStyle: "italic", fontSize: 58, gradient: { angle: 120, stops: [{ at: 0, color: "#ff7a59" }, { at: 100, color: "#facc15" }] }, textAlign: "center", animation: "zoom", durationMs: 1000 }),
  p("credits-mono-finale", "Mono Finale", "end-credits",
    "Monospace production tag that tightens into place.",
    { fontFamily: MONO, fontWeight: 500, fontSize: 28, letterSpacing: 0.1, color: "#a8aebc", textAlign: "center", animation: "tracking-in", durationMs: 1100 }),
  p("credits-bold-stamp-end", "Bold Stamp End", "end-credits",
    "Heavy outlined studio tag that stamps onto the final frame.",
    { fontFamily: HEAVY, fontWeight: 900, fontSize: 48, uppercase: true, color: "#101115", strokeWidth: 3, strokeColor: "#f2f3f6", textAlign: "center", animation: "pop", durationMs: 700 }),

  /* ----------------------------------------------------------------- labels */
  p("label-chip-blue", "Chip Blue", "labels",
    "Compact blue pill label for tags and categories.",
    { fontWeight: 600, fontSize: 24, color: "#ffffff", background: { color: "#2563eb", radius: 999, paddingX: 16, paddingY: 7 }, animation: "pop", durationMs: 550 }),
  p("label-chip-soft", "Chip Soft", "labels",
    "Soft light pill with dark text — neutral UI label.",
    { fontWeight: 600, fontSize: 24, color: "#14161b", background: { color: "#e8eaf0", radius: 999, paddingX: 16, paddingY: 7 }, animation: "fade", durationMs: 550 }),
  p("label-tag-yellow", "Tag Yellow", "labels",
    "Yellow uppercase tag with a tight plate — warning-label energy.",
    { fontWeight: 800, fontSize: 24, letterSpacing: 0.06, uppercase: true, color: "#101115", background: { color: "#facc15", radius: 4, paddingX: 12, paddingY: 6 }, animation: "none", durationMs: 500 }),
  p("label-badge-red", "Badge Red", "labels",
    "Red uppercase badge that springs in — alerts and hot tags.",
    { fontFamily: HEAVY, fontWeight: 900, fontSize: 24, letterSpacing: 0.05, uppercase: true, color: "#ffffff", background: { color: "#ef4444", radius: 6, paddingX: 14, paddingY: 7 }, animation: "pop", durationMs: 550 }),
  p("label-number-lead", "Number Lead", "labels",
    "Big bold numeric label for list items and counters.",
    { fontFamily: HEAVY, fontWeight: 900, fontSize: 40, color: "#7c5cff", textAlign: "left", animation: "zoom", durationMs: 600 }),
  p("label-mono-code", "Mono Code", "labels",
    "Monospace chip on a dark plate — code and technical tags.",
    { fontFamily: MONO, fontWeight: 500, fontSize: 22, letterSpacing: 0.02, color: "#4ade80", background: { color: "#05060a", radius: 6, paddingX: 12, paddingY: 6 }, textAlign: "left", animation: "typewriter", durationMs: 900 }),
  p("label-shadowed-chip", "Shadowed Chip", "labels",
    "Elevated chip with a soft drop shadow for floating labels.",
    { fontWeight: 600, fontSize: 24, color: "#f2f3f6", background: { color: "#1b1e25", radius: 999, paddingX: 16, paddingY: 7 }, shadow: { color: "rgba(0,0,0,0.5)", offsetX: 0, offsetY: 5, blur: 14 }, animation: "slide-down", durationMs: 650 }),
  p("label-status-dot", "Status Label", "labels",
    "Teal status label with wide tracking — “ready / live” states.",
    { fontWeight: 700, fontSize: 22, letterSpacing: 0.1, uppercase: true, color: "#21d0b2", background: { color: "#0c0d10", radius: 999, paddingX: 14, paddingY: 6 }, animation: "fade", durationMs: 600 }),

  /* ------------------------------------------------------------------- neon */
  p("neon-cyan-glow", "Cyan Glow", "neon",
    "Cyan text with a wide glow on a near-black plate.",
    { fontWeight: 700, fontSize: 52, letterSpacing: 0.04, uppercase: true, color: "#67e8f9", shadow: { color: "rgba(103,232,249,0.85)", offsetX: 0, offsetY: 0, blur: 24 }, background: { color: "#05060a", radius: 12, paddingX: 22, paddingY: 14 }, animation: "fade", durationMs: 1000 }),
  p("neon-magenta-pulse", "Magenta Pulse", "neon",
    "Hot magenta sign that pops on with a pink halo.",
    { fontWeight: 800, fontSize: 54, letterSpacing: 0.02, uppercase: true, color: "#f0abfc", shadow: { color: "rgba(236,72,153,0.9)", offsetX: 0, offsetY: 0, blur: 22 }, background: { color: "#0c0d10", radius: 10, paddingX: 20, paddingY: 12 }, animation: "pop", durationMs: 700 }),
  p("neon-green-terminal", "Terminal Green", "neon",
    "Monospace terminal glow typed out character by character.",
    { fontFamily: MONO, fontWeight: 500, fontSize: 34, color: "#4ade80", shadow: { color: "rgba(74,222,128,0.8)", offsetX: 0, offsetY: 0, blur: 16 }, background: { color: "#05060a", radius: 8, paddingX: 18, paddingY: 12 }, textAlign: "left", animation: "typewriter", durationMs: 1400 }),
  p("neon-blue-halo", "Blue Halo", "neon",
    "Electric blue headline with a soft halo, tightening tracking.",
    { fontWeight: 700, fontSize: 50, uppercase: true, color: "#93c5fd", shadow: { color: "rgba(59,130,246,0.85)", offsetX: 0, offsetY: 0, blur: 26 }, textAlign: "center", animation: "tracking-in", durationMs: 1200 }),
  p("neon-dual-glow", "Dual Glow", "neon",
    "Gradient lettering with a violet glow behind it.",
    { fontWeight: 800, fontSize: 52, uppercase: true, gradient: { angle: 90, stops: [{ at: 0, color: "#a5f3fc" }, { at: 100, color: "#c4b5fd" }] }, shadow: { color: "rgba(124,92,255,0.75)", offsetX: 0, offsetY: 0, blur: 24 }, background: { color: "#0c0d10", radius: 12, paddingX: 22, paddingY: 14 }, animation: "zoom", durationMs: 900 }),
  p("neon-hot-pink", "Hot Pink Sign", "neon",
    "Bouncy pink sign — playful energy for shorts.",
    { fontWeight: 900, fontSize: 56, uppercase: true, color: "#f472b6", shadow: { color: "rgba(244,114,182,0.85)", offsetX: 0, offsetY: 0, blur: 20 }, textAlign: "center", animation: "bounce", durationMs: 1100 }),
  p("neon-white-hot", "White Hot", "neon",
    "White-hot core with an icy outer glow.",
    { fontWeight: 700, fontSize: 48, letterSpacing: 0.03, uppercase: true, color: "#ffffff", shadow: { color: "rgba(165,243,252,0.9)", offsetX: 0, offsetY: 0, blur: 22 }, background: { color: "#05060a", radius: 10, paddingX: 20, paddingY: 12 }, animation: "fade", durationMs: 900 }),
  p("neon-violet-dream", "Violet Dream", "neon",
    "Violet neon that slides up out of the dark.",
    { fontWeight: 700, fontSize: 50, letterSpacing: 0.05, uppercase: true, color: "#c4b5fd", shadow: { color: "rgba(139,92,246,0.85)", offsetX: 0, offsetY: 0, blur: 24 }, textAlign: "center", animation: "slide-up", durationMs: 900 }),

  /* ---------------------------------------------------------------- outline */
  p("outline-hollow-white", "Hollow White", "outline",
    "White outline with a dark fill — hollow display type.",
    { fontFamily: HEAVY, fontWeight: 900, fontSize: 72, uppercase: true, color: "#0c0d10", strokeWidth: 3, strokeColor: "#ffffff", textAlign: "center", animation: "fade", durationMs: 900 }),
  p("outline-hollow-cyan", "Hollow Cyan", "outline",
    "Cyan stroke over a dark fill for poster-style headings.",
    { fontFamily: HEAVY, fontWeight: 900, fontSize: 66, uppercase: true, color: "#0c0d10", strokeWidth: 3, strokeColor: "#22d3ee", textAlign: "center", animation: "zoom", durationMs: 850 }),
  p("outline-comic-fat", "Comic Fat", "outline",
    "Fat black outline on a light fill — sticker/comic look.",
    { fontFamily: HEAVY, fontWeight: 900, fontSize: 64, color: "#f2f3f6", strokeWidth: 5, strokeColor: "#000000", textAlign: "center", animation: "pop", durationMs: 700 }),
  p("outline-serif-hollow", "Serif Hollow", "outline",
    "Serif display with a fine outline — engraved feel.",
    { fontFamily: SERIF, fontWeight: 700, fontSize: 60, color: "#0c0d10", strokeWidth: 2, strokeColor: "#d5d9e2", textAlign: "center", animation: "fade", durationMs: 950 }),
  p("outline-gradient-fill", "Gradient Fill", "outline",
    "Gradient fill inside a crisp white outline.",
    { fontWeight: 800, fontSize: 62, uppercase: true, color: "#ffffff", gradient: { angle: 120, stops: [{ at: 0, color: "#f472b6" }, { at: 100, color: "#7c5cff" }] }, strokeWidth: 2, strokeColor: "#ffffff", textAlign: "center", animation: "tracking-in", durationMs: 1100 }),
  p("outline-shadowed-hollow", "Shadowed Hollow", "outline",
    "Hollow heading with a deep shadow for layered depth.",
    { fontFamily: HEAVY, fontWeight: 900, fontSize: 64, uppercase: true, color: "#0c0d10", strokeWidth: 3, strokeColor: "#e8eaf0", shadow: { color: "rgba(0,0,0,0.75)", offsetX: 6, offsetY: 8, blur: 0 }, textAlign: "center", animation: "slide-up", durationMs: 850 }),
  p("outline-mono-tag", "Mono Tag", "outline",
    "Monospace outlined tag with wide tracking.",
    { fontFamily: MONO, fontWeight: 700, fontSize: 34, letterSpacing: 0.08, uppercase: true, color: "#05060a", strokeWidth: 2, strokeColor: "#4ade80", textAlign: "left", animation: "typewriter", durationMs: 1300 }),

  /* --------------------------------------------------------------- gradient */
  p("gradient-sunset", "Sunset Warm", "gradient",
    "Orange-to-pink gradient headline, warm and energetic.",
    { fontWeight: 800, fontSize: 64, gradient: { angle: 100, stops: [{ at: 0, color: "#fb923c" }, { at: 100, color: "#ec4899" }] }, textAlign: "center", animation: "fade", durationMs: 900 }),
  p("gradient-ocean", "Ocean Deep", "gradient",
    "Blue-to-teal gradient with calm editorial spacing.",
    { fontWeight: 700, fontSize: 60, gradient: { angle: 90, stops: [{ at: 0, color: "#38bdf8" }, { at: 100, color: "#21d0b2" }] }, textAlign: "center", animation: "slide-up", durationMs: 900 }),
  p("gradient-violet-mint", "Violet Mint", "gradient",
    "Violet into mint — the signature two-tone display.",
    { fontWeight: 800, fontSize: 66, uppercase: true, gradient: { angle: 110, stops: [{ at: 0, color: "#8b5cf6" }, { at: 100, color: "#34d399" }] }, textAlign: "center", animation: "zoom", durationMs: 850 }),
  p("gradient-fire", "Fire Line", "gradient",
    "Red-to-yellow heat gradient for high-impact moments.",
    { fontFamily: HEAVY, fontWeight: 900, fontSize: 68, uppercase: true, gradient: { angle: 90, stops: [{ at: 0, color: "#ef4444" }, { at: 100, color: "#fbbf24" }] }, textAlign: "center", animation: "pop", durationMs: 700 }),
  p("gradient-aurora", "Aurora Three", "gradient",
    "Three-stop green→cyan→blue aurora sweep.",
    { fontWeight: 700, fontSize: 58, gradient: { angle: 90, stops: [{ at: 0, color: "#34d399" }, { at: 50, color: "#22d3ee" }, { at: 100, color: "#60a5fa" }] }, textAlign: "center", animation: "fade", durationMs: 1000 }),
  p("gradient-candy", "Candy Pop", "gradient",
    "Pink-to-purple candy gradient that bounces in.",
    { fontWeight: 800, fontSize: 62, gradient: { angle: 130, stops: [{ at: 0, color: "#f472b6" }, { at: 100, color: "#a78bfa" }] }, textAlign: "center", animation: "bounce", durationMs: 1100 }),
  p("gradient-gold", "Gold Leaf", "gradient",
    "Amber-to-gold gradient serif for premium titles.",
    { fontFamily: SERIF, fontWeight: 700, fontSize: 60, gradient: { angle: 100, stops: [{ at: 0, color: "#fde68a" }, { at: 100, color: "#f59e0b" }] }, textAlign: "center", animation: "tracking-in", durationMs: 1100 }),
  p("gradient-ice", "Ice Wash", "gradient",
    "White-to-ice-blue gradient — clean and cold.",
    { fontWeight: 600, fontSize: 56, letterSpacing: 0.02, gradient: { angle: 180, stops: [{ at: 0, color: "#ffffff" }, { at: 100, color: "#bae6fd" }] }, textAlign: "center", animation: "fade", durationMs: 950 }),

  /* --------------------------------------------------------------- shadowed */
  p("shadow-deep-soft", "Deep Soft", "shadowed",
    "Large soft drop shadow under clean bold text.",
    { fontWeight: 700, fontSize: 58, color: "#f2f3f6", shadow: { color: "rgba(0,0,0,0.75)", offsetX: 0, offsetY: 14, blur: 30 }, textAlign: "center", animation: "fade", durationMs: 900 }),
  p("shadow-hard-offset", "Hard Offset", "shadowed",
    "Solid zero-blur offset shadow — retro print depth.",
    { fontFamily: HEAVY, fontWeight: 900, fontSize: 60, uppercase: true, color: "#f2f3f6", shadow: { color: "#7c5cff", offsetX: 7, offsetY: 7, blur: 0 }, textAlign: "center", animation: "slide-left", durationMs: 750 }),
  p("shadow-glow-white", "White Glow", "shadowed",
    "Soft white halo lifting text off busy backgrounds.",
    { fontWeight: 700, fontSize: 54, color: "#ffffff", shadow: { color: "rgba(255,255,255,0.65)", offsetX: 0, offsetY: 0, blur: 20 }, textAlign: "center", animation: "fade", durationMs: 900 }),
  p("shadow-long-tail", "Long Tail", "shadowed",
    "Long downward shadow for a tall, poster-like silhouette.",
    { fontFamily: HEAVY, fontWeight: 900, fontSize: 62, uppercase: true, color: "#facc15", shadow: { color: "rgba(0,0,0,0.7)", offsetX: 0, offsetY: 24, blur: 40 }, textAlign: "center", animation: "slide-down", durationMs: 850 }),
  p("shadow-colored-violet", "Violet Cast", "shadowed",
    "Violet colored shadow for a soft branded glow.",
    { fontWeight: 800, fontSize: 56, color: "#f2f3f6", shadow: { color: "rgba(124,92,255,0.7)", offsetX: 0, offsetY: 10, blur: 26 }, textAlign: "center", animation: "zoom", durationMs: 900 }),
  p("shadow-subtle-card", "Subtle Card", "shadowed",
    "Small tight shadow — reads like text on a raised card.",
    { fontWeight: 600, fontSize: 44, color: "#e8eaf0", shadow: { color: "rgba(0,0,0,0.55)", offsetX: 0, offsetY: 3, blur: 10 }, textAlign: "center", animation: "fade", durationMs: 800 }),
  p("shadow-emboss-light", "Emboss Light", "shadowed",
    "Light emboss shadow on a dark plate — pressed-in look.",
    { fontWeight: 700, fontSize: 48, uppercase: true, letterSpacing: 0.04, color: "#a8aebc", background: { color: "#14161b", radius: 12, paddingX: 20, paddingY: 12 }, shadow: { color: "rgba(255,255,255,0.45)", offsetX: 0, offsetY: 2, blur: 3 }, textAlign: "center", animation: "none", durationMs: 800 }),

  /* ------------------------------------------------------- rounded background */
  p("rounded-pill-white", "Pill White", "rounded",
    "White pill with dark text — the friendly default chip.",
    { fontWeight: 700, fontSize: 34, color: "#101115", background: { color: "#ffffff", radius: 999, paddingX: 26, paddingY: 14 }, animation: "pop", durationMs: 600 }),
  p("rounded-card-dark", "Card Dark", "rounded",
    "Dark card plate with generous radius for quotes and titles.",
    { fontWeight: 600, fontSize: 38, color: "#f2f3f6", background: { color: "#14161b", radius: 18, paddingX: 28, paddingY: 18 }, shadow: { color: "rgba(0,0,0,0.5)", offsetX: 0, offsetY: 8, blur: 24 }, animation: "slide-up", durationMs: 750 }),
  p("rounded-accent-teal", "Accent Teal", "rounded",
    "Teal plate with white text — positive callouts.",
    { fontWeight: 700, fontSize: 34, color: "#ffffff", background: { color: "#0d9488", radius: 12, paddingX: 24, paddingY: 13 }, animation: "slide-right", durationMs: 700 }),
  p("rounded-soft-gray", "Soft Gray", "rounded",
    "Light gray rounded plate with dark text — neutral notes.",
    { fontWeight: 500, fontSize: 34, color: "#14161b", background: { color: "#e5e7eb", radius: 20, paddingX: 26, paddingY: 14 }, animation: "fade", durationMs: 700 }),
  p("rounded-square-compact", "Compact Square", "rounded",
    "Tight square-ish plate for dense UI labels.",
    { fontWeight: 700, fontSize: 26, letterSpacing: 0.03, uppercase: true, color: "#ffffff", background: { color: "#4f46e5", radius: 8, paddingX: 14, paddingY: 8 }, animation: "none", durationMs: 500 }),
  p("rounded-glass-panel", "Glass Panel", "rounded",
    "Frosted glass panel with a light border-less plate.",
    { fontWeight: 600, fontSize: 36, color: "#f2f3f6", background: { color: "#ffffff24", radius: 16, paddingX: 26, paddingY: 16 }, shadow: { color: "rgba(0,0,0,0.35)", offsetX: 0, offsetY: 10, blur: 30 }, animation: "fade", durationMs: 850 }),
  p("rounded-note-yellow", "Yellow Note", "rounded",
    "Sticky-note plate with dark text — reminders and tips.",
    { fontWeight: 600, fontSize: 32, color: "#1f2937", background: { color: "#fef3c7", radius: 10, paddingX: 22, paddingY: 13 }, textAlign: "left", animation: "slide-down", durationMs: 700 }),
  p("rounded-black-caption", "Black Pill Caption", "rounded",
    "Wide black pill for captions over video — big radius, big padding.",
    { fontWeight: 600, fontSize: 34, color: "#ffffff", background: { color: "#000000", radius: 999, paddingX: 30, paddingY: 15 }, animation: "slide-up", durationMs: 650 }),

  /* ---------------------------------------------------------------- stamped */
  p("stamped-approved", "Approved Stamp", "stamped",
    "Green rubber-stamp caps with wide tracking.",
    { fontFamily: HEAVY, fontWeight: 900, fontSize: 48, letterSpacing: 0.12, uppercase: true, color: "#0c0d10", strokeWidth: 3, strokeColor: "#22c55e", textAlign: "center", animation: "pop", durationMs: 650 }),
  p("stamped-classified", "Classified Stamp", "stamped",
    "Red classified-style stamp with hard edges.",
    { fontFamily: HEAVY, fontWeight: 900, fontSize: 46, letterSpacing: 0.14, uppercase: true, color: "#0c0d10", strokeWidth: 3, strokeColor: "#ef4444", textAlign: "center", animation: "pop", durationMs: 650 }),
  p("stamped-vintage-ink", "Vintage Ink", "stamped",
    "Sepia serif stamp with a dry-ink outline.",
    { fontFamily: SERIF, fontWeight: 700, fontSize: 44, letterSpacing: 0.1, uppercase: true, color: "#1c1917", strokeWidth: 2, strokeColor: "#a16207", textAlign: "center", animation: "fade", durationMs: 800 }),
  p("stamped-punk-raw", "Punk Raw", "stamped",
    "Magenta heavy stroke with raw, tight spacing.",
    { fontFamily: HEAVY, fontWeight: 900, fontSize: 54, letterSpacing: -0.01, uppercase: true, color: "#0c0d10", strokeWidth: 4, strokeColor: "#ec4899", textAlign: "center", animation: "bounce", durationMs: 900 }),
  p("stamped-official-plate", "Official Plate", "stamped",
    "Navy plate with tracked white caps — official seal feel.",
    { fontWeight: 800, fontSize: 34, letterSpacing: 0.12, uppercase: true, color: "#ffffff", background: { color: "#1e3a8a", radius: 6, paddingX: 22, paddingY: 12 }, textAlign: "center", animation: "slide-up", durationMs: 700 }),
  p("stamped-sale-burst", "Sale Burst", "stamped",
    "Orange promo stamp that bounces into view.",
    { fontFamily: HEAVY, fontWeight: 900, fontSize: 52, letterSpacing: 0.04, uppercase: true, color: "#101115", background: { color: "#fb923c", radius: 8, paddingX: 20, paddingY: 12 }, textAlign: "center", animation: "bounce", durationMs: 900 }),
  p("stamped-embossed-plate", "Embossed Plate", "stamped",
    "Dark plate with a light stroke — embossed serial-plate look.",
    { fontFamily: MONO, fontWeight: 700, fontSize: 30, letterSpacing: 0.08, uppercase: true, color: "#0c0d10", strokeWidth: 2, strokeColor: "#94a3b8", background: { color: "#334155", radius: 6, paddingX: 18, paddingY: 10 }, textAlign: "center", animation: "none", durationMs: 600 }),
] as const;

/** Fast lookup by id. */
export const PRESET_BY_ID: ReadonlyMap<string, TextPreset> = new Map(
  TEXT_PRESETS.map((pr) => [pr.id, pr]),
);

export function getPreset(id: string): TextPreset | undefined {
  return PRESET_BY_ID.get(id);
}

/** Case-insensitive search across id, name, description and category. */
export function searchPresets(
  query: string,
  category: PresetCategory | "all",
): TextPreset[] {
  const q = query.trim().toLowerCase();
  return TEXT_PRESETS.filter((pr) => {
    if (category !== "all" && pr.category !== category) return false;
    if (!q) return true;
    return (
      pr.id.includes(q) ||
      pr.name.toLowerCase().includes(q) ||
      pr.description.toLowerCase().includes(q) ||
      pr.category.includes(q)
    );
  });
}

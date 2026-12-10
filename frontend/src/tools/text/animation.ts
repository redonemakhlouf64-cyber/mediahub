/**
 * Animation state machine for the Text Studio.
 *
 * `computeFrame(preset, tMs, text)` is a pure function: given a preset and a
 * timestamp inside the animation window it returns the exact per-frame
 * values (opacity, transform, letter spacing, visible text, per-word
 * opacity). The preview loop, the timeline scrubber and the canvas PNG
 * exporter all consume this one implementation, so what you scrub is what
 * you export.
 */

import type { CSSProperties } from "react";
import type { AnimationType, GradientSpec, TextPreset } from "./types";

/** The subset of a preset an animation depends on. */
export interface AnimationSpec {
  animation: AnimationType;
  durationMs: number;
  /** Base letter spacing in em — the value `tracking-in` animates from. */
  letterSpacing: number;
}

export interface FrameValues {
  /** Clamped 0..1 progress through the animation. */
  progress: number;
  opacity: number;
  translateX: number;
  translateY: number;
  scale: number;
  /** Letter spacing for this frame, in em. */
  letterSpacingEm: number;
  /** Text visible this frame (typewriter reveals characters). */
  visibleText: string;
  /** Per-word opacities for word-highlight, empty otherwise. */
  wordOpacities: number[];
}

/* ------------------------------- easing ------------------------------- */

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function easeOutCubic(t: number): number {
  const u = 1 - t;
  return 1 - u * u * u;
}

export function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const u = t - 1;
  return 1 + c3 * u * u * u + c1 * u * u;
}

export function easeOutBounce(t: number): number {
  const n1 = 7.5625;
  const d1 = 2.75;
  if (t < 1 / d1) return n1 * t * t;
  if (t < 2 / d1) {
    const u = t - 1.5 / d1;
    return n1 * u * u + 0.75;
  }
  if (t < 2.5 / d1) {
    const u = t - 2.25 / d1;
    return n1 * u * u + 0.9375;
  }
  const u = t - 2.625 / d1;
  return n1 * u * u + 0.984375;
}

/* ---------------------------- word helpers ---------------------------- */

/** Split text into display words, preserving original casing. */
export function splitWords(text: string): string[] {
  return text.split(/\s+/).filter((w) => w.length > 0);
}

/* --------------------------- frame machine ---------------------------- */

/**
 * Compute the per-frame values for `preset` at `tMs` milliseconds into the
 * animation. `tMs` outside [0, duration] is clamped. Pure and deterministic:
 * the same inputs always produce the same output.
 *
 * `text` is only needed by text-revealing animations (typewriter,
 * word-highlight); it defaults to an empty string.
 */
export function computeFrame(
  preset: AnimationSpec,
  tMs: number,
  text = "",
): FrameValues {
  const duration = preset.durationMs > 0 ? preset.durationMs : 1;
  const progress = clamp01(tMs / duration);

  const base: FrameValues = {
    progress,
    opacity: 1,
    translateX: 0,
    translateY: 0,
    scale: 1,
    letterSpacingEm: preset.letterSpacing,
    visibleText: text,
    wordOpacities: [],
  };

  switch (preset.animation) {
    case "none":
      return base;

    case "fade": {
      base.opacity = easeOutCubic(progress);
      return base;
    }

    case "slide-up": {
      const e = easeOutCubic(progress);
      base.opacity = e;
      base.translateY = (1 - e) * 48;
      return base;
    }

    case "slide-down": {
      const e = easeOutCubic(progress);
      base.opacity = e;
      base.translateY = (1 - e) * -48;
      return base;
    }

    case "slide-left": {
      // Enters from the right edge, travelling left into place.
      const e = easeOutCubic(progress);
      base.opacity = e;
      base.translateX = (1 - e) * 64;
      return base;
    }

    case "slide-right": {
      // Enters from the left edge, travelling right into place.
      const e = easeOutCubic(progress);
      base.opacity = e;
      base.translateX = (1 - e) * -64;
      return base;
    }

    case "pop": {
      base.scale = easeOutBack(progress);
      base.opacity = easeOutCubic(clamp01(progress * 3));
      return base;
    }

    case "bounce": {
      base.scale = easeOutBounce(progress);
      base.opacity = easeOutCubic(clamp01(progress * 3));
      return base;
    }

    case "zoom": {
      base.scale = 0.6 + 0.4 * easeOutCubic(progress);
      base.opacity = easeOutCubic(clamp01(progress * 2));
      return base;
    }

    case "typewriter": {
      const chars = Math.floor(progress * text.length);
      base.visibleText = text.slice(0, chars);
      return base;
    }

    case "word-highlight": {
      const words = splitWords(text);
      const n = words.length;
      if (n > 0) {
        const window = 0.3;
        base.wordOpacities = words.map((_, i) => {
          const start = (i / n) * (1 - window);
          return easeOutCubic(clamp01((progress - start) / window));
        });
      }
      return base;
    }

    case "tracking-in": {
      const e = easeOutCubic(progress);
      base.opacity = e;
      base.letterSpacingEm = preset.letterSpacing + (1 - e) * 0.4;
      return base;
    }
  }
}

/** The settled frame — what a static (or finished) preset looks like. */
export function staticFrame(preset: AnimationSpec, text = ""): FrameValues {
  return computeFrame(preset, preset.durationMs, text);
}

/* --------------------------- style mapping ---------------------------- */

export function gradientCss(g: GradientSpec): string {
  const stops = g.stops
    .slice()
    .sort((a, b) => a.at - b.at)
    .map((s) => `${s.color} ${s.at}%`)
    .join(", ");
  return `linear-gradient(${g.angle}deg, ${stops})`;
}

/**
 * Apply a preset plus its current frame to a DOM element's style.
 * Single source of truth for the live preview.
 */
export function frameToStyle(preset: TextPreset, frame: FrameValues): CSSProperties {
  const style: CSSProperties = {
    fontFamily: preset.fontFamily,
    fontWeight: preset.fontWeight,
    fontStyle: preset.fontStyle,
    fontSize: preset.fontSize,
    lineHeight: preset.lineHeight,
    letterSpacing: `${frame.letterSpacingEm}em`,
    textAlign: preset.textAlign,
    textTransform: preset.uppercase ? "uppercase" : "none",
    color: preset.gradient ? "transparent" : preset.color,
    opacity: frame.opacity,
    transform: `translate(${frame.translateX}px, ${frame.translateY}px) scale(${frame.scale})`,
    display: "inline-block",
    maxWidth: "100%",
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere",
    WebkitTextFillColor: preset.gradient ? "transparent" : undefined,
  };

  if (preset.gradient) {
    style.backgroundImage = gradientCss(preset.gradient);
    style.WebkitBackgroundClip = "text";
    style.backgroundClip = "text";
  }
  if (preset.strokeWidth > 0) {
    style.WebkitTextStroke = `${preset.strokeWidth}px ${preset.strokeColor}`;
  }
  if (preset.shadow) {
    const s = preset.shadow;
    style.textShadow = `${s.offsetX}px ${s.offsetY}px ${s.blur}px ${s.color}`;
  }
  if (preset.background) {
    const bg = preset.background;
    style.backgroundColor = bg.color;
    style.borderRadius = bg.radius;
    style.padding = `${bg.paddingY}px ${bg.paddingX}px`;
  }
  return style;
}

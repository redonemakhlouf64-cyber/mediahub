import { describe, expect, it } from "vitest";
import {
  clamp01,
  computeFrame,
  easeOutBack,
  easeOutBounce,
  easeOutCubic,
  frameToStyle,
  gradientCss,
  splitWords,
  staticFrame,
} from "../animation";
import type { AnimationSpec, FrameValues } from "../animation";
import { ANIMATION_TYPES } from "../types";
import { TEXT_PRESETS } from "../presets";
import type { TextPreset } from "../types";

const TEXT = "hello wonderful world";
const WORDS = ["hello", "wonderful", "world"];

function spec(
  animation: AnimationSpec["animation"],
  durationMs = 1000,
  letterSpacing = 0.02,
): AnimationSpec {
  return { animation, durationMs, letterSpacing };
}

function presetWith(partial: Partial<TextPreset>): TextPreset {
  return {
    id: "t",
    name: "T",
    category: "titles",
    description: "test",
    fontFamily: "sans-serif",
    fontWeight: 700,
    fontStyle: "normal",
    fontSize: 48,
    letterSpacing: 0.02,
    lineHeight: 1.2,
    color: "#ffffff",
    gradient: null,
    strokeWidth: 0,
    strokeColor: "#000000",
    shadow: null,
    background: null,
    textAlign: "center",
    uppercase: false,
    animation: "fade",
    durationMs: 1000,
    ...partial,
  };
}

describe("easing primitives", () => {
  it("clamps to 0..1", () => {
    expect(clamp01(-5)).toBe(0);
    expect(clamp01(0.4)).toBe(0.4);
    expect(clamp01(9)).toBe(1);
  });

  it("easeOutCubic runs 0 → 1 monotonically", () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBeCloseTo(1, 10);
    let prev = -1;
    for (let t = 0; t <= 1.0001; t += 0.05) {
      const v = easeOutCubic(t);
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
  });

  it("easeOutBack overshoots above 1 and settles at 1", () => {
    expect(easeOutBack(0)).toBeCloseTo(0, 10);
    expect(easeOutBack(1)).toBeCloseTo(1, 10);
    let peak = 0;
    for (let t = 0; t <= 1.0001; t += 0.01) peak = Math.max(peak, easeOutBack(t));
    expect(peak).toBeGreaterThan(1.05);
  });

  it("easeOutBounce stays in range and lands on 1", () => {
    expect(easeOutBounce(0)).toBeCloseTo(0, 10);
    expect(easeOutBounce(1)).toBeCloseTo(1, 10);
    for (let t = 0; t <= 1.0001; t += 0.01) {
      const v = easeOutBounce(t);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1.1);
    }
  });
});

describe("animation state machine at keyframe times", () => {
  it("fade: 0 at t=0, ~1 at t=duration, monotonic in between", () => {
    const s = spec("fade");
    expect(computeFrame(s, 0).opacity).toBe(0);
    expect(computeFrame(s, 1000).opacity).toBeCloseTo(1, 10);
    let prev = -1;
    for (let t = 0; t <= 1000; t += 50) {
      const o = computeFrame(s, t).opacity;
      expect(o).toBeGreaterThanOrEqual(prev);
      prev = o;
    }
  });

  it("slide-up: starts 48px below, ends in place", () => {
    const s = spec("slide-up");
    const start = computeFrame(s, 0);
    expect(start.translateY).toBeCloseTo(48, 10);
    expect(start.opacity).toBe(0);
    const mid = computeFrame(s, 500);
    expect(mid.translateY).toBeGreaterThan(0);
    expect(mid.translateY).toBeLessThan(48);
    const end = computeFrame(s, 1000);
    expect(end.translateY).toBeCloseTo(0, 10);
    expect(end.opacity).toBeCloseTo(1, 10);
  });

  it("slide-down starts above, slide-left starts right, slide-right starts left", () => {
    expect(computeFrame(spec("slide-down"), 0).translateY).toBeCloseTo(-48, 10);
    expect(computeFrame(spec("slide-left"), 0).translateX).toBeCloseTo(64, 10);
    expect(computeFrame(spec("slide-right"), 0).translateX).toBeCloseTo(-64, 10);
    for (const a of ["slide-down", "slide-left", "slide-right"] as const) {
      const end = computeFrame(spec(a), 1000);
      expect(end.translateX).toBeCloseTo(0, 10);
      expect(end.translateY).toBeCloseTo(0, 10);
      expect(end.opacity).toBeCloseTo(1, 10);
    }
  });

  it("pop: scale 0 → overshoot → 1", () => {
    const s = spec("pop");
    expect(computeFrame(s, 0).scale).toBeCloseTo(0, 10);
    let peak = 0;
    for (let t = 0; t <= 1000; t += 10) peak = Math.max(peak, computeFrame(s, t).scale);
    expect(peak).toBeGreaterThan(1.05);
    expect(computeFrame(s, 1000).scale).toBeCloseTo(1, 10);
  });

  it("bounce: scale 0 → 1 with intermediate bounce within range", () => {
    const s = spec("bounce");
    expect(computeFrame(s, 0).scale).toBeCloseTo(0, 10);
    expect(computeFrame(s, 1000).scale).toBeCloseTo(1, 10);
    for (let t = 0; t <= 1000; t += 10) {
      const v = computeFrame(s, t).scale;
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1.1);
    }
  });

  it("zoom: scale 0.6 → 1", () => {
    const s = spec("zoom");
    expect(computeFrame(s, 0).scale).toBeCloseTo(0.6, 10);
    expect(computeFrame(s, 500).scale).toBeGreaterThan(0.6);
    expect(computeFrame(s, 1000).scale).toBeCloseTo(1, 10);
  });

  it("typewriter: empty → prefix → full, monotonically", () => {
    const s = spec("typewriter");
    expect(computeFrame(s, 0, TEXT).visibleText).toBe("");
    expect(computeFrame(s, 1000, TEXT).visibleText).toBe(TEXT);
    let prevLen = -1;
    for (let t = 0; t <= 1000; t += 50) {
      const v = computeFrame(s, t, TEXT).visibleText;
      expect(TEXT.startsWith(v)).toBe(true);
      expect(v.length).toBeGreaterThanOrEqual(prevLen);
      prevLen = v.length;
    }
    const half = computeFrame(s, 500, TEXT).visibleText;
    expect(half.length).toBeGreaterThan(0);
    expect(half.length).toBeLessThan(TEXT.length);
    expect(TEXT.startsWith(half)).toBe(true);
  });

  it("word-highlight: staggered per-word opacity ramp", () => {
    const s = spec("word-highlight");
    const start = computeFrame(s, 0, TEXT);
    expect(start.wordOpacities).toHaveLength(WORDS.length);
    expect(start.wordOpacities.every((o) => o === 0)).toBe(true);

    const end = computeFrame(s, 1000, TEXT);
    expect(end.wordOpacities.every((o) => Math.abs(o - 1) < 1e-9)).toBe(true);

    const mid = computeFrame(s, 400, TEXT);
    // earlier words are at least as visible as later ones
    expect(mid.wordOpacities[0]).toBeGreaterThanOrEqual(mid.wordOpacities[1]);
    expect(mid.wordOpacities[1]).toBeGreaterThanOrEqual(mid.wordOpacities[2]);
    // every word's opacity is non-decreasing over time
    let prev = mid.wordOpacities.map(() => 0);
    for (let t = 0; t <= 1000; t += 50) {
      const cur = computeFrame(s, t, TEXT).wordOpacities;
      cur.forEach((o, i) => {
        expect(o).toBeGreaterThanOrEqual(prev[i] - 1e-9);
      });
      prev = cur;
    }
    // full text is visible the whole time
    expect(computeFrame(s, 400, TEXT).visibleText).toBe(TEXT);
  });

  it("tracking-in: letter spacing tightens from base+0.4em to base", () => {
    const s = spec("tracking-in", 1000, 0.05);
    expect(computeFrame(s, 0).letterSpacingEm).toBeCloseTo(0.45, 10);
    expect(computeFrame(s, 0).opacity).toBe(0);
    const mid = computeFrame(s, 500);
    expect(mid.letterSpacingEm).toBeLessThan(0.45);
    expect(mid.letterSpacingEm).toBeGreaterThan(0.05);
    const end = computeFrame(s, 1000);
    expect(end.letterSpacingEm).toBeCloseTo(0.05, 10);
    expect(end.opacity).toBeCloseTo(1, 10);
    // monotonic tightening
    let prev = Number.POSITIVE_INFINITY;
    for (let t = 0; t <= 1000; t += 50) {
      const ls = computeFrame(s, t).letterSpacingEm;
      expect(ls).toBeLessThanOrEqual(prev + 1e-9);
      prev = ls;
    }
  });

  it("none is static at every time", () => {
    const s = spec("none");
    for (const t of [0, 250, 1000, 5000]) {
      const f = computeFrame(s, t, TEXT);
      expect(f.opacity).toBe(1);
      expect(f.translateX).toBe(0);
      expect(f.translateY).toBe(0);
      expect(f.scale).toBe(1);
      expect(f.letterSpacingEm).toBe(s.letterSpacing);
    }
  });

  it("clamps time outside the animation window", () => {
    const s = spec("fade");
    expect(computeFrame(s, -999).opacity).toBe(computeFrame(s, 0).opacity);
    expect(computeFrame(s, 99999).opacity).toBe(computeFrame(s, 1000).opacity);
    expect(computeFrame(s, -5000, TEXT).visibleText).toBe(TEXT);
    expect(computeFrame(spec("typewriter"), -5000, TEXT).visibleText).toBe("");
    expect(computeFrame(spec("typewriter"), 99999, TEXT).visibleText).toBe(TEXT);
  });

  it("is deterministic: same inputs give identical frames", () => {
    for (const animation of ANIMATION_TYPES) {
      const s = spec(animation);
      const a = computeFrame(s, 377, TEXT);
      const b = computeFrame(s, 377, TEXT);
      expect(a).toEqual(b);
    }
  });

  it("produces finite, bounded values for every animation at every sample", () => {
    for (const animation of ANIMATION_TYPES) {
      const s = spec(animation);
      for (let t = -100; t <= 1200; t += 100) {
        const f = computeFrame(s, t, TEXT);
        expect(Number.isFinite(f.opacity), `${animation} opacity`).toBe(true);
        expect(Number.isFinite(f.scale), `${animation} scale`).toBe(true);
        expect(Number.isFinite(f.translateX), `${animation} tx`).toBe(true);
        expect(Number.isFinite(f.translateY), `${animation} ty`).toBe(true);
        expect(Number.isFinite(f.letterSpacingEm), `${animation} ls`).toBe(true);
        expect(f.opacity).toBeGreaterThanOrEqual(0);
        expect(f.opacity).toBeLessThanOrEqual(1);
        expect(f.progress).toBeGreaterThanOrEqual(0);
        expect(f.progress).toBeLessThanOrEqual(1);
      }
    }
  });

  it("staticFrame equals the settled frame", () => {
    for (const animation of ANIMATION_TYPES) {
      const s = spec(animation, 800);
      expect(staticFrame(s, TEXT)).toEqual(computeFrame(s, 800, TEXT));
    }
  });

  it("guards against zero/negative durations", () => {
    const s: AnimationSpec = { animation: "fade", durationMs: 0, letterSpacing: 0 };
    expect(Number.isFinite(computeFrame(s, 0).opacity)).toBe(true);
    expect(computeFrame(s, 100).opacity).toBeCloseTo(1, 10);
  });
});

describe("style mapping", () => {
  it("splits words on any whitespace", () => {
    expect(splitWords(TEXT)).toEqual(WORDS);
    expect(splitWords("  a \n  b  ")).toEqual(["a", "b"]);
    expect(splitWords("   ")).toEqual([]);
  });

  it("orders gradient stops and formats linear-gradient()", () => {
    expect(
      gradientCss({
        angle: 90,
        stops: [
          { at: 100, color: "#ffffff" },
          { at: 0, color: "#000000" },
        ],
      }),
    ).toBe("linear-gradient(90deg, #000000 0%, #ffffff 100%)");
  });

  it("maps gradient presets to clipped transparent text", () => {
    const preset = presetWith({
      gradient: { angle: 120, stops: [{ at: 0, color: "#ff0000" }, { at: 100, color: "#0000ff" }] },
    });
    const style = frameToStyle(preset, staticFrame(preset, "x"));
    expect(style.color).toBe("transparent");
    expect(style.backgroundImage).toBe("linear-gradient(120deg, #ff0000 0%, #0000ff 100%)");
    expect(style.backgroundClip).toBe("text");
    expect(style.WebkitBackgroundClip).toBe("text");
    expect(style.WebkitTextFillColor).toBe("transparent");
  });

  it("maps stroke, shadow, background and frame transforms", () => {
    const preset = presetWith({
      strokeWidth: 3,
      strokeColor: "#000000",
      shadow: { color: "rgba(0,0,0,0.8)", offsetX: 2, offsetY: 4, blur: 8 },
      background: { color: "#123456", radius: 12, paddingX: 20, paddingY: 10 },
      uppercase: true,
      textAlign: "left",
    });
    const frame: FrameValues = {
      progress: 0.5,
      opacity: 0.5,
      translateX: 10,
      translateY: -6,
      scale: 1.2,
      letterSpacingEm: 0.3,
      visibleText: "abc",
      wordOpacities: [],
    };
    const style = frameToStyle(preset, frame);
    expect(style.WebkitTextStroke).toBe("3px #000000");
    expect(style.textShadow).toBe("2px 4px 8px rgba(0,0,0,0.8)");
    expect(style.backgroundColor).toBe("#123456");
    expect(style.borderRadius).toBe(12);
    expect(style.padding).toBe("10px 20px");
    expect(style.textTransform).toBe("uppercase");
    expect(style.textAlign).toBe("left");
    expect(style.letterSpacing).toBe("0.3em");
    expect(style.opacity).toBe(0.5);
    expect(style.transform).toBe("translate(10px, -6px) scale(1.2)");
  });

  it("keeps the frame's letter spacing on plain presets", () => {
    const preset = presetWith({ letterSpacing: 0.01 });
    const style = frameToStyle(preset, staticFrame(preset, "x"));
    expect(style.letterSpacing).toBe("0.01em");
    expect(style.color).toBe("#ffffff");
    expect(style.WebkitTextStroke).toBeUndefined();
  });
});

describe("preset ↔ frame integration", () => {
  it("every library preset renders finite frames at t=0, mid and end", () => {
    for (const preset of TEXT_PRESETS) {
      for (const t of [0, preset.durationMs / 2, preset.durationMs]) {
        const frame = computeFrame(preset, t, preset.name);
        expect(Number.isFinite(frame.opacity), `${preset.id}@${t}`).toBe(true);
        expect(frame.opacity).toBeGreaterThanOrEqual(0);
        expect(frame.opacity).toBeLessThanOrEqual(1);
        const style = frameToStyle(preset, frame);
        expect(style.fontFamily).toBe(preset.fontFamily);
        expect(style.fontSize).toBe(preset.fontSize);
      }
    }
  });
});

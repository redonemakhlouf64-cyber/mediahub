import { describe, expect, it } from "vitest";
import { PRESET_BY_ID, TEXT_PRESETS, searchPresets } from "../presets";
import {
  ANIMATION_TYPES,
  CATEGORY_LABELS,
  PRESET_CATEGORIES,
  REQUIRED_PRESET_FIELDS,
} from "../types";
import type { PresetCategory, TextPreset } from "../types";
import { DEFAULT_FONT_STACK, FONT_STACKS, fontStackValues, localFontFamily } from "../fonts";
import { toCss } from "../cssExport";

const HEX = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i;
const ANY_COLOR = /^(#[0-9a-f]{3,8}|rgba?\(|hsla?\()/i;
const VALID_ALIGN = new Set(["left", "center", "right"]);

function allPresets(): TextPreset[] {
  return [...TEXT_PRESETS];
}

describe("preset schema integrity", () => {
  it("ships at least 80 original presets", () => {
    expect(TEXT_PRESETS.length).toBeGreaterThanOrEqual(80);
  });

  it("has unique, kebab-case ids", () => {
    const ids = allPresets().map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it("has unique display names", () => {
    const names = allPresets().map((p) => p.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it("defines every required field on every preset", () => {
    for (const preset of allPresets()) {
      for (const field of REQUIRED_PRESET_FIELDS) {
        expect(preset, `${preset.id} missing ${field}`).toHaveProperty(field);
        expect(preset[field as keyof TextPreset], `${preset.id}.${field}`).not.toBeUndefined();
      }
    }
  });

  it("keeps text metrics and enums inside sane ranges", () => {
    const anims = new Set<string>(ANIMATION_TYPES);
    const cats = new Set<string>(PRESET_CATEGORIES);
    for (const p of allPresets()) {
      expect(p.name.length).toBeGreaterThan(0);
      expect(p.description.length).toBeGreaterThan(0);
      expect(p.fontFamily.length).toBeGreaterThan(0);
      expect(p.fontWeight).toBeGreaterThanOrEqual(100);
      expect(p.fontWeight).toBeLessThanOrEqual(900);
      expect(["normal", "italic"]).toContain(p.fontStyle);
      expect(p.fontSize).toBeGreaterThan(0);
      expect(p.lineHeight).toBeGreaterThan(0);
      expect(Number.isFinite(p.letterSpacing)).toBe(true);
      expect(cats.has(p.category)).toBe(true);
      expect(anims.has(p.animation)).toBe(true);
      expect(p.durationMs).toBeGreaterThanOrEqual(200);
      expect(p.durationMs).toBeLessThanOrEqual(5000);
      expect(VALID_ALIGN.has(p.textAlign)).toBe(true);
      expect(typeof p.uppercase).toBe("boolean");
      expect(p.color).toMatch(HEX);
      expect(p.strokeWidth).toBeGreaterThanOrEqual(0);
      if (p.strokeWidth > 0) expect(p.strokeColor).toMatch(HEX);
    }
  });

  it("validates optional decoration blocks", () => {
    for (const p of allPresets()) {
      if (p.gradient) {
        expect(p.gradient.angle).toBeGreaterThanOrEqual(0);
        expect(p.gradient.angle).toBeLessThanOrEqual(360);
        expect(p.gradient.stops.length).toBeGreaterThanOrEqual(2);
        expect(p.gradient.stops.length).toBeLessThanOrEqual(3);
        const ats = p.gradient.stops.map((s) => s.at);
        expect(Math.min(...ats)).toBeGreaterThanOrEqual(0);
        expect(Math.max(...ats)).toBeLessThanOrEqual(100);
        for (const s of p.gradient.stops) expect(s.color).toMatch(HEX);
      }
      if (p.shadow) {
        expect(p.shadow.blur).toBeGreaterThanOrEqual(0);
        expect(p.shadow.color).toMatch(ANY_COLOR);
      }
      if (p.background) {
        expect(p.background.radius).toBeGreaterThanOrEqual(0);
        expect(p.background.paddingX).toBeGreaterThanOrEqual(0);
        expect(p.background.paddingY).toBeGreaterThanOrEqual(0);
        expect(p.background.color).toMatch(ANY_COLOR);
      }
    }
  });

  it("covers all 11 categories with at least 6 presets each", () => {
    for (const cat of PRESET_CATEGORIES) {
      const count = TEXT_PRESETS.filter((p) => p.category === cat).length;
      expect(count, `category ${cat}`).toBeGreaterThanOrEqual(6);
      expect(CATEGORY_LABELS[cat]).toBeTruthy();
    }
  });

  it("uses every animation type at least once", () => {
    const used = new Set(TEXT_PRESETS.map((p) => p.animation));
    for (const anim of ANIMATION_TYPES) {
      expect(used.has(anim), `animation ${anim} unused`).toBe(true);
    }
  });

  it("resolves presets by id and exposes a working search", () => {
    expect(PRESET_BY_ID.size).toBe(TEXT_PRESETS.length);
    const first = TEXT_PRESETS[0];
    expect(PRESET_BY_ID.get(first.id)).toEqual(first);
    expect(PRESET_BY_ID.get("does-not-exist")).toBeUndefined();

    expect(searchPresets("", "all")).toHaveLength(TEXT_PRESETS.length);
    const neon: TextPreset[] = searchPresets("", "neon");
    expect(neon.length).toBeGreaterThanOrEqual(6);
    expect(neon.every((p) => p.category === "neon")).toBe(true);

    const query = searchPresets("gradient", "all");
    expect(query.length).toBeGreaterThan(0);
    expect(query.some((p) => p.id.includes("gradient") || p.name.includes("Gradient"))).toBe(true);

    expect(searchPresets("zzz-no-such-preset", "all")).toHaveLength(0);
  });
});

describe("font stacks", () => {
  it("offers only non-empty, unique system stacks", () => {
    const stacks = fontStackValues();
    expect(stacks.length).toBeGreaterThanOrEqual(10);
    expect(new Set(stacks).size).toBe(stacks.length);
    expect(new Set(FONT_STACKS.map((f) => f.id)).size).toBe(FONT_STACKS.length);
    for (const s of stacks) {
      expect(s.length).toBeGreaterThan(0);
      expect(s).toMatch(/[a-z]/i);
    }
    expect(FONT_STACKS[0].stack).toBe(DEFAULT_FONT_STACK);
  });

  it("builds safe local font family names", () => {
    expect(localFontFamily("My Font.ttf")).toBe("Kaleido Local My Font");
    expect(localFontFamily("bad/chars?.otf")).toBe("Kaleido Local bad-chars");
    expect(localFontFamily(".ttf")).toBe("Kaleido Local Local");
    expect(localFontFamily("Köln.woff2")).toMatch(/^Kaleido Local /);
  });
});

describe("CSS export", () => {
  it("emits a static rule with the preset's typography", () => {
    const plain = TEXT_PRESETS.find((p) => !p.gradient && !p.background)!;
    const css = toCss(plain);
    expect(css).toContain(".kaleido-text {");
    expect(css).toContain(`font-family: ${plain.fontFamily}`);
    expect(css).toContain(`font-size: ${plain.fontSize}px`);
    expect(css).toContain(`letter-spacing: ${plain.letterSpacing}em`);
    expect(css).toContain(`color: ${plain.color}`);
    expect(css).toContain("text-align:");
    if (plain.strokeWidth > 0) expect(css).toContain("-webkit-text-stroke:");
    if (plain.shadow) expect(css).toContain("text-shadow:");
  });

  it("splits gradient text onto a wrapper plate when a background exists", () => {
    const combo = TEXT_PRESETS.find((p) => p.gradient && p.background)!;
    expect(combo).toBeDefined();
    const css = toCss(combo, "my-text");
    expect(css).toContain("background-image: linear-gradient(");
    expect(css).toContain("-webkit-background-clip: text;");
    expect(css).toContain("-webkit-text-fill-color: transparent;");
    expect(css).toContain(".my-text-plate {");
    expect(css).toContain("border-radius:");
    expect(css).toContain(".my-text-plate .my-text {");
    // gradient text and the plate background must not share one rule
    const textRule = css.slice(css.indexOf(".my-text-plate .my-text"));
    expect(textRule).not.toContain("background-color:");
  });

  it("keeps uppercase, stroke and shadow in the export when present", () => {
    const stamped = TEXT_PRESETS.find((p) => p.uppercase && p.strokeWidth > 0)!;
    expect(stamped).toBeDefined();
    const css = toCss(stamped);
    expect(css).toContain("text-transform: uppercase;");
    expect(css).toContain("-webkit-text-stroke:");
    expect(css).toContain("paint-order: stroke fill;");
  });
});

describe("category coverage", () => {
  it("every category label is unique", () => {
    const labels = PRESET_CATEGORIES.map((c) => CATEGORY_LABELS[c]);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it("presets are grouped under categories that exist in the enum", () => {
    const cats = new Set<string>(PRESET_CATEGORIES);
    for (const p of allPresets()) expect(cats.has(p.category as PresetCategory)).toBe(true);
  });
});

import { describe, it, expect } from "vitest";
import {
  TEMPLATES,
  EXPORT_SIZES,
  FONT_STACKS,
  RECIPES,
  resolveScene,
  type ElementKind,
  type SceneOptions,
  type Template,
} from "../thumbnail/templates";

const baseOpts = (over: Partial<SceneOptions> = {}): SceneOptions => ({
  width: 1920,
  height: 1080,
  title: "Big News",
  subtitle: "Episode 42",
  fontFamily: "system-ui, sans-serif",
  fontScale: 1,
  titleColor: "#ffffff",
  subtitleColor: "#c9cbd4",
  strokeColor: "#000000",
  strokeWidth: 12,
  gradientFrom: "rgba(0,0,0,0)",
  gradientTo: "rgba(0,0,0,0.9)",
  shapeColor: "#ff0000",
  ...over,
});

describe("template data", () => {
  it("ships four distinct templates", () => {
    expect(TEMPLATES).toHaveLength(4);
    const ids = TEMPLATES.map((t) => t.id);
    expect(new Set(ids).size).toBe(4);
    for (const t of TEMPLATES) {
      expect(t.name.length).toBeGreaterThan(0);
      expect(t.description.length).toBeGreaterThan(0);
      expect(t.elements.length).toBeGreaterThan(0);
      expect(t.background).toMatch(/^#|rgba?\(/);
    }
    // the four required layouts
    for (const want of ["bold-left", "centered-bar", "bottom-gradient", "side-panel"]) {
      expect(ids).toContain(want);
    }
  });

  it("uses every element kind across the set", () => {
    const kinds = new Set(TEMPLATES.flatMap((t) => t.elements.map((e) => e.kind)));
    for (const k of ["image", "panel", "gradient", "rect", "ellipse", "line", "text"]) {
      expect(kinds.has(k as ElementKind)).toBe(true);
    }
  });

  it("keeps every element rect inside the canvas", () => {
    for (const t of TEMPLATES) {
      const seen = new Set<string>();
      for (const e of t.elements) {
        expect(seen.has(e.id)).toBe(false); // ids unique per template
        seen.add(e.id);
        const { x, y, w, h } = e.rect;
        expect(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(w) && Number.isFinite(h)).toBe(
          true,
        );
        expect(x).toBeGreaterThanOrEqual(0);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(x + w).toBeLessThanOrEqual(1 + 1e-9);
        expect(y + h).toBeLessThanOrEqual(1 + 1e-9);
        expect(w).toBeGreaterThan(0);
        expect(h).toBeGreaterThanOrEqual(0); // lines may be horizontal
        if (e.kind === "text") {
          expect(e.sizeRel).toBeGreaterThan(0);
          expect(["title", "subtitle"]).toContain(e.role);
        }
      }
    }
  });
});

describe("EXPORT_SIZES / FONT_STACKS", () => {
  it("offers exactly the four required export sizes", () => {
    const dims = EXPORT_SIZES.map((s) => `${s.width}x${s.height}`);
    expect(dims).toEqual(["1280x720", "1920x1080", "1080x1080", "1080x1920"]);
    expect(EXPORT_SIZES.every((s) => s.label.length > 0 && s.id.length > 0)).toBe(true);
  });

  it("provides unique system font stacks", () => {
    expect(FONT_STACKS.length).toBeGreaterThanOrEqual(4);
    expect(new Set(FONT_STACKS.map((f) => f.id)).size).toBe(FONT_STACKS.length);
    for (const f of FONT_STACKS) {
      expect(f.css.length).toBeGreaterThan(0);
      expect(f.css).toMatch(/serif|monospace|sans-serif/);
    }
  });
});

describe("resolveScene", () => {
  const boldLeft = TEMPLATES.find((t) => t.id === "bold-left")!;

  it("maps fractions to absolute pixels and sizes fonts", () => {
    const s = resolveScene(boldLeft, baseOpts());
    expect(s.width).toBe(1920);
    expect(s.height).toBe(1080);
    expect(s.background).toBe(boldLeft.background);
    expect(s.imageRect).toEqual({ x: 0, y: 0, width: 1920, height: 1080 });

    const title = s.texts.find((t) => t.text === "Big News")!;
    expect(title.x).toBeCloseTo(96, 6); // 0.05 × 1920
    expect(title.y).toBeCloseTo(345.6, 6); // 0.32 × 1080
    expect(title.width).toBeCloseTo(883.2, 6);
    expect(title.fontPx).toBe(119); // round(0.11 × 1080)
    expect(title.align).toBe("left");
    expect(title.color).toBe("#ffffff");
    expect(title.strokeColor).toBe("#000000");
    expect(title.strokeWidth).toBe(12); // 12 px at the 1080 reference

    const sub = s.texts.find((t) => t.text === "Episode 42")!;
    expect(sub.color).toBe("#c9cbd4");
    expect(sub.strokeWidth).toBe(0); // subtitles never get the title stroke
    expect(sub.fontPx).toBe(45); // round(0.042 × 1080)
  });

  it("scales fonts with fontScale and canvas height", () => {
    const scaled = resolveScene(boldLeft, baseOpts({ fontScale: 1.5 }));
    expect(scaled.texts.find((t) => t.text === "Big News")!.fontPx).toBe(178); // round(178.2)

    const hd = resolveScene(boldLeft, baseOpts({ height: 720, width: 1280 }));
    expect(hd.texts.find((t) => t.text === "Big News")!.fontPx).toBe(79); // round(79.2)
    expect(hd.texts.find((t) => t.text === "Big News")!.strokeWidth).toBe(8); // 12 × 720/1080
    const vertical = resolveScene(boldLeft, baseOpts({ height: 1920, width: 1080 }));
    expect(vertical.texts.find((t) => t.text === "Big News")!.strokeWidth).toBe(21); // round(12 × 1920/1080)
  });

  it("drops empty copy slots instead of drawing blank text", () => {
    const s = resolveScene(boldLeft, baseOpts({ title: "", subtitle: "" }));
    expect(s.texts).toHaveLength(0);
    const onlySub = resolveScene(boldLeft, baseOpts({ title: "   ", subtitle: "Hi" }));
    expect(onlySub.texts).toHaveLength(1);
    expect(onlySub.texts[0].text).toBe("Hi");
  });

  it("applies colour overrides to gradients and shapes", () => {
    const bottom = TEMPLATES.find((t) => t.id === "bottom-gradient")!;
    const s = resolveScene(bottom, baseOpts());
    expect(s.gradients).toHaveLength(1);
    expect(s.gradients[0].from).toBe("rgba(0,0,0,0)");
    expect(s.gradients[0].to).toBe("rgba(0,0,0,0.9)");
    expect(s.gradients[0].angle).toBe(90);
    expect(s.shapes.find((x) => x.kind === "ellipse")!.fill).toBe("#ff0000");

    const side = TEMPLATES.find((t) => t.id === "side-panel")!;
    const s2 = resolveScene(side, baseOpts());
    expect(s2.shapes.find((x) => x.kind === "rect")!.fill).toBe("#ff0000");

    const centered = TEMPLATES.find((t) => t.id === "centered-bar")!;
    const s3 = resolveScene(centered, baseOpts());
    const line = s3.shapes.find((x) => x.kind === "line")!;
    expect(line.stroke).toBe("#ff0000");
    expect(line.width).toBeCloseTo(0.12 * 1920, 6);
    expect(line.strokeWidth).toBe(12);
  });

  it("keeps panels from the template and honours background overrides", () => {
    const s = resolveScene(boldLeft, baseOpts());
    expect(s.panels).toHaveLength(1);
    expect(s.panels[0].fill).toBe("rgba(8, 9, 12, 0.74)");
    expect(s.panels[0].width).toBeCloseTo(0.56 * 1920, 6);

    const custom: Template = {
      id: "x",
      name: "x",
      description: "x",
      background: "#111111",
      elements: [
        { id: "bg", kind: "background", rect: { x: 0, y: 0, w: 1, h: 1 }, fill: "#222222" },
      ],
    };
    expect(resolveScene(custom, baseOpts()).background).toBe("#222222");
  });

  it("scales linearly between canvas sizes", () => {
    const small = resolveScene(boldLeft, baseOpts({ width: 1280, height: 720 }));
    const large = resolveScene(boldLeft, baseOpts({ width: 1920, height: 1080 }));
    const st = small.texts[0];
    const lt = large.texts[0];
    expect(lt.x / st.x).toBeCloseTo(1.5, 6);
    expect(lt.y / st.y).toBeCloseTo(1.5, 6);
    expect(lt.width / st.width).toBeCloseTo(1.5, 6);
    expect(small.imageRect!.width).toBe(1280);
  });

  it("rejects non-positive canvas sizes", () => {
    expect(() => resolveScene(boldLeft, baseOpts({ width: 0 }))).toThrow(/positive/);
    expect(() => resolveScene(boldLeft, baseOpts({ height: -5 }))).toThrow(/positive/);
  });
});

describe("Design Studio recipes (gallery presets)", () => {
  it("every recipe references a real size, template and valid colours", () => {
    const sizeIds = new Set(EXPORT_SIZES.map((s) => s.id));
    const templateIds = new Set(TEMPLATES.map((t) => t.id));
    expect(RECIPES.length).toBeGreaterThanOrEqual(8);
    for (const r of RECIPES) {
      expect(sizeIds.has(r.sizeId), `${r.id} → size ${r.sizeId}`).toBe(true);
      expect(templateIds.has(r.templateId), `${r.id} → template ${r.templateId}`).toBe(true);
      expect(r.name.trim()).not.toBe("");
      expect(r.title.trim()).not.toBe("");
      expect(r.subtitle.trim()).not.toBe("");
      expect(r.shapeColor).toMatch(/^#[0-9a-f]{6}$/i);
      expect(r.gradTo).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it("ids are unique and every export size is covered", () => {
    expect(new Set(RECIPES.map((r) => r.id)).size).toBe(RECIPES.length);
    const covered = new Set(RECIPES.map((r) => r.sizeId));
    for (const s of EXPORT_SIZES) {
      expect(covered.has(s.id), `size ${s.id} covered`).toBe(true);
    }
  });

  it("recipes resolve into drawable scenes at their exact target size", () => {
    for (const r of RECIPES) {
      const template = TEMPLATES.find((t) => t.id === r.templateId)!;
      const size = EXPORT_SIZES.find((s) => s.id === r.sizeId)!;
      const scene = resolveScene(template, {
        ...baseOpts(),
        width: size.width,
        height: size.height,
        title: r.title,
        subtitle: r.subtitle,
        gradientTo: r.gradTo,
        shapeColor: r.shapeColor,
      });
      expect(scene.width, r.id).toBe(size.width);
      expect(scene.height, r.id).toBe(size.height);
      expect(scene.texts.length, `${r.id} draws text`).toBeGreaterThan(0);
    }
  });
});

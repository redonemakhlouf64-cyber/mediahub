/**
 * Thumbnail templates as pure data + the math that resolves a template into
 * an absolute drawing scene for a given canvas size.
 *
 * No canvas here — the renderer lives in `render.ts`; everything below is
 * unit-tested in `__tests__/templates.test.ts`.
 */

export type ElementKind =
  | "image"
  | "panel"
  | "background"
  | "gradient"
  | "rect"
  | "ellipse"
  | "line"
  | "text";

export type TextAlign = "left" | "center" | "right";
export type TextVAlign = "top" | "middle" | "bottom";

/** Rectangle in fractions of the canvas (0..1). */
export interface RelRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TemplateElement {
  id: string;
  kind: ElementKind;
  rect: RelRect;
  /** text only: which copy slot to render. */
  role?: "title" | "subtitle";
  align?: TextAlign;
  valign?: TextVAlign;
  /** text only: font size as a fraction of canvas height (before fontScale). */
  sizeRel?: number;
  /** text only: font weight. */
  weight?: string;
  /** panel / background / rect / ellipse fill (CSS colour). */
  fill?: string;
  /** line/rect stroke colour (overridden by SceneOptions.shapeColor for shapes). */
  stroke?: string;
  /** gradient defaults (angle in degrees; 90 = top → bottom). */
  gradient?: { from: string; to: string; angle: number };
  /** line only: rect.x/y is the start, rect.w/h the end offset (fractions). */
}

export interface Template {
  id: string;
  name: string;
  description: string;
  /** Canvas fallback colour drawn under everything. */
  background: string;
  elements: TemplateElement[];
}

export interface ExportSize {
  id: string;
  label: string;
  width: number;
  height: number;
}

export const EXPORT_SIZES: readonly ExportSize[] = [
  { id: "1280x720", label: "1280 × 720 · YouTube", width: 1280, height: 720 },
  { id: "1920x1080", label: "1920 × 1080 · Full HD", width: 1920, height: 1080 },
  { id: "1080x1080", label: "1080 × 1080 · Square", width: 1080, height: 1080 },
  { id: "1080x1920", label: "1080 × 1920 · Vertical", width: 1080, height: 1920 },
] as const;

export interface FontStack {
  id: string;
  label: string;
  css: string;
}

/** System font stacks — no webfonts, everything resolves on-device. */
export const FONT_STACKS: readonly FontStack[] = [
  {
    id: "system",
    label: "System UI",
    css: "system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  },
  { id: "sans", label: "Sans", css: "Helvetica, Arial, sans-serif" },
  { id: "serif", label: "Serif", css: "Georgia, 'Times New Roman', Times, serif" },
  {
    id: "mono",
    label: "Monospace",
    css: "'SF Mono', SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace",
  },
  {
    id: "display",
    label: "Display",
    css: "'Arial Black', 'Arial Bold', Gadget, sans-serif",
  },
] as const;

/* --------------------------------------------------------------- templates */

export const TEMPLATES: readonly Template[] = [
  {
    id: "bold-left",
    name: "Bold left text",
    description: "Full-bleed image with a dark panel and heavy headline on the left.",
    background: "#0c0d10",
    elements: [
      { id: "bg-img", kind: "image", rect: { x: 0, y: 0, w: 1, h: 1 } },
      {
        id: "scrim",
        kind: "panel",
        rect: { x: 0, y: 0, w: 0.56, h: 1 },
        fill: "rgba(8, 9, 12, 0.74)",
      },
      {
        id: "title",
        kind: "text",
        role: "title",
        rect: { x: 0.05, y: 0.32, w: 0.46, h: 0.24 },
        align: "left",
        valign: "middle",
        sizeRel: 0.11,
        weight: "800",
      },
      {
        id: "subtitle",
        kind: "text",
        role: "subtitle",
        rect: { x: 0.05, y: 0.58, w: 0.46, h: 0.1 },
        align: "left",
        valign: "top",
        sizeRel: 0.042,
        weight: "500",
      },
    ],
  },
  {
    id: "centered-bar",
    name: "Centered title bar",
    description: "Image with a translucent center bar carrying the headline.",
    background: "#000000",
    elements: [
      { id: "bg-img", kind: "image", rect: { x: 0, y: 0, w: 1, h: 1 } },
      {
        id: "bar",
        kind: "panel",
        rect: { x: 0, y: 0.38, w: 1, h: 0.24 },
        fill: "rgba(12, 13, 16, 0.86)",
      },
      {
        id: "title",
        kind: "text",
        role: "title",
        rect: { x: 0.08, y: 0.4, w: 0.84, h: 0.13 },
        align: "center",
        valign: "middle",
        sizeRel: 0.09,
        weight: "800",
      },
      {
        id: "subtitle",
        kind: "text",
        role: "subtitle",
        rect: { x: 0.08, y: 0.54, w: 0.84, h: 0.06 },
        align: "center",
        valign: "top",
        sizeRel: 0.035,
        weight: "500",
      },
      {
        id: "rule",
        kind: "line",
        rect: { x: 0.44, y: 0.64, w: 0.12, h: 0 },
        stroke: "#7c5cff",
      },
    ],
  },
  {
    id: "bottom-gradient",
    name: "Bottom gradient headline",
    description: "Image with a bottom fade and a large headline sitting on it.",
    background: "#101116",
    elements: [
      { id: "bg-img", kind: "image", rect: { x: 0, y: 0, w: 1, h: 1 } },
      {
        id: "fade",
        kind: "gradient",
        rect: { x: 0, y: 0.4, w: 1, h: 0.6 },
        gradient: { from: "rgba(0,0,0,0)", to: "rgba(0,0,0,0.88)", angle: 90 },
      },
      {
        id: "title",
        kind: "text",
        role: "title",
        rect: { x: 0.06, y: 0.68, w: 0.88, h: 0.18 },
        align: "left",
        valign: "bottom",
        sizeRel: 0.1,
        weight: "800",
      },
      {
        id: "subtitle",
        kind: "text",
        role: "subtitle",
        rect: { x: 0.06, y: 0.87, w: 0.88, h: 0.07 },
        align: "left",
        valign: "top",
        sizeRel: 0.04,
        weight: "500",
      },
      {
        id: "dot",
        kind: "ellipse",
        rect: { x: 0.06, y: 0.06, w: 0.05, h: 0.09 },
        fill: "#ff7a59",
      },
    ],
  },
  {
    id: "side-panel",
    name: "Side panel",
    description: "Solid side column with accent stripe, image fills the rest.",
    background: "#14151a",
    elements: [
      { id: "bg-img", kind: "image", rect: { x: 0.34, y: 0, w: 0.66, h: 1 } },
      {
        id: "column",
        kind: "panel",
        rect: { x: 0, y: 0, w: 0.34, h: 1 },
        fill: "#14151a",
      },
      {
        id: "stripe",
        kind: "rect",
        rect: { x: 0.334, y: 0, w: 0.006, h: 1 },
        fill: "#7c5cff",
      },
      {
        id: "title",
        kind: "text",
        role: "title",
        rect: { x: 0.04, y: 0.28, w: 0.26, h: 0.3 },
        align: "left",
        valign: "middle",
        sizeRel: 0.085,
        weight: "800",
      },
      {
        id: "subtitle",
        kind: "text",
        role: "subtitle",
        rect: { x: 0.04, y: 0.6, w: 0.26, h: 0.16 },
        align: "left",
        valign: "top",
        sizeRel: 0.038,
        weight: "500",
      },
    ],
  },
] as const;

/* ------------------------------------------------------- scene resolution */

export interface SceneOptions {
  width: number;
  height: number;
  title: string;
  subtitle: string;
  fontFamily: string;
  /** Multiplier on the template's font sizes (0.5..2). */
  fontScale: number;
  titleColor: string;
  subtitleColor: string;
  strokeColor: string;
  /** Title stroke width in px at a 1080-px-high reference; scaled by height. */
  strokeWidth: number;
  gradientFrom: string;
  gradientTo: string;
  shapeColor: string;
}

export interface SceneBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SceneText extends SceneBox {
  text: string;
  fontPx: number;
  family: string;
  weight: string;
  color: string;
  strokeColor: string;
  strokeWidth: number;
  align: TextAlign;
  valign: TextVAlign;
}

export interface SceneShape extends SceneBox {
  kind: "rect" | "ellipse" | "line";
  fill: string;
  stroke: string;
  strokeWidth: number;
}

export interface SceneGradient extends SceneBox {
  from: string;
  to: string;
  angle: number;
}

export interface Scene {
  width: number;
  height: number;
  background: string;
  /** Where the base image is drawn (null when the template has no image slot). */
  imageRect: SceneBox | null;
  panels: (SceneBox & { fill: string })[];
  gradients: SceneGradient[];
  shapes: SceneShape[];
  texts: SceneText[];
}

/** Resolve a template into absolute pixel geometry for one canvas size. */
export function resolveScene(template: Template, o: SceneOptions): Scene {
  if (!(o.width > 0) || !(o.height > 0)) {
    throw new Error("Canvas dimensions must be positive.");
  }
  const W = o.width;
  const H = o.height;
  const box = (r: RelRect): SceneBox => ({
    x: r.x * W,
    y: r.y * H,
    width: r.w * W,
    height: r.h * H,
  });
  const strokePx = Math.max(0, Math.round((o.strokeWidth * H) / 1080));

  const scene: Scene = {
    width: W,
    height: H,
    background: template.background,
    imageRect: null,
    panels: [],
    gradients: [],
    shapes: [],
    texts: [],
  };

  for (const el of template.elements) {
    switch (el.kind) {
      case "image":
        scene.imageRect = box(el.rect);
        break;
      case "background":
        scene.background = el.fill ?? template.background;
        break;
      case "panel":
        scene.panels.push({ ...box(el.rect), fill: el.fill ?? "#000000" });
        break;
      case "gradient":
        scene.gradients.push({
          ...box(el.rect),
          from: o.gradientFrom,
          to: o.gradientTo,
          angle: el.gradient?.angle ?? 90,
        });
        break;
      case "rect":
      case "ellipse":
        scene.shapes.push({
          kind: el.kind,
          ...box(el.rect),
          fill: o.shapeColor,
          stroke: "transparent",
          strokeWidth: 0,
        });
        break;
      case "line":
        scene.shapes.push({
          kind: "line",
          x: el.rect.x * W,
          y: el.rect.y * H,
          width: el.rect.w * W,
          height: el.rect.h * H,
          fill: "transparent",
          stroke: o.shapeColor,
          strokeWidth: Math.max(1, strokePx),
        });
        break;
      case "text": {
        const text = el.role === "subtitle" ? o.subtitle : o.title;
        if (!text.trim()) break; // empty copy slot → nothing to draw
        const isTitle = el.role !== "subtitle";
        scene.texts.push({
          ...box(el.rect),
          text,
          fontPx: Math.max(8, Math.round((el.sizeRel ?? 0.06) * H * o.fontScale)),
          family: o.fontFamily,
          weight: el.weight ?? (isTitle ? "800" : "500"),
          color: isTitle ? o.titleColor : o.subtitleColor,
          strokeColor: isTitle ? o.strokeColor : "transparent",
          strokeWidth: isTitle ? strokePx : 0,
          align: el.align ?? "left",
          valign: el.valign ?? "middle",
        });
        break;
      }
    }
  }
  return scene;
}

/* ---------------------------------------------------- Design Studio recipes */

/**
 * One-click design recipe: a size + layout + copy + palette combination the
 * Design Studio gallery offers. Validated against EXPORT_SIZES/TEMPLATES by
 * tests, so a gallery card can never point at a missing preset.
 */
export interface ThumbnailRecipe {
  id: string;
  name: string;
  hint: string;
  sizeId: string;
  templateId: string;
  title: string;
  subtitle: string;
  shapeColor: string;
  gradTo: string;
}

/** Gallery presets — every field maps onto real Thumbnail Maker state. */
export const RECIPES: readonly ThumbnailRecipe[] = [
  {
    id: "yt-thumb",
    name: "YouTube thumbnail",
    hint: "Loud headline over a full-bleed image",
    sizeId: "1280x720",
    templateId: "bold-left",
    title: "My Thumbnail",
    subtitle: "Kaleido Studio",
    shapeColor: "#ff3b5c",
    gradTo: "#000000",
  },
  {
    id: "yt-title",
    name: "Episode title card",
    hint: "Centered bar for series branding",
    sizeId: "1280x720",
    templateId: "centered-bar",
    title: "Big Headline",
    subtitle: "Episode 01",
    shapeColor: "#7c5cff",
    gradTo: "#101828",
  },
  {
    id: "fhd-opener",
    name: "Full HD opener",
    hint: "Bottom fade headline for video intros",
    sizeId: "1920x1080",
    templateId: "bottom-gradient",
    title: "Welcome",
    subtitle: "Kaleido Studio",
    shapeColor: "#00d4aa",
    gradTo: "#000000",
  },
  {
    id: "fhd-side",
    name: "Presentation cover",
    hint: "Side panel for decks and walkthroughs",
    sizeId: "1920x1080",
    templateId: "side-panel",
    title: "Product Tour",
    subtitle: "New features",
    shapeColor: "#ffb020",
    gradTo: "#101828",
  },
  {
    id: "ig-post",
    name: "Instagram post",
    hint: "Square feed post with centered title",
    sizeId: "1080x1080",
    templateId: "centered-bar",
    title: "Square Post",
    subtitle: "@kaleido",
    shapeColor: "#ff6b35",
    gradTo: "#000000",
  },
  {
    id: "ig-quote",
    name: "Quote card",
    hint: "Square card with a bottom headline",
    sizeId: "1080x1080",
    templateId: "bottom-gradient",
    title: "Daily Quote",
    subtitle: "Stay curious",
    shapeColor: "#7c5cff",
    gradTo: "#1a1030",
  },
  {
    id: "story-cover",
    name: "Story cover",
    hint: "Vertical cover for Stories and Reels",
    sizeId: "1080x1920",
    templateId: "bold-left",
    title: "Story Cover",
    subtitle: "New episode",
    shapeColor: "#ff3b5c",
    gradTo: "#000000",
  },
  {
    id: "story-sale",
    name: "Story announcement",
    hint: "Vertical promo with a side panel",
    sizeId: "1080x1920",
    templateId: "side-panel",
    title: "Sale Alert",
    subtitle: "This weekend",
    shapeColor: "#00d4aa",
    gradTo: "#101828",
  },
] as const;

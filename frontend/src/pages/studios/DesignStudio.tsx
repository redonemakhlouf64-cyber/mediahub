import { useEffect, useRef, useState, type ComponentType } from "react";
import { LayoutTemplate } from "lucide-react";
import { StudioShell } from "./StudioShell";
import { TOOL_UI_TEXT } from "../../tools/text";
import { TOOL_UI_IMAGE } from "../../tools/image";
import {
  EXPORT_SIZES,
  RECIPES,
  TEMPLATES,
  resolveScene,
  type ThumbnailRecipe,
} from "../../tools/image/thumbnail/templates";
import { renderScene } from "../../tools/image/thumbnail/render";

/**
 * Live mini-preview of one recipe: the real renderer (`renderScene`) drawn
 * at preview scale — the same code path the Thumbnail Maker export uses, so
 * the card shows what you actually get. In environments without a 2D canvas
 * (jsdom) the draw is skipped and the card still shows its label honestly.
 */
function RecipePreview({ recipe }: { recipe: ThumbnailRecipe }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const template = TEMPLATES.find((t) => t.id === recipe.templateId);
    const size = EXPORT_SIZES.find((s) => s.id === recipe.sizeId);
    if (!template || !size) return;
    try {
      const scene = resolveScene(template, {
        width: size.width,
        height: size.height,
        title: recipe.title,
        subtitle: recipe.subtitle,
        fontFamily: "Helvetica, Arial, sans-serif",
        fontScale: 1,
        titleColor: "#ffffff",
        subtitleColor: "#c9cbd4",
        strokeColor: "#000000",
        strokeWidth: 8,
        gradientFrom: "#000000",
        gradientTo: recipe.gradTo,
        shapeColor: recipe.shapeColor,
      });
      renderScene(canvas, scene, null);
    } catch {
      /* no 2D canvas here — the label below still describes the recipe */
    }
  }, [recipe]);

  return <canvas ref={ref} className="design-recipe-preview" aria-hidden="true" />;
}

/**
 * Design Studio — aggregates the *implemented* design tools (typography
 * animation, thumbnails, stickers, palettes) behind a one-click template
 * gallery whose cards render with the real thumbnail renderer and configure
 * the Thumbnail Maker below. The layered canvas designer itself is not
 * shipped yet; the capability report says so honestly.
 */
export function DesignStudio() {
  const TextStudio = TOOL_UI_TEXT["text-studio"];
  const ThumbnailMaker = TOOL_UI_IMAGE["thumbnail-maker"] as ComponentType<{
    intent?: ThumbnailRecipe | null;
  }>;
  const StickerMaker = TOOL_UI_IMAGE["sticker-maker"];
  const ColorPalette = TOOL_UI_IMAGE["color-palette"];

  const [intent, setIntent] = useState<ThumbnailRecipe | null>(null);

  return (
    <StudioShell
      toolId="design-studio"
      roadmap={[
        "Layered canvas designer: shapes, gradients, drag-drop layout",
        "SVG export and print-ready PDF export",
        "Backend: AI-generated assets and background removal",
        "Brand kits: saved palettes, fonts and logo slots",
      ]}
    >
      <section className="card" style={{ padding: 14, marginBottom: 16 }}>
        <div className="row" style={{ gap: 8, marginBottom: 10 }}>
          <LayoutTemplate size={16} />
          <strong>Template gallery</strong>
          <span className="small muted">
            {RECIPES.length} recipes · click one to configure the Thumbnail Maker below
          </span>
        </div>
        <div className="design-gallery">
          {RECIPES.map((r) => {
            const size = EXPORT_SIZES.find((s) => s.id === r.sizeId);
            const template = TEMPLATES.find((t) => t.id === r.templateId);
            const active = intent?.id === r.id;
            return (
              <button
                key={r.id}
                type="button"
                className={`design-recipe${active ? " active" : ""}`}
                aria-pressed={active}
                onClick={() => setIntent(r)}
                title={`${size?.label ?? r.sizeId} — ${template?.name ?? r.templateId}`}
              >
                <RecipePreview recipe={r} />
                <span className="design-recipe-name">{r.name}</span>
                <span className="small muted">
                  {size?.label ?? r.sizeId} · {template?.name ?? r.templateId}
                </span>
                <span className="small muted design-recipe-hint">{r.hint}</span>
              </button>
            );
          })}
        </div>
        {intent && (
          <p className="small muted" style={{ marginBottom: 0 }} role="status">
            “{intent.name}” applied — the Thumbnail Maker is preconfigured with its size, layout,
            copy and palette. Adjust anything before exporting.
          </p>
        )}
      </section>

      <div className="grid" style={{ gap: 16, marginBottom: 8 }}>
        <section className="card" style={{ padding: 14 }}>
          <h3 style={{ marginTop: 0 }}>Typography studio</h3>
          {TextStudio && <TextStudio />}
        </section>
        <section className="card" style={{ padding: 14 }}>
          <h3 style={{ marginTop: 0 }}>Thumbnail maker</h3>
          {ThumbnailMaker && <ThumbnailMaker intent={intent} />}
        </section>
        <section className="card" style={{ padding: 14 }}>
          <h3 style={{ marginTop: 0 }}>Sticker maker</h3>
          {StickerMaker && <StickerMaker />}
        </section>
        <section className="card" style={{ padding: 14 }}>
          <h3 style={{ marginTop: 0 }}>Color palette</h3>
          {ColorPalette && <ColorPalette />}
        </section>
      </div>
    </StudioShell>
  );
}

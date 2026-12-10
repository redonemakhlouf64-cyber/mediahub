import { StudioShell } from "./StudioShell";
import { TOOL_UI_TEXT } from "../../tools/text";
import { TOOL_UI_IMAGE } from "../../tools/image";

/**
 * Design Studio — aggregates the *implemented* design tools (typography
 * animation, thumbnails, stickers, palettes). The layered canvas designer
 * itself is not shipped yet; the capability report says so honestly.
 */
export function DesignStudio() {
  const TextStudio = TOOL_UI_TEXT["text-studio"];
  const ThumbnailMaker = TOOL_UI_IMAGE["thumbnail-maker"];
  const StickerMaker = TOOL_UI_IMAGE["sticker-maker"];
  const ColorPalette = TOOL_UI_IMAGE["color-palette"];

  return (
    <StudioShell
      toolId="design-studio"
      roadmap={[
        "Layered canvas designer: shapes, gradients, drag-drop layout",
        "SVG export and print-ready PDF export",
        "Backend: AI-generated assets and background removal",
        "Brand kits and reusable design templates",
      ]}
    >
      <div className="grid" style={{ gap: 16, marginBottom: 8 }}>
        <section className="card" style={{ padding: 14 }}>
          <h3 style={{ marginTop: 0 }}>Typography studio</h3>
          {TextStudio && <TextStudio />}
        </section>
        <section className="card" style={{ padding: 14 }}>
          <h3 style={{ marginTop: 0 }}>Thumbnail maker</h3>
          {ThumbnailMaker && <ThumbnailMaker />}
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

import { StudioShell } from "./StudioShell";

export function DesignStudio() {
  return (
    <StudioShell
      toolId="design-studio"
      roadmap={[
        "Canvas editor: layers, text, shapes, gradients, images",
        "Snap guides, alignment tools and grid layouts",
        "Original template library (poster, thumbnail, banner, story)",
        "Export PNG / JPG; SVG and PDF export afterwards",
        "AI asset generation once the model backend is connected",
      ]}
    />
  );
}

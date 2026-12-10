import { StudioShell } from "./StudioShell";

export function VideoEditor() {
  return (
    <StudioShell
      toolId="video-editor"
      roadmap={[
        "Phase 3: multi-track timeline with drag, snap, ripple and zoom",
        "Phase 3: preview monitor with frame-accurate seeking and scrubbing",
        "Phase 3: trim / split / merge / duplicate with undo-redo history",
        "Phase 3: text & typography tracks with animation presets",
        "Phase 3: transitions, keyframes and opacity/scale/position animation",
        "Phase 4: color correction, grading and filter chain",
        "Phase 5: stabilization, chroma key and AI scene segmentation",
      ]}
    />
  );
}

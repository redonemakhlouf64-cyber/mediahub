import { VideoEditorApp } from "../../editor/VideoEditorApp";

/**
 * Multi-track video editor workspace. Everything here is the real
 * implementation (timeline model + DOM preview + WebM export) — see
 * `src/editor/` for the pure model, tested in `src/editor/__tests__/`.
 */
export function VideoEditor() {
  return <VideoEditorApp />;
}

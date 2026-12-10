import { StudioShell } from "./StudioShell";
import { SubtitleStudio as Workspace } from "../../studios/subtitle/Studio";

/**
 * Subtitle workspace page. The editing UI is the real implementation in
 * `src/studios/subtitle/` (pure core + tested parsers); transcription,
 * translation and burn-in honestly require the optional backend.
 */
export function SubtitleStudio() {
  return (
    <div>
      <StudioShell
        toolId="subtitle-studio"
        roadmap={[
          "Backend: Whisper transcription, neural subtitle translation, RTL shaping",
          "Burn-in export through the FFmpeg backend",
          "Word-level timing and karaoke highlighting (backend alignment)",
        ]}
      >
        <Workspace />
      </StudioShell>
    </div>
  );
}

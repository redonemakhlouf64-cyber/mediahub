import { StudioShell } from "./StudioShell";

export function SubtitleStudio() {
  return (
    <StudioShell
      toolId="subtitle-studio"
      roadmap={[
        "SRT / VTT import, edit and export with timing controls",
        "Live subtitle preview over video",
        "Styling: fonts, colors, position, word-level highlighting",
        "Burn-in export through the FFmpeg backend",
        "Backend: Whisper transcription, neural translation, RTL support",
      ]}
    />
  );
}

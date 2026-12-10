import { StudioShell } from "./StudioShell";

export function AudioStudio() {
  return (
    <StudioShell
      toolId="audio-studio"
      roadmap={[
        "Decode, waveform render, trim, fade in/out, normalize and WAV export",
        "Silence detection and removal",
        "Multi-track mixing with gain and pan",
        "Backend: transcription, vocal separation, noise reduction",
        "Backend: TTS narration and music generation",
      ]}
    >
      <div className="notice notice-info" style={{ marginBottom: 16 }}>
        <div>
          Waveform editing, normalization and WAV/PCM export are implemented via the Web
          Audio API. AI features clearly marked <em>Requires backend</em> will stay
          unavailable until you connect one in Settings.
        </div>
      </div>
    </StudioShell>
  );
}

import { StudioShell } from "./StudioShell";
import { TOOL_UI_AV } from "../../tools/av";

/**
 * Audio Studio — aggregates the *implemented* audio workspaces: waveform
 * inspection, WAV conversion (channel remix + resampling) and loudness
 * compression. Trim/fade editing and MP3/AAC output honestly require the
 * optional backend (see the capability report above).
 */
export function AudioStudio() {
  const WaveformViewer = TOOL_UI_AV["waveform-viewer"];
  const AudioConverter = TOOL_UI_AV["audio-converter"];
  const AudioCompressor = TOOL_UI_AV["audio-compressor"];

  return (
    <StudioShell
      toolId="audio-studio"
      roadmap={[
        "Sample-accurate trim / fade / normalize editor over the waveform",
        "MP3, AAC and OGG encoding (backend encoders)",
        "Backend: Whisper transcription, TTS and vocal separation",
        "Multi-track mixing with real-time monitoring",
      ]}
    >
      <div className="grid" style={{ gap: 16, marginBottom: 8 }}>
        <section className="card" style={{ padding: 14 }}>
          <h3 style={{ marginTop: 0 }}>Waveform viewer</h3>
          {WaveformViewer && <WaveformViewer />}
        </section>
        <section className="card" style={{ padding: 14 }}>
          <h3 style={{ marginTop: 0 }}>Audio converter (WAV, channels, resampling)</h3>
          {AudioConverter && <AudioConverter />}
        </section>
        <section className="card" style={{ padding: 14 }}>
          <h3 style={{ marginTop: 0 }}>Loudness compressor</h3>
          {AudioCompressor && <AudioCompressor />}
        </section>
      </div>
    </StudioShell>
  );
}

import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import { Download } from "lucide-react";
import { decodeAudioFile, channelsOf } from "../pipeline/audio";
import { computeStats, computeEnvelopeRange, type AudioStats } from "../dsp";
import { formatBytes, formatTimestamp } from "../format";
import {
  Dropzone,
  ErrorNote,
  Field,
  Limitation,
  Stat,
} from "./ui";
import { triggerDownload } from "./download";
import { useObjectUrl } from "./hooks";;

interface Decoded {
  name: string;
  channels: Float32Array[];
  sampleRate: number;
  durationSec: number;
  stats: AudioStats;
}

const BG = "#0f1014";
const PEAK = "#7c5cff";
const RMS = "rgba(33, 208, 178, 0.85)";
const PLAYHEAD = "#ff7a59";

/** Min/max peak + RMS waveform with zoom, scroll, playhead and PNG export. */
export function WaveformViewer() {
  const [file, setFile] = useState<File | null>(null);
  const [decoded, setDecoded] = useState<Decoded | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offsetFrac, setOffsetFrac] = useState(0);
  const [playhead, setPlayhead] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const srcUrl = useObjectUrl(file);

  useEffect(() => {
    if (!file) return;
    let cancelled = false;
    setBusy("Decoding audio…");
    setError(null);
    setDecoded(null);
    decodeAudioFile(file)
      .then((buf) => {
        if (cancelled) return;
        const channels = channelsOf(buf);
        setDecoded({
          name: file.name,
          channels,
          sampleRate: buf.sampleRate,
          durationSec: buf.duration,
          stats: computeStats(channels),
        });
        setZoom(1);
        setOffsetFrac(0);
        setPlayhead(0);
        setBusy(null);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : "Could not decode this file.");
        setBusy(null);
      });
    return () => {
      cancelled = true;
    };
  }, [file]);

  const total = decoded?.channels[0]?.length ?? 0;

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !decoded) return;
    const width = canvas.clientWidth || 720;
    const height = canvas.clientHeight || 220;
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setError("Canvas 2D is not available in this browser.");
      return;
    }

    const maxZoom = Math.max(1, Math.ceil(total / width));
    const spp = Math.max(1, Math.round(total / (width * Math.min(zoom, maxZoom))));
    const windowSamples = spp * width;
    const maxStart = Math.max(0, total - windowSamples);
    const start = Math.round(offsetFrac * maxStart);

    const env = computeEnvelopeRange(decoded.channels, start, start + windowSamples, width);

    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, width, height);

    const mid = height / 2;
    // min/max peak bars
    ctx.fillStyle = PEAK;
    for (let x = 0; x < width; x++) {
      const hi = env.max[x];
      const lo = env.min[x];
      const y0 = mid - hi * mid;
      const y1 = mid - lo * mid;
      ctx.fillRect(x, y0, 1, Math.max(1, y1 - y0));
    }
    // RMS envelope overlay
    ctx.fillStyle = RMS;
    for (let x = 0; x < width; x++) {
      const r = env.rms[x];
      ctx.fillRect(x, mid - r * mid, 1, Math.max(1, 2 * r * mid));
    }
    // centre line
    ctx.fillStyle = "rgba(255,255,255,0.25)";
    ctx.fillRect(0, mid, width, 1);

    // playhead
    const playSample = playhead * decoded.sampleRate;
    if (playSample >= start && playSample <= start + windowSamples) {
      const x = Math.round(((playSample - start) / windowSamples) * width);
      ctx.fillStyle = PLAYHEAD;
      ctx.fillRect(x, 0, 1.5, height);
    }

    // time ruler
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.font = "10px ui-monospace, monospace";
    const t0 = start / decoded.sampleRate;
    const t1 = (start + windowSamples) / decoded.sampleRate;
    ctx.fillText(formatTimestamp(t0), 4, height - 5);
    const label = formatTimestamp(t1);
    ctx.fillText(label, width - ctx.measureText(label).width - 4, height - 5);
  }, [decoded, total, zoom, offsetFrac, playhead]);

  useEffect(() => {
    draw();
  }, [draw]);

  useEffect(() => {
    const onResize = () => draw();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [draw]);

  const seekFromEvent = (e: MouseEvent<HTMLCanvasElement>) => {
    if (!decoded || !audioRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = (e.clientX - rect.left) / rect.width;
    const maxZoom = Math.max(1, Math.ceil(total / (rect.width || 1)));
    const spp = Math.max(1, Math.round(total / ((rect.width || 1) * Math.min(zoom, maxZoom))));
    const windowSamples = spp * (rect.width || 1);
    const maxStart = Math.max(0, total - windowSamples);
    const start = Math.round(offsetFrac * maxStart);
    const time = (start + frac * windowSamples) / decoded.sampleRate;
    audioRef.current.currentTime = Math.max(0, Math.min(decoded.durationSec - 0.01, time));
    setPlayhead(audioRef.current.currentTime);
  };

  const exportPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (blob) triggerDownload(URL.createObjectURL(blob), `${decoded?.name ?? "waveform"}.waveform.png`);
    }, "image/png");
  };

  const maxZoom = Math.max(1, Math.ceil(total / 720));

  return (
    <div className="card">
      {!file ? (
        <Dropzone
          accept="audio/*"
          title="Drop an audio file to visualize"
          hint="Exact per-pixel min/max + RMS envelope from the decoded samples"
          onFiles={(files) => setFile(files[0])}
        />
      ) : (
        <>
          <div className="row wrap" style={{ gap: 10 }}>
            <strong>{decoded?.name ?? file.name}</strong>
            {decoded && (
              <span className="muted small">
                {formatBytes(file.size)} · {decoded.sampleRate} Hz ·{" "}
                {decoded.channels.length} ch · {formatTimestamp(decoded.durationSec)}
              </span>
            )}
            <div className="spacer" />
            <button
              className="btn btn-sm btn-ghost"
              onClick={() => {
                setFile(null);
                setDecoded(null);
                setError(null);
              }}
            >
              Open another file
            </button>
            <button className="btn btn-sm" onClick={exportPng} disabled={!decoded}>
              <Download size={13} /> Export PNG
            </button>
          </div>

          {busy && (
            <div className="notice notice-info" style={{ marginTop: 12 }}>
              {busy}
            </div>
          )}
          {error && <ErrorNote>{error}</ErrorNote>}

          {decoded && (
            <>
              <canvas
                ref={canvasRef}
                onClick={seekFromEvent}
                style={{
                  width: "100%",
                  height: 240,
                  marginTop: 12,
                  borderRadius: "var(--r-md)",
                  border: "1px solid var(--glass-border)",
                  cursor: "crosshair",
                  display: "block",
                }}
              />
              <div className="grid grid-2" style={{ marginTop: 12, gap: 12 }}>
                <Field label={`Zoom · ${zoom.toFixed(1)}× (click waveform to seek)`}>
                  <input
                    type="range"
                    min={1}
                    max={maxZoom}
                    step={1}
                    value={Math.min(zoom, maxZoom)}
                    onChange={(e) => setZoom(Number(e.target.value))}
                  />
                </Field>
                <Field label="Scroll position">
                  <input
                    type="range"
                    min={0}
                    max={1000}
                    step={1}
                    value={Math.round(offsetFrac * 1000)}
                    onChange={(e) => setOffsetFrac(Number(e.target.value) / 1000)}
                  />
                </Field>
              </div>

              <audio
                ref={audioRef}
                controls
                src={srcUrl ?? undefined}
                style={{ width: "100%", marginTop: 8 }}
                onTimeUpdate={(e) => setPlayhead(e.currentTarget.currentTime)}
                onSeeked={(e) => setPlayhead(e.currentTarget.currentTime)}
              />

              <div className="stat-grid" style={{ marginTop: 14 }}>
                <Stat
                  k="True peak"
                  v={
                    decoded.stats.truePeakDb === Number.NEGATIVE_INFINITY
                      ? "−∞ dBFS"
                      : `${decoded.stats.truePeakDb.toFixed(2)} dBFS`
                  }
                />
                <Stat
                  k="Sample peak"
                  v={
                    decoded.stats.peakDb === Number.NEGATIVE_INFINITY
                      ? "−∞ dBFS"
                      : `${decoded.stats.peakDb.toFixed(2)} dBFS`
                  }
                />
                <Stat
                  k="RMS"
                  v={
                    decoded.stats.rmsDb === Number.NEGATIVE_INFINITY
                      ? "−∞ dBFS"
                      : `${decoded.stats.rmsDb.toFixed(2)} dBFS`
                  }
                />
                <Stat k="DC offset" v={decoded.stats.dcOffset.toFixed(5)} />
                <Stat k="Samples" v={total.toLocaleString()} />
              </div>
            </>
          )}

          <Limitation>
            The envelope is computed directly from the decoded buffer, so peak/RMS detail is
            exact at every zoom level. “True peak” is a 4× sinc-oversampled estimate over the
            buffer interior (the outer few samples are excluded to avoid edge ringing) — it is
            an estimate, not an ITU-R BS.1770 meter. Export renders the current view as PNG.
          </Limitation>
        </>
      )}
    </div>
  );
}

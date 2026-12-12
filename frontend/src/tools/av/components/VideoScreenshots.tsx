import { useState } from "react";
import { enqueueWithConfig } from "../jobConfig";
import type { ScreenshotsConfig, ShotFrame } from "../runners";
import { parseTimestamps, formatBytes, formatTimestampTenth } from "../format";
import { probeFileMeta } from "../pipeline/meta";
import {
  Dropzone,
  ErrorNote,
  Field,
  JobBar,
  DownloadLink,
  Limitation,
} from "./ui";
import { downloadSequentially } from "./download";
import { useAvJobs } from "./hooks";;

type Mode = "interval" | "timestamps";

/** Extract frames at an interval or explicit timestamps; download each. */
export function VideoScreenshots() {
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<Mode>("interval");
  const [interval, setIntervalSec] = useState(5);
  const [text, setText] = useState("0, 10, 30.5, 1:00");
  const [width, setWidth] = useState(1280);
  const [jobId, setJobId] = useState<string | null>(null);
  const [frames, setFrames] = useState<ShotFrame[]>([]);
  const [probeError, setProbeError] = useState<string | null>(null);
  const jobs = useAvJobs();
  const job = jobId ? jobs.find((j) => j.id === jobId) : undefined;

  const parsed = parseTimestamps(text);
  const parseError =
    mode === "timestamps" && parsed.errors.length > 0
      ? `Could not parse: ${parsed.errors.join(", ")} (accepted: 12, 12.5, 1:23, 1:02:03)`
      : null;

  const run = async () => {
    if (!file) return;
    setFrames([]);
    setProbeError(null);
    let times: number[];
    if (mode === "interval") {
      const meta = await probeFileMeta(file);
      const duration = meta.durationSec;
      if (!duration || !Number.isFinite(duration)) {
        setProbeError("Could not read this video's duration, so interval times cannot be computed.");
        return;
      }
      times = [];
      for (let t = 0; t < duration && times.length < 500; t += interval) times.push(t);
      if (times.length === 0) times = [0];
    } else {
      times = parsed.times;
      if (times.length === 0) return;
    }
    const cfg: ScreenshotsConfig = {
      file,
      times,
      width,
      onReport: setFrames,
    };
    const j = enqueueWithConfig(
      "video-screenshots",
      file.name,
      `${times.length} frame(s) · ${mode === "interval" ? `${interval}s interval` : "explicit times"} · ${width || "source"}px`,
      cfg,
    );
    setJobId(j.id);
  };

  return (
    <div className="card">
      {!file ? (
        <Dropzone
          accept="video/*"
          title="Drop a video to extract screenshots"
          hint="Frames are captured by seeking and encoded as individual PNG files"
          onFiles={(files) => {
            setFile(files[0]);
            setJobId(null);
            setFrames([]);
          }}
        />
      ) : (
        <>
          <div className="row wrap" style={{ gap: 10 }}>
            <strong>{file.name}</strong>
            <span className="muted small">{formatBytes(file.size)}</span>
            <div className="spacer" />
            <button
              className="btn btn-sm btn-ghost"
              onClick={() => {
                setFile(null);
                setJobId(null);
                setFrames([]);
              }}
            >
              Choose another video
            </button>
          </div>

          <div className="grid grid-3" style={{ marginTop: 14, gap: 12 }}>
            <Field label="Mode">
              <select value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
                <option value="interval">Every N seconds</option>
                <option value="timestamps">Explicit timestamps</option>
              </select>
            </Field>
            {mode === "interval" ? (
              <Field label={`Interval: ${interval}s`} hint="Up to 500 frames per run">
                <input
                  type="range"
                  min={1}
                  max={60}
                  value={interval}
                  onChange={(e) => setIntervalSec(Number(e.target.value))}
                />
              </Field>
            ) : (
              <Field label="Timestamps" hint="Comma/space separated — 12, 1:23, 1:02:03.5">
                <textarea
                  rows={2}
                  className="mono"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  style={{ width: "100%", resize: "vertical" }}
                />
              </Field>
            )}
            <Field label={`Output width: ${width}px`} hint="Height keeps the aspect ratio">
              <select
                className="mono"
                value={width}
                onChange={(e) => setWidth(Number(e.target.value))}
              >
                <option value={640}>640 px</option>
                <option value={960}>960 px</option>
                <option value={1280}>1280 px</option>
                <option value={1920}>1920 px</option>
                <option value={0}>Source resolution</option>
              </select>
            </Field>
          </div>

          {parseError && <ErrorNote>{parseError}</ErrorNote>}
          {probeError && <ErrorNote>{probeError}</ErrorNote>}

          <div className="row" style={{ marginTop: 14 }}>
            <button
              className="btn btn-primary"
              onClick={() => void run()}
              disabled={parseError !== null}
            >
              Extract frames
            </button>
            <span className="muted small">
              {mode === "timestamps"
                ? `${parsed.times.length} timestamp(s) ready`
                : `≈ one frame per ${interval}s`}
            </span>
          </div>

          <JobBar job={job} />

          {frames.length > 0 && (
            <>
              <div className="row" style={{ marginTop: 14 }}>
                <strong className="small">{frames.length} frame(s)</strong>
                <div className="spacer" />
                <button
                  className="btn btn-sm"
                  onClick={() =>
                    void downloadSequentially(frames.map((f) => ({ url: f.url, name: f.name })))
                  }
                >
                  Download all
                </button>
              </div>
              <div
                className="grid"
                style={{
                  gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))",
                  gap: 12,
                  marginTop: 10,
                }}
              >
                {frames.map((f) => (
                  <div key={f.url} className="card" style={{ padding: 8 }}>
                    <img
                      src={f.url}
                      alt={`Frame at ${formatTimestampTenth(f.timeSec)}`}
                      style={{
                        width: "100%",
                        borderRadius: "var(--r-sm)",
                        display: "block",
                        background: "#000",
                      }}
                    />
                    <div className="row" style={{ marginTop: 6, gap: 6 }}>
                      <span className="mono muted" style={{ fontSize: "var(--fs-xs)" }}>
                        {formatTimestampTenth(f.timeSec)}
                      </span>
                      <div className="spacer" />
                      <DownloadLink href={f.url} name={f.name} label="Save" />
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          <Limitation>
            <strong>Many frames = many downloads.</strong> There is no ZIP library bundled, so
            “Download all” clicks through the frames sequentially and your browser may ask for
            permission to allow multiple downloads. Interval mode scans up to 24 h of runtime;
            exact timestamps are limited by frame accuracy (±1 frame on VFR files).
          </Limitation>
        </>
      )}
    </div>
  );
}

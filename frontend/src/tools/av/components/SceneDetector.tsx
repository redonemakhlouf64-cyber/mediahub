import { useState } from "react";
import { enqueueWithConfig } from "../jobConfig";
import type { SceneDetectorConfig, SceneReport } from "../runners";
import { formatBytes, formatTimestampTenth } from "../format";
import {
  Dropzone,
  Field,
  JobBar,
  DownloadLink,
  Limitation,
  Stat,
} from "./ui";
import { useAvJobs } from "./hooks";;

/** Histogram-difference scene detection with a sensitivity slider. */
export function SceneDetector() {
  const [file, setFile] = useState<File | null>(null);
  const [fps, setFps] = useState(2);
  const [sensitivity, setSensitivity] = useState(50);
  const [bins, setBins] = useState(32);
  const [jobId, setJobId] = useState<string | null>(null);
  const [report, setReport] = useState<SceneReport | null>(null);
  const jobs = useAvJobs();
  const job = jobId ? jobs.find((j) => j.id === jobId) : undefined;

  const run = () => {
    if (!file) return;
    setReport(null);
    const cfg: SceneDetectorConfig = {
      file,
      fps,
      sensitivity,
      bins,
      onReport: setReport,
    };
    const j = enqueueWithConfig(
      "scene-detector",
      file.name,
      `${fps} fps · sensitivity ${sensitivity} · ${bins}-bin histograms`,
      cfg,
    );
    setJobId(j.id);
  };

  return (
    <div className="card">
      {!file ? (
        <Dropzone
          accept="video/*"
          title="Drop a video to detect scene cuts"
          hint="Per-frame colour histograms; a cut fires when similarity drops past the threshold"
          onFiles={(files) => {
            setFile(files[0]);
            setJobId(null);
            setReport(null);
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
                setReport(null);
              }}
            >
              Choose another video
            </button>
          </div>

          <div className="grid grid-3" style={{ marginTop: 14, gap: 12 }}>
            <Field label={`Sampling rate: ${fps} fps`} hint="Long videos are auto-capped at 600 frames">
              <input
                type="range"
                min={1}
                max={8}
                value={fps}
                onChange={(e) => setFps(Number(e.target.value))}
              />
            </Field>
            <Field
              label={`Sensitivity: ${sensitivity}`}
              hint="Higher = lower threshold = more cuts reported"
            >
              <input
                type="range"
                min={1}
                max={100}
                value={sensitivity}
                onChange={(e) => setSensitivity(Number(e.target.value))}
              />
            </Field>
            <Field label={`Histogram bins: ${bins}`} hint="Bins per RGB channel">
              <select
                className="mono"
                value={bins}
                onChange={(e) => setBins(Number(e.target.value))}
              >
                <option value={16}>16 (fast, coarse)</option>
                <option value={32}>32 (balanced)</option>
                <option value={64}>64 (precise)</option>
              </select>
            </Field>
          </div>

          <div className="row" style={{ marginTop: 14 }}>
            <button className="btn btn-primary" onClick={run}>
              Detect scenes
            </button>
            <span className="muted small">Produces a timestamped cut list + CSV export.</span>
          </div>

          <JobBar job={job} />

          {report && (
            <>
              <div className="stat-grid" style={{ marginTop: 14 }}>
                <Stat k="Cuts found" v={String(report.cuts.length)} />
                <Stat k="Frames analysed" v={String(report.sampledFrames)} />
                <Stat k="Effective rate" v={`${report.sampledFps.toFixed(2)} fps`} />
                <Stat k="Threshold" v={report.threshold.toFixed(2)} />
              </div>

              {report.cuts.length > 0 ? (
                <div style={{ marginTop: 14, maxHeight: 320, overflowY: "auto" }}>
                  <div className="table-wrap"><table className="table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Timestamp</th>
                        <th>Difference score</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.cuts.map((c, i) => (
                        <tr key={`${c.timeSec}-${i}`}>
                          <td className="mono">{i + 1}</td>
                          <td className="mono">{formatTimestampTenth(c.timeSec)}</td>
                          <td className="mono">{c.score.toFixed(4)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table></div>
                </div>
              ) : (
                <div className="empty" style={{ marginTop: 12 }}>
                  No hard cuts above the current threshold — try raising sensitivity.
                </div>
              )}

              {job?.state === "completed" && job.resultUrl && (
                <div className="row" style={{ marginTop: 12 }}>
                  <DownloadLink
                    href={job.resultUrl}
                    name={job.resultName ?? "scenes.csv"}
                    label="Download CSV"
                  />
                  <span className="muted small mono">
                    {report.cuts.length} cut(s) · threshold {report.threshold.toFixed(2)}
                  </span>
                </div>
              )}
            </>
          )}

          <Limitation>
            Detection compares 32-bin RGB histograms of downscaled frame thumbnails — excellent
            for hard cuts, deliberately <strong>insensitive to dissolves and fades</strong>{" "}
            (their per-frame change stays below the threshold). Slow camera pans can also be
            flagged; raise the threshold (lower sensitivity) if that happens. For film-grade
            detection use the optional PySceneDetect backend.
          </Limitation>
        </>
      )}
    </div>
  );
}

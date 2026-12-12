import { useState } from "react";
import { enqueueWithConfig } from "../jobConfig";
import type { ContactSheetConfig, ContactSheetReport } from "../runners";
import { formatBytes } from "../format";
import {
  Dropzone,
  Field,
  JobBar,
  DownloadLink,
  Limitation,
  Stat,
} from "./ui";
import { useAvJobs } from "./hooks";;

/** Sample N frames from a video and compose a labeled grid PNG. */
export function ContactSheet() {
  const [file, setFile] = useState<File | null>(null);
  const [count, setCount] = useState(12);
  const [columns, setColumns] = useState(4);
  const [cellWidth, setCellWidth] = useState(240);
  const [padding, setPadding] = useState(8);
  const [labelHeight, setLabelHeight] = useState(22);
  const [jobId, setJobId] = useState<string | null>(null);
  const [report, setReport] = useState<ContactSheetReport | null>(null);
  const jobs = useAvJobs();
  const job = jobId ? jobs.find((j) => j.id === jobId) : undefined;

  const run = () => {
    if (!file) return;
    setReport(null);
    const cfg: ContactSheetConfig = {
      file,
      count,
      columns,
      cellWidth,
      padding,
      labelHeight,
      onReport: setReport,
    };
    const j = enqueueWithConfig(
      "contact-sheet",
      file.name,
      `${count} frames · ${columns} cols · ${cellWidth}px cells`,
      cfg,
    );
    setJobId(j.id);
  };

  return (
    <div className="card">
      {!file ? (
        <Dropzone
          accept="video/*"
          title="Drop a video to build a contact sheet"
          hint="Frames are sampled by seeking, then composed into one labeled PNG"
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

          <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", marginTop: 14, gap: 12 }}>
            <Field label={`Frames: ${count}`} hint="Evenly spaced across the duration">
              <input
                type="range"
                min={4}
                max={100}
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
              />
            </Field>
            <Field label={`Columns: ${columns}`}>
              <input
                type="range"
                min={1}
                max={10}
                value={columns}
                onChange={(e) => setColumns(Number(e.target.value))}
              />
            </Field>
            <Field label={`Cell width: ${cellWidth}px`}>
              <input
                type="range"
                min={80}
                max={480}
                step={10}
                value={cellWidth}
                onChange={(e) => setCellWidth(Number(e.target.value))}
              />
            </Field>
            <Field label={`Cell padding: ${padding}px`}>
              <input
                type="range"
                min={0}
                max={32}
                value={padding}
                onChange={(e) => setPadding(Number(e.target.value))}
              />
            </Field>
            <Field label={`Label strip: ${labelHeight}px`} hint="Height reserved for timestamps">
              <input
                type="range"
                min={0}
                max={48}
                value={labelHeight}
                onChange={(e) => setLabelHeight(Number(e.target.value))}
              />
            </Field>
          </div>

          <div className="row" style={{ marginTop: 14 }}>
            <button className="btn btn-primary" onClick={run}>
              Generate contact sheet
            </button>
            <span className="muted small">Seek → capture → compose, with per-frame progress.</span>
          </div>

          <JobBar job={job} />

          {report && (
            <div className="stat-grid" style={{ marginTop: 14 }}>
              <Stat k="Grid" v={`${report.columns} × ${report.rows}`} />
              <Stat k="Frames" v={String(report.frames)} />
              <Stat k="Canvas" v={`${report.width}×${report.height}`} />
            </div>
          )}

          {job?.state === "completed" && job.resultUrl && (
            <div style={{ marginTop: 14 }}>
              <img
                src={job.resultUrl}
                alt="Generated contact sheet"
                style={{
                  maxWidth: "100%",
                  borderRadius: "var(--r-md)",
                  border: "1px solid var(--glass-border)",
                  display: "block",
                }}
              />
              <div className="row" style={{ marginTop: 10 }}>
                <DownloadLink
                  href={job.resultUrl}
                  name={job.resultName ?? "contact-sheet.png"}
                  label="Download PNG"
                />
              </div>
            </div>
          )}

          <Limitation>
            Frame capture relies on your browser's video decoder — MP4/H.264 and WebM/VP9 work
            everywhere; AV1/HDR support varies by platform. Seeking is exact to the container's
            frame accuracy (±1 frame on variable-frame-rate files). Very long videos are capped
            at a few hundred frames per sheet to stay responsive.
          </Limitation>
        </>
      )}
    </div>
  );
}

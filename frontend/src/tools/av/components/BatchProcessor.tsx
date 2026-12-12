import { useEffect, useState } from "react";
import { cancelJob, retryJob } from "../../../lib/jobs";
import { enqueueWithConfig } from "../jobConfig";
import type { BatchConfig, BatchOp } from "../runners";
import { formatFor, type OutputFormat } from "../pipeline/image";
import type { ResizeMode } from "../imageOps";
import type { ChannelLayout } from "../channels";
import type { BitDepth } from "../wav";
import { formatBytes } from "../format";
import {
  Dropzone,
  Field,
  DownloadLink,
  Limitation,
} from "./ui";
import { useAvJobs } from "./hooks";;

type OpKind = "image-convert" | "image-resize" | "image-compress" | "audio-wav";

interface Row {
  key: string;
  file: File;
  jobId?: string;
}

/** Multi-file queue driving image/audio pipelines sequentially. */
export function BatchProcessor() {
  const [rows, setRows] = useState<Row[]>([]);
  const [opKind, setOpKind] = useState<OpKind>("image-convert");
  const [format, setFormat] = useState<"keep" | OutputFormat>("keep");
  const [quality, setQuality] = useState(85);
  const [resizeMode, setResizeMode] = useState<ResizeMode>("width");
  const [resizeValue, setResizeValue] = useState(1280);
  const [fitW, setFitW] = useState(1920);
  const [fitH, setFitH] = useState(1080);
  const [sampleRate, setSampleRate] = useState<"keep" | number>("keep");
  const [channels, setChannels] = useState<"keep" | ChannelLayout>("keep");
  const [bitDepth, setBitDepth] = useState<BitDepth>(16);

  const [pending, setPending] = useState<number[]>([]);
  const [active, setActive] = useState<{ index: number; jobId: string } | null>(null);
  const jobs = useAvJobs();

  const isImageOp = opKind !== "audio-wav";

  const buildOp = (file: File): BatchOp => {
    const out: OutputFormat = format === "keep" ? formatFor(file.type) : format;
    switch (opKind) {
      case "image-convert":
        return { kind: "image-convert", format: out, quality };
      case "image-resize":
        return {
          kind: "image-resize",
          mode: resizeMode,
          value: resizeValue,
          maxWidth: fitW,
          maxHeight: fitH,
          format: out,
          quality,
        };
      case "image-compress":
        return { kind: "image-compress", format: out, quality };
      case "audio-wav":
        return { kind: "audio-wav", sampleRate, channels, bitDepth };
    }
  };

  const opDetail = () => {
    if (opKind === "audio-wav") {
      return `WAV · ${sampleRate === "keep" ? "source rate" : `${sampleRate} Hz`} · ${
        channels === "keep" ? "source ch" : channels
      } · ${bitDepth}-bit`;
    }
    const fmt = format === "keep" ? "keep format" : format.toUpperCase();
    return opKind === "image-resize"
      ? `${resizeMode} ${resizeValue}${resizeMode === "scale" ? "%" : "px"} · ${fmt} · q${quality}`
      : `${fmt} · q${quality}`;
  };

  // Sequential driver: start the next queued file when the active one ends.
  useEffect(() => {
    if (active || pending.length === 0) return;
    const [next, ...rest] = pending;
    const row = rows[next];
    if (!row) {
      setPending(rest);
      return;
    }
    setPending(rest);
    const cfg: BatchConfig = { file: row.file, op: buildOp(row.file) };
    const job = enqueueWithConfig("batch-processor", row.file.name, opDetail(), cfg);
    setRows((prev) => prev.map((r, i) => (i === next ? { ...r, jobId: job.id } : r)));
    setActive({ index: next, jobId: job.id });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, pending, rows]);

  // Clear the active marker when its job reaches a terminal state.
  useEffect(() => {
    if (!active) return;
    const job = jobs.find((j) => j.id === active.jobId);
    if (!job) return;
    if (job.state === "completed" || job.state === "failed" || job.state === "cancelled") {
      setActive(null);
    }
  }, [jobs, active]);

  const runAll = () => {
    const todo = rows
      .map((r, i) => ({ r, i }))
      .filter(({ r }) => {
        const job = r.jobId ? jobs.find((j) => j.id === r.jobId) : undefined;
        return !job || job.state === "failed" || job.state === "cancelled";
      })
      .map(({ i }) => i);
    if (todo.length > 0) setPending((prev) => [...prev, ...todo]);
  };

  const stopQueue = () => setPending([]);

  const retryFailed = () => {
    rows.forEach((r) => {
      const job = r.jobId ? jobs.find((j) => j.id === r.jobId) : undefined;
      if (job && (job.state === "failed" || job.state === "cancelled")) retryJob(job.id);
    });
  };

  const queuedCount = pending.length + (active ? 1 : 0);
  const finishedCount = rows.filter((r) => {
    const job = r.jobId ? jobs.find((j) => j.id === r.jobId) : undefined;
    return job?.state === "completed";
  }).length;

  return (
    <div className="card">
      <Dropzone
        accept={isImageOp ? "image/*" : "audio/*"}
        multiple
        title={isImageOp ? "Drop images for batch processing" : "Drop audio files for batch WAV conversion"}
        hint="Files stay local; each one runs as its own cancellable queue job"
        onFiles={(files) =>
          setRows((prev) => [
            ...prev,
            ...files.map((file, i) => ({
              key: `${file.name}-${file.size}-${Date.now()}-${i}-${Math.random().toString(36).slice(2)}`,
              file,
            })),
          ])
        }
      />

      {rows.length > 0 && (
        <>
          <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", marginTop: 14, gap: 12 }}>
            <Field label="Operation">
              <select value={opKind} onChange={(e) => setOpKind(e.target.value as OpKind)}>
                <option value="image-convert">Image → convert format</option>
                <option value="image-resize">Image → resize</option>
                <option value="image-compress">Image → compress</option>
                <option value="audio-wav">Audio → WAV</option>
              </select>
            </Field>

            {isImageOp ? (
              <>
                <Field label="Output format">
                  <select
                    value={format}
                    onChange={(e) => setFormat(e.target.value as "keep" | OutputFormat)}
                  >
                    <option value="keep">Keep source format</option>
                    <option value="png">PNG</option>
                    <option value="jpeg">JPEG</option>
                    <option value="webp">WebP</option>
                  </select>
                </Field>
                <Field label={`Quality: ${quality}${format === "png" ? " (ignored by PNG)" : ""}`}>
                  <input
                    type="range"
                    min={1}
                    max={100}
                    value={quality}
                    onChange={(e) => setQuality(Number(e.target.value))}
                  />
                </Field>
                {opKind === "image-resize" && (
                  <>
                    <Field label="Resize mode">
                      <select
                        value={resizeMode}
                        onChange={(e) => setResizeMode(e.target.value as ResizeMode)}
                      >
                        <option value="width">By width</option>
                        <option value="height">By height</option>
                        <option value="scale">By percentage</option>
                        <option value="fit">Fit inside box</option>
                      </select>
                    </Field>
                    {resizeMode === "fit" ? (
                      <Field label={`Fit box: ${fitW}×${fitH}`}>
                        <span className="row" style={{ gap: 6 }}>
                          <input
                            type="number"
                            min={1}
                            value={fitW}
                            style={{ width: 80 }}
                            onChange={(e) => setFitW(Math.max(1, Number(e.target.value) || 1))}
                          />
                          ×
                          <input
                            type="number"
                            min={1}
                            value={fitH}
                            style={{ width: 80 }}
                            onChange={(e) => setFitH(Math.max(1, Number(e.target.value) || 1))}
                          />
                        </span>
                      </Field>
                    ) : (
                      <Field
                        label={`${resizeMode === "scale" ? "Scale" : resizeMode === "width" ? "Width" : "Height"}: ${resizeValue}${resizeMode === "scale" ? "%" : "px"}`}
                      >
                        <input
                          type="range"
                          min={resizeMode === "scale" ? 5 : 32}
                          max={resizeMode === "scale" ? 400 : 4096}
                          step={resizeMode === "scale" ? 5 : 8}
                          value={resizeValue}
                          onChange={(e) => setResizeValue(Number(e.target.value))}
                        />
                      </Field>
                    )}
                  </>
                )}
              </>
            ) : (
              <>
                <Field label="Sample rate">
                  <select
                    className="mono"
                    value={String(sampleRate)}
                    onChange={(e) =>
                      setSampleRate(e.target.value === "keep" ? "keep" : Number(e.target.value))
                    }
                  >
                    <option value="keep">Keep source</option>
                    <option value="22050">22050 Hz</option>
                    <option value="44100">44100 Hz</option>
                    <option value="48000">48000 Hz</option>
                  </select>
                </Field>
                <Field label="Channels">
                  <select
                    className="mono"
                    value={channels}
                    onChange={(e) => setChannels(e.target.value as "keep" | ChannelLayout)}
                  >
                    <option value="keep">Keep source</option>
                    <option value="mono">Mono</option>
                    <option value="stereo">Stereo</option>
                    <option value="5.1">5.1</option>
                  </select>
                </Field>
                <Field label="Bit depth">
                  <select
                    className="mono"
                    value={String(bitDepth)}
                    onChange={(e) => setBitDepth(Number(e.target.value) as BitDepth)}
                  >
                    <option value="16">16-bit</option>
                    <option value="24">24-bit</option>
                  </select>
                </Field>
              </>
            )}
          </div>

          <div className="row wrap" style={{ marginTop: 14, gap: 8 }}>
            <button className="btn btn-primary" onClick={runAll} disabled={queuedCount > 0}>
              Run {rows.length} file{rows.length === 1 ? "" : "s"}
            </button>
            <button className="btn btn-ghost" onClick={stopQueue} disabled={pending.length === 0}>
              Stop queue
            </button>
            <button
              className="btn btn-ghost"
              onClick={() => active && cancelJob(active.jobId)}
              disabled={!active}
            >
              Cancel current
            </button>
            <button
              className="btn btn-ghost"
              onClick={retryFailed}
              disabled={
                !rows.some((r) => {
                  const job = r.jobId ? jobs.find((j) => j.id === r.jobId) : undefined;
                  return job?.state === "failed" || job?.state === "cancelled";
                })
              }
            >
              Retry failed
            </button>
            <div className="spacer" />
            <span className="muted small">
              {finishedCount}/{rows.length} done · {opDetail()}
            </span>
          </div>

          <div style={{ marginTop: 12, display: "grid", gap: 8 }}>
            {rows.map((row, i) => {
              const job = row.jobId ? jobs.find((j) => j.id === row.jobId) : undefined;
              const state = job?.state ?? "queued";
              const running = state === "running" || state === "queued";
              return (
                <div className="job-row" key={row.key}>
                  <div className="jr-main">
                    <div className="jr-title">
                      {i + 1}. {row.file.name}
                    </div>
                    <div className="jr-detail">
                      {formatBytes(row.file.size)}
                      {job?.detail ? ` · ${job.detail}` : ""}
                      {job?.state === "running" ? ` · ${job.progress}%` : ""}
                      {job?.error ? ` · ${job.error}` : ""}
                    </div>
                    {job && running && (
                      <div className="progress">
                        <i style={{ width: `${Math.max(2, job.progress)}%` }} />
                      </div>
                    )}
                  </div>
                  <span
                    className={`pill ${
                      state === "completed"
                        ? "pill-ok"
                        : state === "failed"
                          ? "pill-err"
                          : state === "cancelled"
                            ? "pill-warn"
                            : running
                              ? "pill-info"
                              : "pill-muted"
                    }`}
                  >
                    {state}
                  </span>
                  {job?.state === "completed" && job.resultUrl && (
                    <DownloadLink href={job.resultUrl} name={job.resultName ?? "output"} label="Save" />
                  )}
                  {running && job && (
                    <button className="btn btn-sm btn-ghost" onClick={() => cancelJob(job.id)}>
                      Cancel
                    </button>
                  )}
                  {(job?.state === "failed" || job?.state === "cancelled") && (
                    <button className="btn btn-sm btn-ghost" onClick={() => retryJob(job.id)}>
                      Retry
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <Limitation>
            Processing is strictly sequential (one file at a time) so progress and memory stay
            predictable; image work uses Canvas, audio work uses Web Audio + our WAV encoder.
            Failures — e.g. a non-image dropped into an image op — are reported per file and can
            be retried individually. Output is downloaded per file; there is no ZIP bundler.
          </Limitation>
        </>
      )}
    </div>
  );
}

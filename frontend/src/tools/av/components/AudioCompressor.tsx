import { useState } from "react";
import { enqueueWithConfig } from "../jobConfig";
import type { AudioCompressorConfig } from "../runners";
import type { CompressorResult } from "../pipeline/audio";
import { formatBytes } from "../format";
import {
  Dropzone,
  Field,
  JobBar,
  DownloadLink,
  Limitation,
  Stat,
} from "./ui";
import { useAvJobs, useObjectUrl } from "./hooks";;

interface Params {
  thresholdDb: number;
  ratio: number;
  kneeDb: number;
  attackMs: number;
  releaseMs: number;
  limiterThresholdDb: number;
  makeupGainDb: number;
  normalizePeakDb: number;
}

const DEFAULTS: Params = {
  thresholdDb: -18,
  ratio: 4,
  kneeDb: 30,
  attackMs: 10,
  releaseMs: 120,
  limiterThresholdDb: -1,
  makeupGainDb: 0,
  normalizePeakDb: -1,
};

const db = (v: number) => (v === Number.NEGATIVE_INFINITY ? "−∞" : v.toFixed(2));

/** gain → DynamicsCompressor → limiter → normalise → WAV, measured. */
export function AudioCompressor() {
  const [file, setFile] = useState<File | null>(null);
  const [p, setP] = useState<Params>(DEFAULTS);
  const [jobId, setJobId] = useState<string | null>(null);
  const [report, setReport] = useState<CompressorResult | null>(null);
  const jobs = useAvJobs();
  const job = jobId ? jobs.find((j) => j.id === jobId) : undefined;
  const previewUrl = useObjectUrl(file);

  const set = <K extends keyof Params>(key: K, value: Params[K]) =>
    setP((prev) => ({ ...prev, [key]: value }));

  const run = () => {
    if (!file) return;
    setReport(null);
    const cfg: AudioCompressorConfig = {
      file,
      opts: { ...p, bitDepth: 16 },
      onReport: setReport,
    };
    const j = enqueueWithConfig(
      "audio-compressor",
      file.name,
      `${p.thresholdDb} dB · ${p.ratio}:1 · normalize ${p.normalizePeakDb} dBFS`,
      cfg,
    );
    setJobId(j.id);
  };

  return (
    <div className="card">
      {!file ? (
        <Dropzone
          accept="audio/*"
          title="Drop an audio file to compress"
          hint="Levels are measured on the decoded source and the rendered output"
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
              Choose another file
            </button>
          </div>
          {previewUrl && (
            <audio controls src={previewUrl} style={{ width: "100%", marginTop: 10 }} />
          )}

          <div className="grid grid-3" style={{ marginTop: 14, gap: 12 }}>
            <Field label={`Threshold · ${p.thresholdDb} dB`}>
              <input
                type="range"
                min={-60}
                max={0}
                step={1}
                value={p.thresholdDb}
                onChange={(e) => set("thresholdDb", Number(e.target.value))}
              />
            </Field>
            <Field label={`Ratio · ${p.ratio}:1`}>
              <input
                type="range"
                min={1}
                max={20}
                step={0.5}
                value={p.ratio}
                onChange={(e) => set("ratio", Number(e.target.value))}
              />
            </Field>
            <Field label={`Knee · ${p.kneeDb} dB`}>
              <input
                type="range"
                min={0}
                max={40}
                step={1}
                value={p.kneeDb}
                onChange={(e) => set("kneeDb", Number(e.target.value))}
              />
            </Field>
            <Field label={`Attack · ${p.attackMs} ms`}>
              <input
                type="range"
                min={1}
                max={500}
                step={1}
                value={p.attackMs}
                onChange={(e) => set("attackMs", Number(e.target.value))}
              />
            </Field>
            <Field label={`Release · ${p.releaseMs} ms`}>
              <input
                type="range"
                min={10}
                max={1000}
                step={10}
                value={p.releaseMs}
                onChange={(e) => set("releaseMs", Number(e.target.value))}
              />
            </Field>
            <Field label={`Limiter ceiling · ${p.limiterThresholdDb} dB`}>
              <input
                type="range"
                min={-12}
                max={0}
                step={0.5}
                value={p.limiterThresholdDb}
                onChange={(e) => set("limiterThresholdDb", Number(e.target.value))}
              />
            </Field>
            <Field label={`Makeup gain · ${p.makeupGainDb} dB`}>
              <input
                type="range"
                min={-12}
                max={24}
                step={0.5}
                value={p.makeupGainDb}
                onChange={(e) => set("makeupGainDb", Number(e.target.value))}
              />
            </Field>
            <Field label={`Normalize peak · ${p.normalizePeakDb} dBFS`}>
              <input
                type="range"
                min={-12}
                max={0}
                step={0.5}
                value={p.normalizePeakDb}
                onChange={(e) => set("normalizePeakDb", Number(e.target.value))}
              />
            </Field>
          </div>

          <div className="row" style={{ marginTop: 14 }}>
            <button className="btn btn-primary" onClick={run}>
              Compress &amp; export WAV
            </button>
            <span className="muted small">Rendered offline, then measured sample-accurate.</span>
          </div>

          <JobBar job={job} />

          {report && (
            <>
              <div className="table-wrap"><table className="table" style={{ marginTop: 12 }}>
                <thead>
                  <tr>
                    <th>Stage</th>
                    <th>Peak (dBFS)</th>
                    <th>RMS (dBFS)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Before (source)</td>
                    <td className="mono">{db(report.before.peakDb)}</td>
                    <td className="mono">{db(report.before.rmsDb)}</td>
                  </tr>
                  <tr>
                    <td>After (compressed + normalised)</td>
                    <td className="mono">{db(report.after.peakDb)}</td>
                    <td className="mono">{db(report.after.rmsDb)}</td>
                  </tr>
                </tbody>
              </table></div>
              <div className="stat-grid" style={{ marginTop: 12 }}>
                <Stat
                  k="Peak change"
                  v={`${(report.after.peakDb - report.before.peakDb).toFixed(2)} dB`}
                />
                <Stat
                  k="RMS change"
                  v={`${(report.after.rmsDb - report.before.rmsDb).toFixed(2)} dB`}
                />
                <Stat k="Output" v={formatBytes(report.blob.size)} />
              </div>
              {job?.state === "completed" && job.resultUrl && (
                <div className="row" style={{ marginTop: 12 }}>
                  <DownloadLink href={job.resultUrl} name={job.resultName ?? "compressed.wav"} />
                  <span className="muted small mono">{report.report}</span>
                </div>
              )}
              {job?.state === "completed" && job.resultUrl && (
                <audio controls src={job.resultUrl} style={{ width: "100%", marginTop: 10 }} />
              )}
            </>
          )}

          <Limitation>
            Uses the Web Audio <code>DynamicsCompressorNode</code> (feed-forward design) plus a
            fast brick-wall stage — a real DSP chain, but not a model of any hardware unit.
            Peak/RMS numbers are measured from the actual decoded and rendered buffers, not
            estimated. Output is WAV only (no MP3/AAC encoding in the browser).
          </Limitation>
        </>
      )}
    </div>
  );
}

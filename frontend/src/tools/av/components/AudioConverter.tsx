import { useState } from "react";
import type { ChannelLayout } from "../channels";
import type { BitDepth } from "../wav";
import { enqueueWithConfig } from "../jobConfig";
import type { AudioConverterConfig } from "../runners";
import type { AudioConvertResult } from "../pipeline/audio";
import { formatBytes, formatTimestamp } from "../format";
import {
  Dropzone,
  Field,
  JobBar,
  DownloadLink,
  Limitation,
  Stat,
} from "./ui";
import { useAvJobs, useObjectUrl } from "./hooks";;

const RATES: Array<{ label: string; value: "keep" | number }> = [
  { label: "Keep source rate", value: "keep" },
  { label: "8000 Hz (telephony)", value: 8000 },
  { label: "16000 Hz (speech)", value: 16000 },
  { label: "22050 Hz", value: 22050 },
  { label: "32000 Hz", value: 32000 },
  { label: "44100 Hz (CD)", value: 44100 },
  { label: "48000 Hz (video)", value: 48000 },
];

const LAYOUTS: Array<{ label: string; value: "keep" | ChannelLayout }> = [
  { label: "Keep source channels", value: "keep" },
  { label: "Mono (1.0)", value: "mono" },
  { label: "Stereo (2.0)", value: "stereo" },
  { label: "5.1 surround (6 ch)", value: "5.1" },
];

/** Decode → channel remap → resample → PCM WAV, measured and reported. */
export function AudioConverter() {
  const [file, setFile] = useState<File | null>(null);
  const [rate, setRate] = useState<"keep" | number>("keep");
  const [channels, setChannels] = useState<"keep" | ChannelLayout>("keep");
  const [bitDepth, setBitDepth] = useState<BitDepth>(16);
  const [jobId, setJobId] = useState<string | null>(null);
  const [report, setReport] = useState<AudioConvertResult | null>(null);
  const jobs = useAvJobs();
  const job = jobId ? jobs.find((j) => j.id === jobId) : undefined;
  const previewUrl = useObjectUrl(file);

  const run = () => {
    if (!file) return;
    setReport(null);
    const cfg: AudioConverterConfig = {
      file,
      opts: { sampleRate: rate, channels, bitDepth },
      onReport: setReport,
    };
    const detail = `${rate === "keep" ? "source rate" : `${rate} Hz`} · ${
      channels === "keep" ? "source channels" : channels
    } · ${bitDepth}-bit`;
    const j = enqueueWithConfig("audio-converter", file.name, detail, cfg);
    setJobId(j.id);
  };

  return (
    <div className="card">
      {!file ? (
        <Dropzone
          accept="audio/*"
          title="Drop an audio file"
          hint="MP3, WAV, OGG, M4A/AAC, FLAC — whatever your browser can decode"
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
            <Field label="Sample rate" hint="Resampled with linear interpolation">
              <select
                className="mono"
                value={String(rate)}
                onChange={(e) =>
                  setRate(e.target.value === "keep" ? "keep" : Number(e.target.value))
                }
              >
                {RATES.map((r) => (
                  <option key={String(r.value)} value={String(r.value)}>
                    {r.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Channels" hint="mono ↔ stereo ↔ 5.1 with a fixed mix matrix">
              <select
                className="mono"
                value={channels}
                onChange={(e) => setChannels(e.target.value as "keep" | ChannelLayout)}
              >
                {LAYOUTS.map((l) => (
                  <option key={l.value} value={l.value}>
                    {l.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Bit depth" hint="Uncompressed PCM written by our RIFF encoder">
              <select
                className="mono"
                value={String(bitDepth)}
                onChange={(e) => setBitDepth(Number(e.target.value) as BitDepth)}
              >
                <option value="16">16-bit</option>
                <option value="24">24-bit</option>
              </select>
            </Field>
          </div>

          <div className="row" style={{ marginTop: 14 }}>
            <button className="btn btn-primary" onClick={run} disabled={!file}>
              Convert to WAV
            </button>
            <span className="muted small">Runs in the processing queue with live progress.</span>
          </div>

          <JobBar job={job} />

          {report && (
            <>
              <div className="stat-grid" style={{ marginTop: 14 }}>
                <Stat k="Duration" v={`${report.durationSec.toFixed(2)} s`} />
                <Stat k="Sample rate" v={`${report.sampleRate} Hz`} />
                <Stat k="Channels" v={String(report.channelCount)} />
                <Stat k="Bit depth" v={`${report.bitDepth}-bit`} />
                <Stat k="Output size" v={formatBytes(report.bytes)} />
              </div>
              {job?.state === "completed" && job.resultUrl && (
                <div className="row" style={{ marginTop: 12 }}>
                  <DownloadLink href={job.resultUrl} name={job.resultName ?? "output.wav"} />
                  <span className="muted small mono">
                    {formatTimestamp(report.durationSec)} · {report.report}
                  </span>
                </div>
              )}
              {job?.state === "completed" && job.resultUrl && (
                <audio controls src={job.resultUrl} style={{ width: "100%", marginTop: 10 }} />
              )}
            </>
          )}

          <Limitation>
            Output is <strong>WAV (uncompressed PCM) only</strong>. Browsers have no built-in
            MP3/AAC/OGG encoder, so compressed targets would need the optional backend or a
            bundled encoder library — we don't pretend otherwise. Input decoding depends on your
            browser's codecs (FLAC/ALAC support varies).
          </Limitation>
        </>
      )}
    </div>
  );
}

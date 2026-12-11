/**
 * Subtitle Studio — full SRT/VTT editing workspace built on the tested
 * pure core in `./subtitle.ts`: import, cue editing, timing ops,
 * validation, merge/split, styled live preview over a local video, export.
 *
 * What it does NOT do (stated honestly in the UI): transcription,
 * translation and burn-in export need the optional backend / FFmpeg.
 */

import { useCallback, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Download,
  FileText,
  Plus,
  Scissors,
  Trash2,
  Upload,
  Video,
} from "lucide-react";
import {
  DEFAULT_STYLE,
  cueAt,
  detectDirection,
  formatTimestamp,
  mergeCues,
  parseSubtitles,
  parseTimestamp,
  renumber,
  rescale,
  serialize,
  shift,
  sortByTime,
  splitCue,
  validateCues,
  type Cue,
  type SubFormat,
  type SubtitleStyle,
} from "./subtitle";

const SAMPLE = `1
00:00:00,500 --> 00:00:02,800
Welcome to Kaleido Studio.

2
00:00:03,200 --> 00:00:06,000
Subtitles are edited right here in your browser.

3
00:00:06,400 --> 00:00:09,900
Import an .srt or .vtt file to get started.
`;

const SAMPLE_AR = `1
00:00:00,500 --> 00:00:03,000
مرحباً بكم في كالييدو استوديو

2
00:00:03,300 --> 00:00:06,500
يتم تحرير الترجمة هنا داخل متصفحك مباشرة

3
00:00:06,800 --> 00:00:10,000
استوردو ملف SRT أو VTT للبدء — النسخة 2
`;

function download(name: string, text: string, mime: string): void {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export function SubtitleStudio() {
  const [cues, setCues] = useState<Cue[]>([]);
  const [format, setFormat] = useState<SubFormat>("srt");
  const [sourceName, setSourceName] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [style, setStyle] = useState<SubtitleStyle>(DEFAULT_STYLE);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoHeight, setVideoHeight] = useState(1080);
  const [activeText, setActiveText] = useState<string | null>(null);
  const [playhead, setPlayhead] = useState(0);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const subFileRef = useRef<HTMLInputElement | null>(null);
  const videoFileRef = useRef<HTMLInputElement | null>(null);

  const issues = useMemo(() => validateCues(cues), [cues]);

  const setCueList = useCallback((next: Cue[]) => setCues(next), []);

  const loadText = (text: string, name: string) => {
    try {
      const parsed = parseSubtitles(text);
      setCues(parsed.cues);
      setFormat(parsed.format);
      setSourceName(name);
      setNotice(`Loaded ${parsed.cues.length} cues from ${name} (${parsed.format.toUpperCase()}).`);
    } catch (err) {
      setNotice(`Could not parse ${name}: ${err instanceof Error ? err.message : "invalid file"}`);
    }
  };

  const onImportFile = async (file: File) => {
    loadText(await file.text(), file.name);
  };

  const updateCue = (id: number, patch: Partial<Cue>) =>
    setCueList(cues.map((c) => (c.id === id ? { ...c, ...patch } : c)));

  const nudgeCueTime = (id: number, field: "start" | "end", raw: string) => {
    try {
      const sec = parseTimestamp(raw);
      updateCue(id, { [field]: sec } as Partial<Cue>);
    } catch {
      setNotice(`Invalid timestamp: “${raw}” — use HH:MM:SS,mmm`);
    }
  };

  const addCue = () => {
    const last = cues[cues.length - 1];
    const start = last ? last.end + 0.1 : 0;
    const next: Cue = { id: (cues.at(-1)?.id ?? 0) + 1, start, end: start + 1.5, text: "New cue" };
    setCueList(renumber([...sortByTime([...cues, next])]));
    setNotice(null);
  };

  const deleteCue = (id: number) => setCueList(renumber(cues.filter((c) => c.id !== id)));

  const splitCueAtMid = (cue: Cue) => {
    const mid = cue.start + (cue.end - cue.start) / 2;
    const next = splitCue(cues, cue.id, mid);
    if (next.length !== cues.length) {
      setCueList(renumber(next));
    } else {
      setNotice("Could not split — the cue is too short.");
    }
  };

  const runValidate = () => {
    if (issues.length === 0) setNotice("No timing problems found.");
    else setNotice(`${issues.length} issue(s) listed in the validation panel.`);
  };

  const doExport = (target: SubFormat) => {
    if (cues.length === 0) {
      setNotice("Nothing to export — import or add cues first.");
      return;
    }
    const base = (sourceName || "subtitles").replace(/\.(srt|vtt)$/i, "");
    download(`${base}.${target}`, serialize(cues, target), "text/plain;charset=utf-8");
    setNotice(`Exported ${cues.length} cues as ${target.toUpperCase()}.`);
  };

  const onVideoFile = async (file: File) => {
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    setVideoUrl(URL.createObjectURL(file));
    setActiveText(null);
    setNotice(`Previewing over ${file.name} — playback stays on your device.`);
  };

  const onTimeUpdate = () => {
    const v = videoRef.current;
    if (!v) return;
    setPlayhead(v.currentTime);
    const cue = cueAt(cues, v.currentTime);
    setActiveText(cue && cue.text.trim().length > 0 ? cue.text : null);
  };

  const fontSize = Math.max(10, Math.round((style.fontSize / 1080) * videoHeight));
  const posStyle =
    style.position === "top"
      ? { top: `${style.marginPct}%`, bottom: "auto" }
      : style.position === "middle"
        ? { top: "50%", transform: "translateY(-50%)" }
        : { bottom: `${style.marginPct}%`, top: "auto" };

  return (
    <div className="sub-app" data-testid="subtitle-studio">
      <div className="sub-toolbar">
        <button type="button" className="btn btn-primary btn-sm" onClick={() => subFileRef.current?.click()}>
          <Upload size={14} /> Import SRT/VTT
        </button>
        <input
          ref={subFileRef}
          type="file"
          accept=".srt,.vtt,text/plain"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void onImportFile(f);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => loadText(SAMPLE, "sample.srt")}
        >
          <FileText size={14} /> Load sample
        </button>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => loadText(SAMPLE_AR, "sample-ar.srt")}
          title="Arabic sample — cues switch to right-to-left automatically"
        >
          <FileText size={14} /> Arabic sample
        </button>
        <span className="spacer" />
        <button type="button" className="btn btn-sm" onClick={addCue} disabled={false}>
          <Plus size={14} /> Add cue
        </button>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => setCueList(shift(cues, -0.1))}
          title="Shift all cues 100 ms earlier"
        >
          <ArrowUp size={14} /> −0.1s
        </button>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => setCueList(shift(cues, 0.1))}
          title="Shift all cues 100 ms later"
        >
          <ArrowDown size={14} /> +0.1s
        </button>
        <label className="sub-rescale">
          Rescale
          <input
            type="number"
            step={0.01}
            defaultValue={1}
            onBlur={(e) => {
              const f = Number(e.target.value);
              if (Number.isFinite(f) && f > 0 && f !== 1) {
                setCueList(rescale(cues, f));
                setNotice(`Rescaled timings by ×${f}.`);
              }
            }}
          />
        </label>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => {
            setCueList(mergeCues(cues));
            setNotice("Merged touching/overlapping cues.");
          }}
          title="Merge adjacent cues"
        >
          Merge
        </button>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => setCueList(renumber(sortByTime(cues)))}
          title="Sort by start time and renumber"
        >
          Sort
        </button>
        <button type="button" className="btn btn-sm" onClick={runValidate}>
          Validate
        </button>
        <button type="button" className="btn btn-sm" onClick={() => doExport("srt")}>
          <Download size={14} /> SRT
        </button>
        <button type="button" className="btn btn-sm" onClick={() => doExport("vtt")}>
          <Download size={14} /> VTT
        </button>
      </div>

      {notice && (
        <div className="notice notice-ok" role="status">
          {notice}
        </div>
      )}

      <div className="sub-body">
        <div className="sub-list card">
          <div className="sub-list-head">
            <strong>{sourceName || "No file loaded"}</strong>
            <span className="small muted">
              {cues.length} cue{cues.length === 1 ? "" : "s"} · editing {format.toUpperCase()}
            </span>
          </div>

          {cues.length === 0 && (
            <div className="empty">
              <p className="muted">Import an .srt / .vtt file or load the sample.</p>
              <p className="small muted">Everything is parsed and stored locally.</p>
            </div>
          )}

          <div className="sub-rows">
            {cues.map((cue, i) => (
              <div key={cue.id} className="sub-row">
                <span className="sub-idx mono">{i + 1}</span>
                <input
                  className="sub-time mono"
                  key={`s-${cue.id}-${cue.start}`}
                  defaultValue={formatTimestamp(cue.start)}
                  aria-label={`Cue ${i + 1} start`}
                  onBlur={(e) => nudgeCueTime(cue.id, "start", e.target.value)}
                />
                <span className="sub-arrow">→</span>
                <input
                  className="sub-time mono"
                  key={`e-${cue.id}-${cue.end}`}
                  defaultValue={formatTimestamp(cue.end)}
                  aria-label={`Cue ${i + 1} end`}
                  onBlur={(e) => nudgeCueTime(cue.id, "end", e.target.value)}
                />
                <textarea
                  className="sub-text"
                  rows={2}
                  value={cue.text}
                  dir={detectDirection(cue.text)}
                  aria-label={`Cue ${i + 1} text`}
                  onChange={(e) => updateCue(cue.id, { text: e.target.value })}
                />
                <div className="sub-row-actions">
                  <button
                    type="button"
                    className="ed-lane-btn"
                    title="Split this cue in half"
                    onClick={() => splitCueAtMid(cue)}
                  >
                    <Scissors size={13} />
                  </button>
                  <button
                    type="button"
                    className="ed-lane-btn"
                    title="Delete cue"
                    onClick={() => deleteCue(cue.id)}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="sub-side">
          <div className="card sub-preview">
            <div className="sub-side-head">
              <strong>Preview</strong>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => videoFileRef.current?.click()}
              >
                <Video size={14} /> Open video
              </button>
              <input
                ref={videoFileRef}
                type="file"
                accept="video/*"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void onVideoFile(f);
                  e.target.value = "";
                }}
              />
            </div>
            {videoUrl ? (
              <div className="sub-video-wrap">
                <video
                  ref={videoRef}
                  src={videoUrl}
                  controls
                  className="sub-video"
                  onTimeUpdate={onTimeUpdate}
                  onLoadedMetadata={(e) => {
                    const h = e.currentTarget.videoHeight;
                    if (h > 0) setVideoHeight(h);
                  }}
                />
                <div className="sub-overlay" style={{ ...posStyle, pointerEvents: "none" }}>
                  {activeText && (
                    <span
                      className="sub-overlay-text"
                      dir={detectDirection(activeText)}
                      style={{
                        fontFamily: style.fontFamily,
                        fontSize,
                        color: style.color,
                        background: style.background,
                        fontWeight: style.bold ? 700 : 400,
                        fontStyle: style.italic ? "italic" : "normal",
                        WebkitTextStroke: style.outline > 0 ? `${style.outline}px ${style.outlineColor}` : undefined,
                        paintOrder: "stroke fill",
                      }}
                    >
                      {activeText}
                    </span>
                  )}
                </div>
                <div className="sub-video-time mono small">{formatTimestamp(playhead)}</div>
              </div>
            ) : (
              <div className="empty small muted">
                Open a local video to watch cues live. No upload — the file never leaves this device.
              </div>
            )}
          </div>

          <div className="card sub-style">
            <strong>Style (preview)</strong>
            <label className="ed-row">
              <span>Font</span>
              <input
                type="text"
                value={style.fontFamily}
                onChange={(e) => setStyle({ ...style, fontFamily: e.target.value })}
              />
            </label>
            <label className="ed-row">
              <span>Size @1080p</span>
              <input
                type="number"
                min={12}
                max={120}
                value={style.fontSize}
                onChange={(e) => setStyle({ ...style, fontSize: Number(e.target.value) || 42 })}
              />
            </label>
            <label className="ed-row">
              <span>Color</span>
              <input
                type="color"
                value={style.color}
                onChange={(e) => setStyle({ ...style, color: e.target.value })}
              />
            </label>
            <label className="ed-row">
              <span>Outline</span>
              <input
                type="number"
                min={0}
                max={10}
                value={style.outline}
                onChange={(e) => setStyle({ ...style, outline: Number(e.target.value) || 0 })}
              />
            </label>
            <label className="ed-row">
              <span>Position</span>
              <select
                value={style.position}
                onChange={(e) =>
                  setStyle({ ...style, position: e.target.value as SubtitleStyle["position"] })
                }
              >
                <option value="bottom">Bottom</option>
                <option value="middle">Middle</option>
                <option value="top">Top</option>
              </select>
            </label>
            <label className="ed-row">
              <span>Bold</span>
              <input
                type="checkbox"
                checked={style.bold}
                onChange={(e) => setStyle({ ...style, bold: e.target.checked })}
              />
            </label>
            <p className="small muted">
              Style applies to the live preview. Burn-in export ships with the FFmpeg backend.
            </p>
          </div>

          <div className={`card sub-validation${issues.length > 0 ? " sub-bad" : ""}`}>
            <strong>Validation</strong>
            {issues.length === 0 ? (
              <p className="small muted">{cues.length > 0 ? "No problems found." : "—"}</p>
            ) : (
              <ul className="sub-issues">
                {issues.slice(0, 12).map((iss, i) => (
                  <li key={i} className="small">
                    <button
                      type="button"
                      className="linkish"
                      onClick={() => {
                        const cue = cues.find((c) => c.id === iss.index);
                        if (cue && videoRef.current) {
                          videoRef.current.currentTime = cue.start;
                        }
                      }}
                    >
                      cue #{iss.index}
                    </button>
                    : {iss.message}
                  </li>
                ))}
                {issues.length > 12 && <li className="small muted">…and {issues.length - 12} more</li>}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

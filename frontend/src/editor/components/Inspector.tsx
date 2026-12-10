/**
 * Right-hand inspector: project settings when nothing is selected, full clip
 * properties (timing, speed, transform, filters, transitions, text style)
 * when a clip is selected. Every edit goes through `onCommit` so undo works.
 */

import { Copy, Scissors, Trash2, Crosshair } from "lucide-react";
import type { MediaAsset, Project, Selection } from "../model/types";
import { CANVAS_SIZES, FPS_OPTIONS, clampCrop } from "../model/defaults";
import { FILTER_PRESETS, formatTimecode } from "../model/timeline";
import { duplicateClip, removeClip, setSpeed, splitClipAt, updateClip } from "../model/ops";

export interface InspectorProps {
  project: Project;
  assets: MediaAsset[];
  selection: Selection | null;
  playhead: number;
  offlineIds: ReadonlySet<string>;
  onCommit: (next: Project, coalesceKey?: string) => void;
  onSelect: (sel: Selection | null) => void;
  onSeek: (t: number) => void;
  onNotice: (msg: string) => void;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="ed-row">
      <span>{label}</span>
      {children}
    </label>
  );
}

function Num({
  value,
  onChange,
  step = 0.1,
  min,
  max,
  suffix,
}: {
  value: number;
  onChange: (v: number) => void;
  step?: number;
  min?: number;
  max?: number;
  suffix?: string;
}) {
  return (
    <span className="ed-num">
      <input
        type="number"
        value={Number.isFinite(value) ? Number(value.toFixed(4)) : 0}
        step={step}
        min={min}
        max={max}
        onChange={(e) => {
          const v = Number(e.target.value);
          if (Number.isFinite(v)) onChange(v);
        }}
      />
      {suffix && <span className="small muted">{suffix}</span>}
    </span>
  );
}

function Slider({
  value,
  onChange,
  min = 0,
  max = 1,
  step = 0.01,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
}) {
  return (
    <input
      type="range"
      value={value}
      min={min}
      max={max}
      step={step}
      onChange={(e) => onChange(Number(e.target.value))}
    />
  );
}

export function Inspector({
  project,
  assets,
  selection,
  playhead,
  offlineIds,
  onCommit,
  onSelect,
  onSeek,
  onNotice,
}: InspectorProps) {
  const loc = selection
    ? project.tracks
        .map((track) => ({ track, clip: track.clips.find((c) => c.id === selection.clipId) }))
        .find((e) => e.clip)
    : undefined;
  const track = loc?.track;
  const clip = loc?.clip;
  const asset = clip ? assets.find((a) => a.id === clip.assetId) : undefined;

  if (!clip || !track) {
    const totalClips = project.tracks.reduce((n, t) => n + t.clips.length, 0);
    return (
      <div className="ed-inspector" data-testid="ed-inspector">
        <h3>Project</h3>
        <Row label="Name">
          <input
            type="text"
            value={project.name}
            onChange={(e) => onCommit({ ...project, name: e.target.value }, "ed-proj-name")}
          />
        </Row>
        <Row label="Canvas">
          <select
            value={`${project.canvasSize.width}x${project.canvasSize.height}`}
            onChange={(e) => {
              const [w, h] = e.target.value.split("x").map(Number);
              onCommit({ ...project, canvasSize: { width: w, height: h } }, "ed-proj-canvas");
            }}
          >
            {CANVAS_SIZES.map((s) => (
              <option key={s.label} value={`${s.width}x${s.height}`}>
                {s.label}
              </option>
            ))}
            {!CANVAS_SIZES.some(
              (s) => s.width === project.canvasSize.width && s.height === project.canvasSize.height,
            ) && (
              <option value={`${project.canvasSize.width}x${project.canvasSize.height}`}>
                Custom · {project.canvasSize.width}×{project.canvasSize.height}
              </option>
            )}
          </select>
        </Row>
        <Row label="Frame rate">
          <select
            value={project.fps}
            onChange={(e) => onCommit({ ...project, fps: Number(e.target.value) }, "ed-proj-fps")}
          >
            {FPS_OPTIONS.map((f) => (
              <option key={f} value={f}>
                {f} fps
              </option>
            ))}
          </select>
        </Row>
        <div className="ed-stats">
          <span className="stat">
            <strong>{totalClips}</strong>
            <span className="small muted">clips</span>
          </span>
          <span className="stat">
            <strong>{project.tracks.length}</strong>
            <span className="small muted">tracks</span>
          </span>
          <span className="stat">
            <strong>{assets.filter((a) => a.mimeType !== "text/kaleido").length}</strong>
            <span className="small muted">media</span>
          </span>
        </div>
        <div className="notice notice-info">
          Select a clip on the timeline to edit its properties. Shortcuts:{" "}
          <span className="kbd">Space</span> play · <span className="kbd">S</span> split ·{" "}
          <span className="kbd">Del</span> delete · <span className="kbd">Ctrl+Z</span> undo ·{" "}
          <span className="kbd">Ctrl+D</span> duplicate.
        </div>
      </div>
    );
  }

  const patch = (p: Parameters<typeof updateClip>[2], key: string) =>
    onCommit(updateClip(project, clip.id, p), `ed-clip:${clip.id}:${key}`);
  const maxSource = asset && asset.duration > 0 ? asset.duration : undefined;
  const offline = asset
    ? (!asset.url && asset.mimeType !== "text/kaleido") || offlineIds.has(asset.id)
    : true;

  return (
    <div className="ed-inspector" data-testid="ed-inspector">
      <div className="ed-insp-head">
        <h3>Clip</h3>
        <span className="chip">{track.kind}</span>
        {offline && <span className="pill pill-warn">offline</span>}
      </div>
      <div className="small muted ed-insp-asset" title={asset?.name}>
        {asset?.name ?? "missing asset"}
      </div>

      <h4>Timing</h4>
      <Row label="Start">
        <Num value={clip.start} onChange={(v) => patch({ start: v }, "start")} suffix="s" />
      </Row>
      <Row label="Duration">
        <Num value={clip.duration} onChange={(v) => patch({ duration: v }, "dur")} suffix="s" />
      </Row>
      <Row label="Source in">
        <Num value={clip.inPoint} onChange={(v) => patch({ inPoint: v }, "in")} suffix="s" />
      </Row>
      <Row label="Speed">
        <select
          value={String(clip.speed)}
          onChange={(e) =>
            onCommit(
              setSpeed(project, clip.id, Number(e.target.value), { maxSourceDuration: maxSource }),
              `ed-clip:${clip.id}:speed`,
            )
          }
        >
          {[0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 4].map((s) => (
            <option key={s} value={s}>
              {s}×
            </option>
          ))}
        </select>
      </Row>
      <Row label="Volume">
        <Slider value={clip.volume} onChange={(v) => patch({ volume: v }, "vol")} />
      </Row>
      <Row label="Opacity">
        <Slider value={clip.opacity} onChange={(v) => patch({ opacity: v }, "op")} />
      </Row>

      <h4>Transform</h4>
      <div className="ed-grid2">
        <Row label="X %">
          <Num value={clip.transform.x} step={1} min={-100} max={100} onChange={(v) => patch({ transform: { x: v } }, "tx")} />
        </Row>
        <Row label="Y %">
          <Num value={clip.transform.y} step={1} min={-100} max={100} onChange={(v) => patch({ transform: { y: v } }, "ty")} />
        </Row>
        <Row label="Scale">
          <Num value={clip.transform.scale} step={0.05} min={0.05} max={8} onChange={(v) => patch({ transform: { scale: v } }, "scale")} />
        </Row>
        <Row label="Rotate °">
          <Num value={clip.transform.rotation} step={5} min={-360} max={360} onChange={(v) => patch({ transform: { rotation: v } }, "rot")} />
        </Row>
      </div>

      {asset && asset.mimeType !== "text/kaleido" && (
        <>
          <h4>Crop</h4>
          <div className="ed-grid2">
            <Row label="Left %">
              <Num
                value={Math.round((clip.crop?.x ?? 0) * 100)}
                step={1}
                min={0}
                max={97}
                onChange={(v) =>
                  patch(
                    {
                      crop: clampCrop({
                        x: v / 100,
                        y: clip.crop?.y ?? 0,
                        w: Math.min(clip.crop?.w ?? 1, 1 - v / 100),
                        h: clip.crop?.h ?? 1,
                      }),
                    },
                    "crop",
                  )
                }
              />
            </Row>
            <Row label="Top %">
              <Num
                value={Math.round((clip.crop?.y ?? 0) * 100)}
                step={1}
                min={0}
                max={97}
                onChange={(v) =>
                  patch(
                    {
                      crop: clampCrop({
                        x: clip.crop?.x ?? 0,
                        y: v / 100,
                        w: clip.crop?.w ?? 1,
                        h: Math.min(clip.crop?.h ?? 1, 1 - v / 100),
                      }),
                    },
                    "crop",
                  )
                }
              />
            </Row>
            <Row label="Width %">
              <Num
                value={Math.round((clip.crop?.w ?? 1) * 100)}
                step={1}
                min={2}
                max={100}
                onChange={(v) =>
                  patch(
                    {
                      crop: clampCrop({
                        x: clip.crop?.x ?? 0,
                        y: clip.crop?.y ?? 0,
                        w: v / 100,
                        h: clip.crop?.h ?? 1,
                      }),
                    },
                    "crop",
                  )
                }
              />
            </Row>
            <Row label="Height %">
              <Num
                value={Math.round((clip.crop?.h ?? 1) * 100)}
                step={1}
                min={2}
                max={100}
                onChange={(v) =>
                  patch(
                    {
                      crop: clampCrop({
                        x: clip.crop?.x ?? 0,
                        y: clip.crop?.y ?? 0,
                        w: clip.crop?.w ?? 1,
                        h: v / 100,
                      }),
                    },
                    "crop",
                  )
                }
              />
            </Row>
          </div>
          <div className="ed-actions">
            <button
              type="button"
              className="btn btn-sm"
              disabled={!clip.crop}
              onClick={() => patch({ crop: null }, "crop-reset")}
            >
              Reset crop
            </button>
          </div>
        </>
      )}

      <h4>Filters</h4>
      <div className="ed-chips">
        {FILTER_PRESETS.map((f) => {
          const on = clip.filters.includes(f.id);
          return (
            <button
              key={f.id}
              type="button"
              className={`chip${on ? " chip-on" : ""}`}
              onClick={() =>
                patch(
                  { filters: on ? clip.filters.filter((x) => x !== f.id) : [...clip.filters, f.id] },
                  `filter:${f.id}`,
                )
              }
            >
              {f.label}
            </button>
          );
        })}
        {clip.filters.length === 0 && <span className="small muted">None applied</span>}
      </div>

      <h4>Transitions</h4>
      <div className="ed-grid2">
        <Row label="In">
          <select
            value={clip.transitionIn.type}
            onChange={(e) =>
              patch({ transitionIn: { ...clip.transitionIn, type: e.target.value as "none" | "fade" } }, "tin")
            }
          >
            <option value="none">None</option>
            <option value="fade">Fade</option>
          </select>
        </Row>
        <Row label="In len">
          <Num
            value={clip.transitionIn.duration}
            min={0}
            max={5}
            onChange={(v) => patch({ transitionIn: { ...clip.transitionIn, duration: v } }, "tind")}
            suffix="s"
          />
        </Row>
        <Row label="Out">
          <select
            value={clip.transitionOut.type}
            onChange={(e) =>
              patch({ transitionOut: { ...clip.transitionOut, type: e.target.value as "none" | "fade" } }, "tout")
            }
          >
            <option value="none">None</option>
            <option value="fade">Fade</option>
          </select>
        </Row>
        <Row label="Out len">
          <Num
            value={clip.transitionOut.duration}
            min={0}
            max={5}
            onChange={(v) => patch({ transitionOut: { ...clip.transitionOut, duration: v } }, "toutd")}
            suffix="s"
          />
        </Row>
      </div>

      {clip.text && (
        <>
          <h4>Text</h4>
          <Row label="Content">
            <textarea
              rows={3}
              value={clip.text.value}
              onChange={(e) => patch({ text: { value: e.target.value } }, "text")}
            />
          </Row>
          <div className="ed-grid2">
            <Row label="Font">
              <input
                type="text"
                value={clip.text.style.fontFamily}
                onChange={(e) => patch({ text: { style: { fontFamily: e.target.value } } }, "font")}
              />
            </Row>
            <Row label="Size %">
              <Num
                value={clip.text.style.fontSize}
                min={1}
                max={40}
                onChange={(v) => patch({ text: { style: { fontSize: v } } }, "fsize")}
              />
            </Row>
            <Row label="Color">
              <input
                type="color"
                value={clip.text.style.color}
                onChange={(e) => patch({ text: { style: { color: e.target.value } } }, "tcolor")}
              />
            </Row>
            <Row label="Align">
              <select
                value={clip.text.style.align}
                onChange={(e) =>
                  patch(
                    { text: { style: { align: e.target.value as "left" | "center" | "right" } } },
                    "align",
                  )
                }
              >
                <option value="left">Left</option>
                <option value="center">Center</option>
                <option value="right">Right</option>
              </select>
            </Row>
            <Row label="Stroke">
              <Num
                value={clip.text.style.strokeWidth}
                min={0}
                max={20}
                onChange={(v) => patch({ text: { style: { strokeWidth: v } } }, "sw")}
              />
            </Row>
            <Row label="Stroke color">
              <input
                type="color"
                value={clip.text.style.strokeColor}
                onChange={(e) => patch({ text: { style: { strokeColor: e.target.value } } }, "scolor")}
              />
            </Row>
            <Row label="BG opacity">
              <Slider
                value={clip.text.style.backgroundOpacity}
                onChange={(v) => patch({ text: { style: { backgroundOpacity: v } } }, "bgop")}
              />
            </Row>
            <Row label="BG color">
              <input
                type="color"
                value={clip.text.style.backgroundColor}
                onChange={(e) => patch({ text: { style: { backgroundColor: e.target.value } } }, "bgc")}
              />
            </Row>
          </div>
          <div className="ed-grid2">
            <button
              type="button"
              className={`chip${clip.text.style.bold ? " chip-on" : ""}`}
              onClick={() => patch({ text: { style: { bold: !clip.text?.style.bold } } }, "bold")}
            >
              Bold
            </button>
            <button
              type="button"
              className={`chip${clip.text.style.italic ? " chip-on" : ""}`}
              onClick={() => patch({ text: { style: { italic: !clip.text?.style.italic } } }, "italic")}
            >
              Italic
            </button>
          </div>
        </>
      )}

      <h4>Actions</h4>
      <div className="ed-actions">
        <button
          type="button"
          className="btn btn-sm"
          title="Split at playhead (S)"
          onClick={() => {
            const res = splitClipAt(project, playhead, clip.id);
            if (res) onCommit(res.project, "ed-split");
            else onNotice("Nothing to split — move the playhead inside the clip.");
          }}
        >
          <Scissors size={14} /> Split
        </button>
        <button
          type="button"
          className="btn btn-sm"
          title="Duplicate (Ctrl+D)"
          onClick={() => {
            const res = duplicateClip(project, clip.id);
            if (res) {
              onCommit(res.project, "ed-dup");
              onSelect({ trackId: track.id, clipId: res.newClipId });
            }
          }}
        >
          <Copy size={14} /> Duplicate
        </button>
        <button
          type="button"
          className="btn btn-sm"
          title="Move playhead to clip start"
          onClick={() => onSeek(clip.start)}
        >
          <Crosshair size={14} /> Go to
        </button>
        <button
          type="button"
          className="btn btn-sm"
          title="Delete (Del)"
          onClick={() => {
            onCommit(removeClip(project, clip.id), "ed-del");
            onSelect(null);
          }}
        >
          <Trash2 size={14} /> Delete
        </button>
      </div>
      <div className="small muted">
        {formatTimecode(clip.start)} → {formatTimecode(clip.start + clip.duration)}
        {asset && asset.duration > 0 && <> · source {formatTimecode(asset.duration)}</>}
      </div>
    </div>
  );
}

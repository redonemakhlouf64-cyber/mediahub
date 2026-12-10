/**
 * Multi-track timeline: ruler + lanes with drag-move, edge-trim, snapping,
 * playhead scrubbing and pointer-anchored zoom. All mutation goes through
 * the pure ops in `../model/ops`; a whole gesture coalesces into a single
 * undo step via `coalesceKey`.
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Volume2,
  VolumeX,
  Trash2,
  ZoomIn,
  ZoomOut,
  Scissors,
} from "lucide-react";
import type { MediaAsset, Project, Selection, Track } from "../model/types";
import { trackColor } from "../model/defaults";
import { formatTimecode, projectDuration } from "../model/timeline";
import { moveClip, trimClip, removeTrack } from "../model/ops";
import { buildSnapTargets, snapMove, clipEdgesOf, gridStepForZoom } from "../model/snap";

const HEAD_W = 168;
const LANE_H = 58;
const RULER_H = 26;
const SNAP_PX = 8;

export interface TimelineProps {
  project: Project;
  assets: MediaAsset[];
  playhead: number;
  selection: Selection | null;
  pxPerSec: number;
  offlineIds: ReadonlySet<string>;
  onSeek: (t: number) => void;
  onSelect: (sel: Selection | null) => void;
  onCommit: (next: Project, coalesceKey?: string) => void;
  onSetZoom: (pxPerSec: number) => void;
  onSplitAtPlayhead: () => void;
}

type DragMode = "move" | "trim-start" | "trim-end" | "scrub";

interface DragState {
  mode: DragMode;
  base: Project;
  clipId?: string;
  grabClientX: number;
  origStart: number;
  origDuration: number;
}

export function Timeline({
  project,
  assets,
  playhead,
  selection,
  pxPerSec,
  offlineIds,
  onSeek,
  onSelect,
  onCommit,
  onSetZoom,
  onSplitAtPlayhead,
}: TimelineProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const [guide, setGuide] = useState<number | null>(null);
  const pendingZoom = useRef<{ t: number; clientX: number } | null>(null);

  const duration = projectDuration(project);
  const contentW = Math.max(duration + 8, 20) * pxPerSec;
  const byId = new Map(assets.map((a) => [a.id, a]));

  // ---- pointer-anchored wheel zoom (non-passive so preventDefault works) ----
  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const rect = node.getBoundingClientRect();
      const contentX = node.scrollLeft + (e.clientX - rect.left) - HEAD_W;
      pendingZoom.current = { t: Math.max(0, contentX) / pxPerSec, clientX: e.clientX };
      const factor = e.deltaY < 0 ? 1.25 : 0.8;
      onSetZoom(Math.min(400, Math.max(8, pxPerSec * factor)));
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => node.removeEventListener("wheel", onWheel);
  }, [pxPerSec, onSetZoom]);

  // After a zoom, keep the time under the pointer in place.
  useLayoutEffect(() => {
    const pz = pendingZoom.current;
    const node = scrollRef.current;
    if (!pz || !node) return;
    pendingZoom.current = null;
    const rect = node.getBoundingClientRect();
    node.scrollLeft = Math.max(0, pz.t * pxPerSec + HEAD_W - (pz.clientX - rect.left));
  }, [pxPerSec]);

  // ---- custom touch gestures: one-finger pan + two-finger pinch zoom ----
  // `.ed-tl-scroll` sets `touch-action: none`, so the browser never starts a
  // native scroll or page zoom over the timeline; we drive scrollLeft and
  // zoom ourselves from pointer events (mouse input is unaffected).
  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;
    const pts = new Map<number, { x: number; y: number }>();
    let pinchStartDist = 0;
    let pinchStartPps = 0;
    let pan: { x: number; scroll: number } | null = null;

    const anchorAt = (clientX: number) => {
      const rect = node.getBoundingClientRect();
      const contentX = node.scrollLeft + (clientX - rect.left) - HEAD_W;
      pendingZoom.current = { t: Math.max(0, contentX) / pxPerSec, clientX };
    };

    const onDown = (e: PointerEvent) => {
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) {
        // Second finger: start a pinch and abandon any clip drag in progress.
        const [a, b] = [...pts.values()];
        pinchStartDist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        pinchStartPps = pxPerSec;
        dragRef.current = null;
        setGuide(null);
        pan = null;
        node.setPointerCapture?.(e.pointerId);
        return;
      }
      if (pts.size > 2) return;
      const target = e.target as HTMLElement | null;
      // Pan only from empty space (not clips, handles, ruler or track buttons).
      if (target && !target.closest(".ed-clip, .ed-handle, .ed-ruler-body, .ed-lane-btn")) {
        pan = { x: e.clientX, scroll: node.scrollLeft };
        node.setPointerCapture?.(e.pointerId);
      }
    };

    const onMove = (e: PointerEvent) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size >= 2 && pinchStartDist > 0) {
        // A second pointer landing on a clip re-arms the clip drag AFTER our
        // capture handler, so keep abandoning it while pinching.
        dragRef.current = null;
        const [a, b] = [...pts.values()];
        const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        anchorAt((a.x + b.x) / 2);
        onSetZoom(Math.min(400, Math.max(8, pinchStartPps * (dist / pinchStartDist))));
        return;
      }
      if (pan && !dragRef.current) {
        node.scrollLeft = pan.scroll - (e.clientX - pan.x);
      }
    };

    const onUp = (e: PointerEvent) => {
      pts.delete(e.pointerId);
      if (pts.size < 2) {
        pinchStartDist = 0;
        if (node.hasPointerCapture?.(e.pointerId)) node.releasePointerCapture(e.pointerId);
      }
      if (pts.size === 0) pan = null;
    };

    node.addEventListener("pointerdown", onDown, true);
    node.addEventListener("pointermove", onMove, true);
    node.addEventListener("pointerup", onUp, true);
    node.addEventListener("pointercancel", onUp, true);
    return () => {
      node.removeEventListener("pointerdown", onDown, true);
      node.removeEventListener("pointermove", onMove, true);
      node.removeEventListener("pointerup", onUp, true);
      node.removeEventListener("pointercancel", onUp, true);
    };
  }, [pxPerSec, onSetZoom]);

  const timeAtClientX = useCallback(
    (clientX: number): number => {
      const node = canvasRef.current;
      if (!node) return 0;
      const rect = node.getBoundingClientRect();
      return Math.max(0, (clientX - rect.left - HEAD_W) / pxPerSec);
    },
    [pxPerSec],
  );

  const snapThreshold = SNAP_PX / pxPerSec;
  const snapTargetsFor = (excludeClipId?: string) =>
    buildSnapTargets({
      playhead,
      grid: gridStepForZoom(pxPerSec),
      clipEdges: clipEdgesOf(project.tracks, excludeClipId),
    });

  // ----------------------------- pointer handlers -----------------------------

  const beginDrag = (e: React.PointerEvent, mode: DragMode, clipId?: string) => {
    e.stopPropagation();
    if (mode !== "scrub") {
      const track = project.tracks.find((t) => t.clips.some((c) => c.id === clipId));
      if (track?.locked) return;
    }
    const clip = project.tracks.flatMap((t) => t.clips).find((c) => c.id === clipId);
    dragRef.current = {
      mode,
      base: project,
      clipId,
      grabClientX: e.clientX,
      origStart: clip?.start ?? 0,
      origDuration: clip?.duration ?? 0,
    };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    if (mode === "scrub") onSeek(timeAtClientX(e.clientX));
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;

    if (drag.mode === "scrub") {
      onSeek(timeAtClientX(e.clientX));
      return;
    }
    const dt = (e.clientX - drag.grabClientX) / pxPerSec;
    const clip = drag.base.tracks.flatMap((t) => t.clips).find((c) => c.id === drag.clipId);
    if (!clip) return;

    if (drag.mode === "move") {
      const rawStart = Math.max(0, drag.origStart + dt);
      const targets = snapTargetsFor(clip.id);
      const snapped = snapMove(rawStart, drag.origDuration, targets, snapThreshold);
      let toTrackId: string | undefined;
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const lane = el?.closest("[data-track-id]") as HTMLElement | null;
      const targetId = lane?.dataset.trackId;
      if (targetId && targetId !== undefined) {
        const target = drag.base.tracks.find((t) => t.id === targetId);
        const source = drag.base.tracks.find((t) => t.clips.some((c) => c.id === clip.id));
        if (target && source && target.kind === source.kind && !target.locked) {
          toTrackId = target.id;
        }
      }
      setGuide(snapped.snappedEdge ? snapped.start + (snapped.snappedEdge === "end" ? drag.origDuration : 0) : null);
      onCommit(
        moveClip(drag.base, clip.id, snapped.start, toTrackId ? { toTrackId } : {}),
        `ed-drag:${clip.id}`,
      );
      return;
    }

    const edge = drag.mode === "trim-start" ? "start" : "end";
    const asset = byId.get(clip.assetId);
    setGuide(null);
    onCommit(
      trimClip(drag.base, clip.id, edge, dt, {
        maxSourceDuration: asset && asset.duration > 0 ? asset.duration : undefined,
        minDuration: 1 / project.fps,
      }),
      `ed-drag:${clip.id}`,
    );
  };

  const endDrag = () => {
    dragRef.current = null;
    setGuide(null);
  };

  // --------------------------------- ruler ----------------------------------

  const step = gridStepForZoom(pxPerSec);
  const ticks: number[] = [];
  for (let t = 0; t <= contentW / pxPerSec + step; t += step) ticks.push(t);

  const labelFor = (t: number) => formatTimecode(t);

  // --------------------------------- clips ----------------------------------

  const renderClip = (track: Track, clip: Project["tracks"][0]["clips"][0]) => {
    const selected = selection?.clipId === clip.id;
    const asset = byId.get(clip.assetId);
    const label =
      clip.text?.value.trim().split("\n")[0] ||
      asset?.name ||
      (asset === undefined ? "missing media" : "clip");
    const left = clip.start * pxPerSec;
    const width = Math.max(4, clip.duration * pxPerSec);
    const offline = asset ? !asset.url && asset.mimeType !== "text/kaleido" || offlineIds.has(asset.id) : true;
    return (
      <div
        key={clip.id}
        className={`ed-clip${selected ? " ed-clip-sel" : ""}${offline ? " ed-clip-offline" : ""}`}
        data-testid={`ed-clip-${clip.id}`}
        style={{
          left,
          width,
          background: `color-mix(in srgb, ${trackColor(track.kind)} 34%, var(--bg-elev, #14161c))`,
        }}
        onPointerDown={(e) => {
          onSelect({ trackId: track.id, clipId: clip.id });
          beginDrag(e, "move", clip.id);
        }}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        title={`${label} — ${formatTimecode(clip.duration)}`}
      >
        <span className="ed-clip-label">{label}</span>
        {clip.speed !== 1 && <span className="ed-clip-badge">{clip.speed}×</span>}
        {clip.filters.length > 0 && <span className="ed-clip-badge">{clip.filters.length}ƒ</span>}
        <div
          className="ed-handle ed-handle-l"
          onPointerDown={(e) => {
            onSelect({ trackId: track.id, clipId: clip.id });
            beginDrag(e, "trim-start", clip.id);
          }}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        />
        <div
          className="ed-handle ed-handle-r"
          onPointerDown={(e) => {
            onSelect({ trackId: track.id, clipId: clip.id });
            beginDrag(e, "trim-end", clip.id);
          }}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        />
      </div>
    );
  };

  // --------------------------------- header ---------------------------------

  const toggle = (track: Track, key: "muted" | "locked" | "visible") =>
    onCommit(
      { ...project, tracks: project.tracks.map((t) => (t.id === track.id ? { ...t, [key]: !t[key] } : t)) },
      `ed-track:${track.id}:${key}`,
    );

  return (
    <div className="ed-timeline" data-testid="ed-timeline">
      <div className="ed-tl-toolbar">
        <button type="button" className="btn btn-sm" onClick={onSplitAtPlayhead} title="Split at playhead (S)">
          <Scissors size={14} /> Split
        </button>
        <span className="spacer" />
        <span className="small muted mono">
          {ticks.length > 0 ? `${step}s grid` : ""} · {duration.toFixed(1)}s total
        </span>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => onSetZoom(Math.max(8, pxPerSec / 1.4))}
          title="Zoom out"
        >
          <ZoomOut size={14} />
        </button>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => onSetZoom(Math.min(400, pxPerSec * 1.4))}
          title="Zoom in"
        >
          <ZoomIn size={14} />
        </button>
      </div>

      <div className="ed-tl-scroll" ref={scrollRef}>
        <div
          className="ed-tl-canvas"
          ref={canvasRef}
          style={{ width: HEAD_W + contentW }}
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) onSelect(null);
          }}
        >
          {/* ruler */}
          <div className="ed-ruler" style={{ height: RULER_H }}>
            <div className="ed-corner">
              <Scissors size={12} style={{ opacity: 0.6 }} />
            </div>
            <div
              className="ed-ruler-body"
              style={{ width: contentW }}
              onPointerDown={(e) => {
                onSelect(null);
                beginDrag(e, "scrub");
              }}
              onPointerMove={onPointerMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
            >
              {ticks.map((t) => (
                <div key={t} className="ed-tick" style={{ left: t * pxPerSec }}>
                  <span>{labelFor(t)}</span>
                </div>
              ))}
            </div>
          </div>

          {/* lanes */}
          {project.tracks.map((track) => (
            <div
              key={track.id}
              className="ed-lane"
              data-track-id={track.id}
              data-kind={track.kind}
              style={{ height: LANE_H }}
              onPointerDown={(e) => {
                if (e.target === e.currentTarget || (e.target as HTMLElement).classList.contains("ed-lane-body")) {
                  onSelect(null);
                }
              }}
            >
              <div className="ed-lane-head" style={{ width: HEAD_W }}>
                <span className="ed-lane-dot" style={{ background: trackColor(track.kind) }} />
                <div className="ed-lane-meta">
                  <span className="ed-lane-name" title={track.name}>
                    {track.name}
                  </span>
                  <span className="small muted">{track.clips.length} clip{track.clips.length === 1 ? "" : "s"}</span>
                </div>
                <div className="ed-lane-tools">
                  <button
                    type="button"
                    className="ed-lane-btn"
                    title={track.visible ? "Hide track" : "Show track"}
                    onClick={() => toggle(track, "visible")}
                  >
                    {track.visible ? <Eye size={13} /> : <EyeOff size={13} />}
                  </button>
                  <button
                    type="button"
                    className="ed-lane-btn"
                    title={track.muted ? "Unmute track" : "Mute track"}
                    onClick={() => toggle(track, "muted")}
                  >
                    {track.muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
                  </button>
                  <button
                    type="button"
                    className="ed-lane-btn"
                    title={track.locked ? "Unlock track" : "Lock track"}
                    onClick={() => toggle(track, "locked")}
                  >
                    {track.locked ? <Lock size={13} /> : <Unlock size={13} />}
                  </button>
                  <button
                    type="button"
                    className="ed-lane-btn"
                    title="Delete track"
                    disabled={project.tracks.length <= 1}
                    onClick={() => onCommit(removeTrack(project, track.id), "ed-del-track")}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
              <div className="ed-lane-body" style={{ width: contentW }}>
                {track.locked && <div className="ed-lane-locked" />}
                {track.clips.map((clip) => renderClip(track, clip))}
              </div>
            </div>
          ))}

          {/* playhead + snap guide */}
          <div className="ed-playhead" style={{ left: HEAD_W + playhead * pxPerSec }} />
          {guide !== null && (
            <div className="ed-snap-guide" style={{ left: HEAD_W + guide * pxPerSec }} />
          )}
        </div>
      </div>
    </div>
  );
}

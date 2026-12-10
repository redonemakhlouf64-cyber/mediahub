/**
 * Preview monitor: composites the active frame with DOM layers (video/image/
 * text/overlay) and keeps every media element synchronised to the playhead.
 * The layout math is shared with the WebM exporter via `../render.ts`.
 */

import { useEffect, useRef, useState } from "react";
import { Pause, Play, SkipBack, ChevronLeft, ChevronRight } from "lucide-react";
import type { Clip, MediaAsset, Project, Track } from "../model/types";
import {
  clipOpacityAt,
  filtersToCss,
  formatFrames,
  frameAt,
  projectDuration,
  sourceTimeAt,
  formatTimecode,
} from "../model/timeline";
import { mediaLayerStyle, textBlock } from "../render";

export interface PreviewProps {
  project: Project;
  assets: MediaAsset[];
  playhead: number;
  playing: boolean;
  offlineIds: ReadonlySet<string>;
  onTogglePlay: () => void;
  onSeek: (t: number) => void;
  onAssetError: (assetId: string) => void;
}

function useElementWidth(): [(node: HTMLDivElement | null) => void, number] {
  const [width, setWidth] = useState(0);
  const observer = useRef<ResizeObserver | null>(null);
  const measure = useRef<(() => void) | null>(null);
  const onResize = useRef(() => measure.current?.());
  const setNode = (n: HTMLDivElement | null) => {
    if (observer.current) {
      observer.current.disconnect();
      observer.current = null;
    }
    measure.current = null;
    if (n) {
      const fn = () => setWidth(n.getBoundingClientRect().width);
      measure.current = fn;
      if (typeof ResizeObserver !== "undefined") {
        observer.current = new ResizeObserver((entries) => {
          setWidth(entries[0]?.contentRect.width ?? 0);
        });
        observer.current.observe(n);
      }
      fn();
    }
  };
  useEffect(() => {
    window.addEventListener("resize", onResize.current);
    return () => {
      window.removeEventListener("resize", onResize.current);
      observer.current?.disconnect();
    };
  }, []);
  return [setNode, width];
}

function isOffline(asset: MediaAsset | undefined, offlineIds: ReadonlySet<string>): boolean {
  if (!asset) return true;
  if (asset.mimeType === "text/kaleido") return false;
  return !asset.url || offlineIds.has(asset.id);
}

export function Preview({
  project,
  assets,
  playhead,
  playing,
  offlineIds,
  onTogglePlay,
  onSeek,
  onAssetError,
}: PreviewProps) {
  const [frameRef, containerWidth] = useElementWidth();
  const mediaRefs = useRef(new Map<string, HTMLMediaElement>());
  const byId = useRef(new Map<string, MediaAsset>());
  byId.current = new Map(assets.map((a) => [a.id, a]));

  const duration = projectDuration(project);
  const { width: cw, height: ch } = project.canvasSize;
  const ar = cw / Math.max(1, ch);
  const maxH = Math.max(160, Math.min(430, window.innerHeight * 0.46));
  const stageW = Math.max(120, Math.min(containerWidth || 640, maxH * ar));
  const stageH = stageW / ar;

  const frame = frameAt(project, playhead);

  // Keep every mounted media element synced to the playhead.
  useEffect(() => {
    const active = new Map<string, { clip: Clip; track: Track }>();
    for (const entry of frame.audio) active.set(entry.clip.id, entry);
    if (frame.main) active.set(frame.main.clip.id, frame.main);
    for (const entry of frame.lowerVideos) active.set(entry.clip.id, entry);

    for (const [id, el] of mediaRefs.current) {
      const entry = active.get(id);
      if (!entry) {
        if (!el.paused) el.pause();
        continue;
      }
      const { clip, track } = entry;
      const target = sourceTimeAt(clip, playhead);
      const tolerance = playing ? 0.3 : 1 / (project.fps * 2);
      if (Number.isFinite(target) && Math.abs(el.currentTime - target) > tolerance) {
        try {
          el.currentTime = target;
        } catch {
          /* seek race while loading — the next tick corrects it */
        }
      }
      el.playbackRate = Math.min(2, Math.max(0.0625, clip.speed));
      el.volume = track.muted ? 0 : clip.volume;
      if (playing && el.paused) void el.play().catch(() => undefined);
      if (!playing && !el.paused) el.pause();
    }
  }, [playhead, playing, project, frame]);

  const registerEl = (id: string) => (el: HTMLMediaElement | null) => {
    if (el) mediaRefs.current.set(id, el);
    else mediaRefs.current.delete(id);
  };

  const renderMediaLayer = (entry: { track: Track; clip: Clip }, zIndex: number) => {
    const { clip } = entry;
    const asset = byId.current.get(clip.assetId);
    const opacity = clipOpacityAt(clip, playhead);
    const filter = filtersToCss(clip.filters);
    const style = asset ? mediaLayerStyle(asset, clip, project.canvasSize, opacity, filter) : undefined;

    if (!asset || isOffline(asset, offlineIds)) {
      return (
        <div
          key={clip.id}
          className="ed-offline"
          style={{ ...style, zIndex }}
          data-testid="ed-offline-layer"
        >
          <span>media offline</span>
          <small>{asset?.name ?? "missing asset"}</small>
        </div>
      );
    }
    if (asset.kind === "video") {
      return (
        <video
          key={clip.id}
          ref={registerEl(clip.id)}
          src={asset.url}
          className="ed-media"
          style={{ ...style, zIndex }}
          playsInline
          preload="auto"
          onError={() => onAssetError(asset.id)}
        />
      );
    }
    if (asset.kind === "audio") {
      return (
        <audio
          key={clip.id}
          ref={registerEl(clip.id)}
          src={asset.url}
          preload="auto"
          onError={() => onAssetError(asset.id)}
        />
      );
    }
    return (
      <img
        key={clip.id}
        src={asset.url}
        alt={asset.name}
        className="ed-media"
        style={{ ...style, zIndex }}
        onError={() => onAssetError(asset.id)}
      />
    );
  };

  const renderTextLayer = (entry: { track: Track; clip: Clip }, zIndex: number) => {
    const { clip } = entry;
    const block = textBlock(clip, project.canvasSize);
    const style = block.style;
    const tx = block.align === "center" ? "-50%" : block.align === "right" ? "-100%" : "0%";
    const plate =
      style.backgroundOpacity > 0
        ? hexToRgba(style.backgroundColor, style.backgroundOpacity)
        : "transparent";
    return (
      <div
        key={clip.id}
        className="ed-text-layer"
        data-testid="ed-text-layer"
        style={{
          position: "absolute",
          left: block.x,
          top: block.firstLineCenterY - block.lineH / 2,
          transform: `translateX(${tx})`,
          display: "flex",
          flexDirection: "column",
          alignItems:
            block.align === "left" ? "flex-start" : block.align === "right" ? "flex-end" : "center",
          font: block.font,
          color: style.color,
          opacity: clipOpacityAt(clip, playhead),
          zIndex,
        }}
      >
        {block.lines.map((line, i) => (
          <span
            key={i}
            style={{
              lineHeight: `${block.lineH}px`,
              whiteSpace: "pre",
              padding: `0 ${block.platePadX}px`,
              background: plate,
              color: style.color,
              WebkitTextStroke:
                style.strokeWidth > 0 ? `${style.strokeWidth}px ${style.strokeColor}` : undefined,
              paintOrder: "stroke fill",
            }}
          >
            {line.length > 0 ? line : "\u00A0"}
          </span>
        ))}
      </div>
    );
  };

  // Composite order: lower videos < main < overlays < texts (index 0 on top).
  const layers: React.ReactNode[] = [];
  frame.lowerVideos.forEach((entry, i) => layers.push(renderMediaLayer(entry, 10 + i)));
  if (frame.main) layers.push(renderMediaLayer(frame.main, 20));
  [...frame.overlay].reverse().forEach((entry, i) => layers.push(renderMediaLayer(entry, 30 + i)));
  [...frame.text].reverse().forEach((entry, i) => layers.push(renderTextLayer(entry, 40 + i)));

  return (
    <div className="ed-preview" data-testid="ed-preview">
      <div className="ed-stage-frame" ref={frameRef}>
        <div
          className="ed-stage"
          data-testid="ed-stage"
          style={{ width: stageW, height: stageH }}
          onClick={() => onSeek(playhead)}
        >
          {layers.length === 0 && (
            <div className="ed-stage-empty">
              <strong>Empty timeline</strong>
              <span>Import media on the left, then add clips at the playhead.</span>
            </div>
          )}
          {layers}
          <div className="ed-stage-timecode" data-testid="ed-timecode">
            {formatFrames(playhead, project.fps)}
          </div>
        </div>
      </div>

      <div className="ed-transport">
        <button
          type="button"
          className="btn btn-icon"
          title="Go to start"
          onClick={() => onSeek(0)}
          disabled={duration <= 0}
        >
          <SkipBack size={16} />
        </button>
        <button
          type="button"
          className="btn btn-icon"
          title="Step back one frame"
          onClick={() => onSeek(Math.max(0, playhead - 1 / project.fps))}
          disabled={duration <= 0}
        >
          <ChevronLeft size={16} />
        </button>
        <button
          type="button"
          className="btn btn-primary"
          data-testid="ed-play"
          onClick={onTogglePlay}
          disabled={duration <= 0}
        >
          {playing ? <Pause size={16} /> : <Play size={16} />}
          {playing ? "Pause" : "Play"}
        </button>
        <button
          type="button"
          className="btn btn-icon"
          title="Step forward one frame"
          onClick={() => onSeek(Math.min(duration, playhead + 1 / project.fps))}
          disabled={duration <= 0}
        >
          <ChevronRight size={16} />
        </button>
        <span className="mono ed-transport-time">
          {formatTimecode(playhead)} <span className="muted">/ {formatTimecode(duration)}</span>
        </span>
        <span className="spacer" />
        <span className="small muted">Loops at the end · Space = play/pause</span>
      </div>
    </div>
  );
}

/** #rrggbb / #rgb → rgba() with the given alpha. */
export function hexToRgba(hex: string, alpha: number): string {
  const raw = hex.replace("#", "");
  const full =
    raw.length === 3
      ? raw
          .split("")
          .map((c) => c + c)
          .join("")
      : raw;
  const n = Number.parseInt(full.slice(0, 6), 16);
  if (Number.isNaN(n)) return `rgba(0,0,0,${alpha})`;
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

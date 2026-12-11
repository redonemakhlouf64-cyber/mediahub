/**
 * Kaleido Video Editor — main workspace.
 *
 * State is a history stack of pure `Project` values; every mutation goes
 * through the ops in `../model/ops`. Playback drives a rAF clock, the
 * preview composites DOM layers, and export runs as a real queue job
 * (see `./exportProject.ts`).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  Download,
  FileDown,
  FileUp,
  Redo2,
  Sparkles,
  Undo2,
} from "lucide-react";
import { getTool } from "../registry/tools";
import { StatusPill } from "../components/Bits";
import { enqueue } from "../lib/jobs";
import type { MediaAsset, Project, Selection } from "./model/types";
import {
  createClip,
  createProject,
  createTextAsset,
  defaultTextContent,
} from "./model/defaults";
import {
  canRedo,
  canUndo,
  commit,
  createHistory,
  redo,
  resetHistory,
  undo,
  type History,
} from "./model/history";
import { addClip, addTrack, duplicateClip, removeClip, splitClipAt } from "./model/ops";
import { projectDuration, formatTimecode } from "./model/timeline";
import { loadAutosave, saveAutosave } from "./model/autosave";
import { parseProjectFile, stringifyProjectFile } from "./model/serialize";
import { importMediaFiles, relinkAsset } from "./importMedia";
import { configureExport, supportsMp4Export } from "./exportProject";
import { Preview } from "./components/Preview";
import { Timeline } from "./components/Timeline";
import { Inspector } from "./components/Inspector";
import { MediaBin } from "./components/MediaBin";
import { AutoEditWizard } from "./autoedit/AutoEditWizard";
import type { AutoEditResult } from "./autoedit/sequence";

const AUTOSAVE_DELAY = 600;

interface InitialState {
  history: History<Project>;
  assets: MediaAsset[];
  restoredAt: string | null;
}

function readInitial(): InitialState {
  const restored = loadAutosave();
  if (restored && restored.project) {
    return {
      history: createHistory(restored.project),
      assets: restored.assets,
      restoredAt: restored.savedAt || null,
    };
  }
  return { history: createHistory(createProject()), assets: [], restoredAt: null };
}

export function VideoEditorApp() {
  const initial = useMemo(readInitial, []);
  const [history, setHistory] = useState<History<Project>>(initial.history);
  const [assets, setAssets] = useState<MediaAsset[]>(initial.assets);
  const [restoredAt] = useState<string | null>(initial.restoredAt);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [playhead, setPlayhead] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [pxPerSec, setPxPerSec] = useState(70);
  const [notice, setNotice] = useState<string | null>(null);
  const [offlineIds, setOfflineIds] = useState<ReadonlySet<string>>(new Set());
  const [importErrors, setImportErrors] = useState<string[]>([]);

  // Mobile: panels start collapsed so the preview + timeline own the screen.
  const narrowAtMount =
    typeof window !== "undefined" && !!window.matchMedia?.("(max-width: 1180px)").matches;
  const [mediaOpen, setMediaOpen] = useState(!narrowAtMount);
  const [inspectOpen, setInspectOpen] = useState(!narrowAtMount);
  const [autoOpen, setAutoOpen] = useState(false);
  // Container choice for export — MP4 only offered when the browser can record it.
  const [mp4Supported] = useState(() => supportsMp4Export());
  const [exportFormat, setExportFormat] = useState<"mp4" | "webm">("webm");

  const project = history.present;
  const duration = projectDuration(project);
  const tool = getTool("video-editor");
  const loadFileRef = useRef<HTMLInputElement | null>(null);

  const apply = useCallback((next: Project, coalesceKey?: string) => {
    setHistory((h) => commit(h, next, coalesceKey ? { coalesceKey } : {}));
  }, []);

  const markOffline = useCallback((assetId: string) => {
    setOfflineIds((prev) => (prev.has(assetId) ? prev : new Set(prev).add(assetId)));
  }, []);

  // ------------------------------- autosave --------------------------------
  useEffect(() => {
    const id = setTimeout(() => saveAutosave(project, assets), AUTOSAVE_DELAY);
    return () => clearTimeout(id);
  }, [project, assets]);

  // Clamp the playhead when the timeline shrinks.
  useEffect(() => {
    if (playhead > duration) setPlayhead(duration);
    if (duration <= 0 && playing) setPlaying(false);
  }, [duration, playhead, playing]);

  // ------------------------------- playback --------------------------------
  useEffect(() => {
    if (!playing || duration <= 0) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setPlayhead((prev) => {
        const next = prev + dt;
        return next >= duration ? 0 : next; // loop
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, duration]);

  const togglePlay = useCallback(() => {
    if (duration <= 0) return;
    setPlaying((p) => !p);
  }, [duration]);

  const seek = useCallback(
    (t: number) => {
      setPlayhead(Math.max(0, Math.min(duration, t)));
    },
    [duration],
  );

  // ------------------------------- actions ---------------------------------
  const doImport = useCallback(async (files: FileList) => {
    const { assets: added, errors } = await importMediaFiles(files);
    setAssets((prev) => [...prev, ...added]);
    setImportErrors(errors);
    if (added.length > 0) setNotice(`Imported ${added.length} file${added.length > 1 ? "s" : ""}.`);
  }, []);

  const doRelink = useCallback(
    async (assetId: string, file: File) => {
      const asset = assets.find((a) => a.id === assetId);
      if (!asset) return;
      const res = await relinkAsset(asset, file);
      if (!res.ok) {
        setNotice(`Re-link failed: ${res.error}`);
        return;
      }
      setAssets((prev) => prev.map((a) => (a.id === assetId ? res.asset : a)));
      setOfflineIds((prev) => {
        if (!prev.has(assetId)) return prev;
        const next = new Set(prev);
        next.delete(assetId);
        return next;
      });
      setNotice(`Re-linked ${asset.name}.`);
    },
    [assets],
  );

  const ensureTrack = useCallback(
    (kind: Project["tracks"][0]["kind"]): Project => {
      if (project.tracks.some((t) => t.kind === kind && !t.locked)) return project;
      return addTrack(project, kind).project;
    },
    [project],
  );

  const addAssetClip = useCallback(
    (asset: MediaAsset) => {
      const kind = asset.kind === "video" ? "video" : asset.kind === "audio" ? "audio" : "overlay";
      let next = ensureTrack(kind);
      const track = next.tracks.find((t) => t.kind === kind && !t.locked);
      if (!track) {
        setNotice("No unlocked track available for this media.");
        return;
      }
      const clipDuration =
        asset.kind === "image" ? 4 : asset.duration > 0 ? asset.duration : 3;
      const clip = createClip({
        assetId: asset.id,
        start: playhead,
        duration: clipDuration,
      });
      next = addClip(next, track.id, clip);
      apply(next, "ed-add-clip");
      setSelection({ trackId: track.id, clipId: clip.id });
      setNotice(null);
    },
    [apply, ensureTrack, playhead],
  );

  const addTextClip = useCallback(() => {
    let next = ensureTrack("text");
    const track = next.tracks.find((t) => t.kind === "text" && !t.locked);
    if (!track) return;
    const textAsset = createTextAsset();
    const clip = createClip({
      assetId: textAsset.id,
      start: playhead,
      duration: 4,
      text: defaultTextContent(),
    });
    next = addClip(next, track.id, clip);
    setAssets((prev) => [...prev, textAsset]);
    apply(next, "ed-add-text");
    setSelection({ trackId: track.id, clipId: clip.id });
  }, [apply, ensureTrack, playhead]);

  const splitAtPlayhead = useCallback(() => {
    const res = splitClipAt(project, playhead, selection?.clipId);
    if (!res) {
      setNotice("Nothing to split — move the playhead inside an unlocked clip.");
      return;
    }
    apply(res.project, "ed-split");
    setNotice(null);
  }, [apply, playhead, project, selection]);

  const deleteSelected = useCallback(() => {
    if (!selection) return;
    apply(removeClip(project, selection.clipId), "ed-del");
    setSelection(null);
  }, [apply, project, selection]);

  const duplicateSelected = useCallback(() => {
    if (!selection) return;
    const res = duplicateClip(project, selection.clipId);
    if (res) {
      apply(res.project, "ed-dup");
      setSelection({ trackId: selection.trackId, clipId: res.newClipId });
    }
  }, [apply, project, selection]);

  const doUndo = useCallback(() => setHistory((h) => undo(h)), []);
  const doRedo = useCallback(() => setHistory((h) => redo(h)), []);

  /** Accept an auto-edit proposal as ONE undoable timeline replacement. */
  const acceptAutoEdit = useCallback(
    (res: AutoEditResult) => {
      setHistory((h) => commit(h, res.project));
      setAssets((prev) => {
        const have = new Set(prev.map((a) => a.id));
        return [...prev, ...res.newAssets.filter((a) => !have.has(a.id))];
      });
      setSelection(null);
      setPlayhead(0);
      setPlaying(false);
      setAutoOpen(false);
      setNotice(
        `Auto edit applied — ${res.stats.clips} clips, ${res.stats.cuts} cuts, ` +
          `${res.stats.duration.toFixed(1)}s. One undo step (Ctrl+Z) reverts it.`,
      );
    },
    [],
  );

  const doExport = useCallback(() => {
    if (duration <= 0) {
      setNotice("Timeline is empty — add clips before exporting.");
      return;
    }
    const format = mp4Supported ? exportFormat : "webm";
    configureExport({ project, assets, format });
    enqueue(
      "video-editor",
      `Export “${project.name || "Untitled"}”`,
      `${project.canvasSize.width}×${project.canvasSize.height} · ${project.fps}fps · ` +
        `${formatTimecode(duration)} — real-time ${format.toUpperCase()}, keep this tab visible`,
    );
    setNotice("Export queued — watch its progress in the Queue panel.");
  }, [assets, duration, exportFormat, mp4Supported, project]);

  const doSaveProject = useCallback(() => {
    const blob = new Blob([stringifyProjectFile(project, assets)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(project.name || "kaleido-project").replace(/[^\w.-]+/g, "_")}.kaleido.json`;
    a.click();
    URL.revokeObjectURL(url);
    setNotice("Project file downloaded. Media references are included — re-link after reload.");
  }, [assets, project]);

  const doLoadProject = useCallback(
    async (file: File) => {
      try {
        const raw = await file.text();
        const { project: loaded, assets: loadedAssets } = parseProjectFile(raw);
        setHistory(resetHistory(loaded));
        setAssets(loadedAssets);
        setSelection(null);
        setPlayhead(0);
        setPlaying(false);
        setOfflineIds(
          new Set(
            loadedAssets
              .filter((a) => a.mimeType !== "text/kaleido" && !a.url)
              .map((a) => a.id),
          ),
        );
        setNotice("Project loaded — re-link its media files to preview them.");
      } catch (err) {
        setNotice(`Could not load project: ${err instanceof Error ? err.message : "invalid file"}`);
      }
    },
    [],
  );

  // ------------------------------- shortcuts --------------------------------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tgt = e.target as HTMLElement | null;
      if (
        tgt &&
        (tgt.tagName === "INPUT" ||
          tgt.tagName === "TEXTAREA" ||
          tgt.tagName === "SELECT" ||
          tgt.isContentEditable)
      ) {
        return;
      }
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (mod && key === "z") {
        e.preventDefault();
        e.shiftKey ? doRedo() : doUndo();
        return;
      }
      if (mod && key === "y") {
        e.preventDefault();
        doRedo();
        return;
      }
      if (mod && key === "d") {
        e.preventDefault();
        duplicateSelected();
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        togglePlay();
        return;
      }
      if (key === "delete" || key === "backspace") {
        if (selection) {
          e.preventDefault();
          deleteSelected();
        }
        return;
      }
      if (key === "s" && !mod) {
        e.preventDefault();
        splitAtPlayhead();
        return;
      }
      if (key === "arrowleft") {
        e.preventDefault();
        seek(playhead - (e.shiftKey ? 1 : 1 / project.fps));
        return;
      }
      if (key === "arrowright") {
        e.preventDefault();
        seek(playhead + (e.shiftKey ? 1 : 1 / project.fps));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    deleteSelected,
    doRedo,
    doUndo,
    duplicateSelected,
    playhead,
    project.fps,
    seek,
    selection,
    splitAtPlayhead,
    togglePlay,
  ]);

  // Auto-clear transient notices.
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(id);
  }, [notice]);

  // -------------------------------- render ----------------------------------
  return (
    <div className="ed-app" data-testid="video-editor-app">
      <div className="ed-topbar">
        <div className="row" style={{ gap: 8, alignItems: "center" }}>
          {tool && <StatusPill status={tool.status} />}
          <input
            className="ed-name"
            type="text"
            value={project.name}
            aria-label="Project name"
            onChange={(e) => apply({ ...project, name: e.target.value }, "ed-proj-name")}
          />
        </div>

        <span className="spacer" />

        <button
          type="button"
          className="btn btn-sm"
          onClick={doUndo}
          disabled={!canUndo(history)}
          title="Undo (Ctrl+Z)"
        >
          <Undo2 size={14} /> Undo
        </button>
        <button
          type="button"
          className="btn btn-sm"
          onClick={doRedo}
          disabled={!canRedo(history)}
          title="Redo (Ctrl+Shift+Z)"
        >
          <Redo2 size={14} /> Redo
        </button>
        <button type="button" className="btn btn-sm" onClick={doSaveProject} title="Download project JSON">
          <FileDown size={14} /> Save
        </button>
        <button type="button" className="btn btn-sm" onClick={() => loadFileRef.current?.click()} title="Load project JSON">
          <FileUp size={14} /> Load
        </button>
        <input
          ref={loadFileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void doLoadProject(f);
            e.target.value = "";
          }}
        />
        <select
          className="btn btn-sm"
          value={mp4Supported ? exportFormat : "webm"}
          aria-label="Export format"
          title={
            mp4Supported
              ? "Export container format"
              : "This browser cannot record MP4 — only WebM is available"
          }
          onChange={(e) => setExportFormat(e.target.value === "mp4" ? "mp4" : "webm")}
        >
          {mp4Supported && <option value="mp4">MP4</option>}
          <option value="webm">WebM</option>
        </select>
        <button
          type="button"
          className="btn btn-primary"
          onClick={doExport}
          title={`Export timeline to ${(mp4Supported ? exportFormat : "webm").toUpperCase()}`}
        >
          <Download size={15} /> Export {(mp4Supported ? exportFormat : "webm").toUpperCase()}
        </button>
      </div>

      {/* Prominent AI auto-edit launcher — real local analysis, real timeline. */}
      <div className="ed-auto-bar">
        <button
          type="button"
          className="btn btn-primary ed-auto-btn"
          onClick={() => setAutoOpen(true)}
          data-testid="ed-autoedit-open"
        >
          <Sparkles size={17} /> Generate My Video
        </button>
        <span className="ed-auto-hint small muted">
          Guided auto-edit: scene detection, pause removal, beat-synced cuts, transitions and
          titles — analysed locally, applied as an editable timeline you can adjust, regenerate
          or export.
        </span>
      </div>

      {autoOpen && (
        <AutoEditWizard
          assets={assets}
          current={project}
          onAccept={acceptAutoEdit}
          onClose={() => setAutoOpen(false)}
        />
      )}

      <div className="notice notice-info ed-notice">
        <strong>Runs entirely in your browser.</strong> Timeline, preview, trim/split/move, text,
        filters, transitions, undo/redo and WebM export (VP9/VP8 + Opus, real-time) are implemented
        locally — no server, no uploads. Stabilization, chroma key and AI segmentation require the
        optional backend and are not included here. Export keeps this tab visible until finished.
      </div>

      {restoredAt && (
        <div className="notice notice-warn ed-notice">
          Restored your autosaved project from {new Date(restoredAt).toLocaleString()}. Media files
          are not stored between sessions — use the link button in the Media panel to re-link them.
        </div>
      )}
      {notice && (
        <div className="notice notice-ok ed-notice" role="status">
          {notice}
        </div>
      )}

      <div className="ed-body">
        <div className={`ed-panel${mediaOpen ? "" : " collapsed"}`}>
          <button
            type="button"
            className="ed-panel-toggle"
            aria-expanded={mediaOpen}
            onClick={() => setMediaOpen((v) => !v)}
          >
            <span>Media library</span>
            <ChevronDown size={16} />
          </button>
          <div className="ed-panel-body">
            <MediaBin
              assets={assets}
              offlineIds={offlineIds}
              importErrors={importErrors}
              onImport={(files) => void doImport(files)}
              onAddAssetClip={addAssetClip}
              onAddText={addTextClip}
              onRelink={(id, file) => void doRelink(id, file)}
            />
          </div>
        </div>

        <div className="ed-center">
          <Preview
            project={project}
            assets={assets}
            playhead={playhead}
            playing={playing}
            offlineIds={offlineIds}
            onTogglePlay={togglePlay}
            onSeek={seek}
            onAssetError={markOffline}
          />
        </div>

        <div className={`ed-panel${inspectOpen ? "" : " collapsed"}`}>
          <button
            type="button"
            className="ed-panel-toggle"
            aria-expanded={inspectOpen}
            onClick={() => setInspectOpen((v) => !v)}
          >
            <span>Properties</span>
            <ChevronDown size={16} />
          </button>
          <div className="ed-panel-body">
            <Inspector
              project={project}
              assets={assets}
              selection={selection}
              playhead={playhead}
              offlineIds={offlineIds}
              onCommit={apply}
              onSelect={setSelection}
              onSeek={seek}
              onNotice={setNotice}
            />
          </div>
        </div>
      </div>

      <Timeline
        project={project}
        assets={assets}
        playhead={playhead}
        selection={selection}
        pxPerSec={pxPerSec}
        offlineIds={offlineIds}
        onSeek={seek}
        onSelect={setSelection}
        onCommit={apply}
        onSetZoom={setPxPerSec}
        onSplitAtPlayhead={splitAtPlayhead}
      />
    </div>
  );
}

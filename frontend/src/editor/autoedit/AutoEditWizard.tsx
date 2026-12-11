/**
 * "Generate My Video" — guided automatic editing wizard.
 *
 * Real pipeline: local analysis (frame histograms → scenes, RMS → silence,
 * onset flux → beats) → deterministic sequencing → an editable proposal the
 * user can preview, regenerate, adjust or accept onto the actual timeline.
 * Steps that need an unavailable backend (speech-to-text captions) are
 * reported as skipped — never simulated.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronLeft, Play, RefreshCw, Sparkles, X, Zap } from "lucide-react";
import type { MediaAsset, Project } from "../model/types";
import { projectDuration } from "../model/timeline";
import { analyzeAll, type AssetAnalysis } from "./analyze";
import { AUTO_EDIT_PRESETS, getPreset, type AutoEditPreset } from "./presets";
import { generateEdit, type AutoEditOptions, type AutoEditResult } from "./sequence";
import { Preview } from "../components/Preview";
import { useT } from "../../i18n";

type Step = "preset" | "options" | "analyzing" | "result";

export interface AutoEditWizardProps {
  assets: MediaAsset[];
  current: Project;
  onAccept: (result: AutoEditResult) => void;
  onClose: () => void;
}

const LENGTHS = [
  { value: 15, label: "15 seconds" },
  { value: 30, label: "30 seconds" },
  { value: 60, label: "1 minute" },
  { value: 120, label: "2 minutes" },
];

export function AutoEditWizard({ assets, current, onAccept, onClose }: AutoEditWizardProps) {
  const t = useT();
  const [step, setStep] = useState<Step>("preset");
  const [presetId, setPresetId] = useState("youtube");
  const preset = getPreset(presetId);

  const editable = useMemo(
    () =>
      assets.filter(
        (a) => a.url && a.mimeType !== "text/kaleido" && (a.kind === "video" || a.kind === "image"),
      ),
    [assets],
  );
  const audioAssets = useMemo(
    () => assets.filter((a) => a.kind === "audio" && a.url),
    [assets],
  );

  const [removePauses, setRemovePauses] = useState(preset.removePauses);
  const [musicSync, setMusicSync] = useState(preset.musicSync);
  const [titles, setTitles] = useState(preset.titles !== "none");
  const [targetLength, setTargetLength] = useState(30);
  const [musicAssetId, setMusicAssetId] = useState<string>("");
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e9));

  const [progress, setProgress] = useState({ done: 0, total: 0, label: "" });
  const [proposal, setProposal] = useState<AutoEditResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const analysesRef = useRef<Map<string, AssetAnalysis> | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Preview playback inside the result step.
  const [playhead, setPlayhead] = useState(0);
  const [playing, setPlaying] = useState(false);
  const previewAssets = useMemo(
    () => (proposal ? [...assets, ...proposal.newAssets] : assets),
    [assets, proposal],
  );

  // Escape closes (aborting analysis if running).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        abortRef.current?.abort();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const applyPreset = (p: AutoEditPreset) => {
    setPresetId(p.id);
    setRemovePauses(p.removePauses);
    setMusicSync(p.musicSync);
    setTitles(p.titles !== "none");
  };

  /** Analyse only assets not analysed yet (cache across regenerations). */
  const ensureAnalyses = useCallback(
    async (signal: AbortSignal): Promise<Map<string, AssetAnalysis>> => {
      const cache = analysesRef.current ?? new Map<string, AssetAnalysis>();
      const missing = editable.filter((a) => !cache.has(a.id));
      if (missing.length > 0) {
        const more = await analyzeAll(missing, {
          signal,
          onProgress: (done, total, label) => setProgress({ done, total, label }),
        });
        for (const [k, v] of more) cache.set(k, v);
      } else {
        setProgress({ done: editable.length, total: editable.length, label: "Using cached analysis" });
      }
      analysesRef.current = cache;
      return cache;
    },
    [editable],
  );

  const buildOptions = useCallback(
    (forSeed: number): AutoEditOptions => ({
      preset,
      seed: forSeed,
      targetLength,
      removePauses,
      musicSync,
      titles,
      musicAssetId: musicAssetId || null,
    }),
    [preset, targetLength, removePauses, musicSync, titles, musicAssetId],
  );

  const runGenerate = useCallback(
    async (forSeed: number) => {
      setError(null);
      setProposal(null);
      setPlaying(false);
      setPlayhead(0);
      setStep("analyzing");
      const controller = new AbortController();
      abortRef.current = controller;
      try {
        const analyses = await ensureAnalyses(controller.signal);
        if (controller.signal.aborted) return;
        const result = generateEdit(assets, analyses, buildOptions(forSeed), current);
        setProposal(result);
        setStep("result");
      } catch (err) {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "Generation failed.");
        setStep("options");
      } finally {
        abortRef.current = null;
      }
    },
    [assets, buildOptions, current, ensureAnalyses],
  );

  const regenerate = useCallback(() => {
    const next = seed + 1;
    setSeed(next);
    void runGenerate(next);
  }, [runGenerate, seed]);

  // Preview loop (same rAF approach as the main editor).
  const duration = proposal ? projectDuration(proposal.project) : 0;
  useEffect(() => {
    if (!playing || duration <= 0) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setPlayhead((p) => (p + dt >= duration ? 0 : p + dt));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, duration]);

  const stepIndex = step === "preset" ? 0 : step === "options" || step === "analyzing" ? 1 : 2;

  return (
    <div className="ae-backdrop" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && (abortRef.current?.abort(), onClose())}>
      <div className="ae-modal" role="dialog" aria-modal="true" aria-label={t("wiz.title")}>
        <div className="ae-head">
          <span className="ae-title">
            <Sparkles size={17} aria-hidden /> {t("wiz.title")}
          </span>
          <span className="ae-steps" aria-hidden>
            {[
              { k: "preset", label: t("wiz.step-preset") },
              { k: "options", label: t("wiz.step-options") },
              { k: "result", label: t("wiz.step-result") },
            ].map(({ k, label }, i) => (
              <span key={k} className={`ae-step${i <= stepIndex ? " on" : ""}`}>
                {i < stepIndex ? <Check size={12} /> : i + 1}
                <span className="hide-mobile"> {label}</span>
              </span>
            ))}
          </span>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              abortRef.current?.abort();
              onClose();
            }}
            aria-label={t("common.close")}
          >
            <X size={15} />
          </button>
        </div>

        {editable.length === 0 && (
          <div className="notice notice-warn">
            Import at least one video or image first — the auto editor builds your timeline from
            real media files.
          </div>
        )}

        {/* ---------------------------------------------------- step 1 */}
        {step === "preset" && (
          <>
            <p className="ae-lead">
              Pick a style. Every preset is a real editing recipe — pacing, transitions, grade,
              ordering and analysis defaults — applied to your imported media.
            </p>
            <div className="ae-presets" role="radiogroup" aria-label="Editing presets">
              {AUTO_EDIT_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={p.id === presetId}
                  className={`ae-preset${p.id === presetId ? " on" : ""}`}
                  onClick={() => applyPreset(p)}
                >
                  <span className="ae-preset-name">{p.label}</span>
                  <span className="ae-preset-desc">{p.description}</span>
                  <span className="ae-preset-meta">
                    {p.canvas.width}×{p.canvas.height} · {p.clipLen}s cuts
                    {p.musicSync ? " · beat sync" : ""}
                  </span>
                </button>
              ))}
            </div>
            <div className="ae-actions">
              <button
                type="button"
                className="btn btn-primary"
                disabled={editable.length === 0}
                onClick={() => setStep("options")}
              >
                Continue <ChevronLeft size={15} style={{ transform: "rotate(180deg)" }} />
              </button>
            </div>
          </>
        )}

        {/* ---------------------------------------------------- step 2 */}
        {step === "options" && (
          <>
            <div className="ae-options">
              <label className="ae-option">
                <span>{t("wiz.option-length")}</span>
                <select
                  className="btn"
                  value={targetLength}
                  onChange={(e) => setTargetLength(Number(e.target.value))}
                >
                  {LENGTHS.map((l) => (
                    <option key={l.value} value={l.value}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="ae-option">
                <span>{t("wiz.option-music")}</span>
                <select
                  className="btn"
                  value={musicAssetId}
                  onChange={(e) => setMusicAssetId(e.target.value)}
                >
                  <option value="">{t("wiz.option-none")}</option>
                  {audioAssets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="ae-check">
                <input
                  type="checkbox"
                  checked={removePauses}
                  onChange={(e) => setRemovePauses(e.target.checked)}
                />
                <span>
                  {t("wiz.option-pauses")} <em>(RMS analysis, −45 dBFS)</em>
                </span>
              </label>
              <label className="ae-check">
                <input
                  type="checkbox"
                  checked={musicSync}
                  disabled={audioAssets.length === 0}
                  onChange={(e) => setMusicSync(e.target.checked)}
                />
                <span>
                  {t("wiz.option-beats")} <em>(onset detection)</em>
                  {audioAssets.length === 0 && ` ${t("wiz.option-no-audio")}`}
                </span>
              </label>
              <label className="ae-check">
                <input
                  type="checkbox"
                  checked={titles}
                  onChange={(e) => setTitles(e.target.checked)}
                />
                <span>
                  {t("wiz.option-titles")} <em>(editable text clips)</em>
                </span>
              </label>
            </div>

            <div className="notice notice-info">
              <strong>How it works:</strong> your files are analysed locally — sampled frame
              histograms for scene changes, RMS energy for silence, energy-flux peaks for beats —
              then assembled into a real timeline. No cloud AI model is involved, and no file ever
              leaves this device. Speech-to-text captions need the optional backend and are
              reported as skipped.
            </div>

            {error && (
              <div className="notice notice-err" role="alert">
                {error}
              </div>
            )}

            <div className="ae-actions">
              <button type="button" className="btn" onClick={() => setStep("preset")}>
                <ChevronLeft size={15} /> {t("wiz.back")}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={editable.length === 0}
                onClick={() => void runGenerate(seed)}
              >
                <Zap size={15} /> {t("wiz.analyze")}
              </button>
            </div>
          </>
        )}

        {/* ------------------------------------------------ step: analyzing */}
        {step === "analyzing" && (
          <div className="ae-analyzing" role="status" aria-live="polite">
            <div className="ae-progress">
              <div
                className="ae-progress-bar"
                style={{
                  width:
                    progress.total > 0
                      ? `${Math.round((progress.done / progress.total) * 100)}%`
                      : "8%",
                }}
              />
            </div>
            <p className="small muted">
              {progress.label
                ? `${progress.label} — ${progress.done}/${progress.total || "?"} assets`
                : "Preparing analysis…"}
            </p>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                abortRef.current?.abort();
                setStep("options");
              }}
            >
              Cancel
            </button>
          </div>
        )}

        {/* ---------------------------------------------------- step 3 */}
        {step === "result" && proposal && (
          <>
            <div className="ae-stats">
              <span className="stat">
                <strong>{proposal.stats.clips}</strong>
                <span className="small muted">clips</span>
              </span>
              <span className="stat">
                <strong>{proposal.stats.cuts}</strong>
                <span className="small muted">cuts</span>
              </span>
              <span className="stat">
                <strong>{proposal.stats.duration.toFixed(1)}s</strong>
                <span className="small muted">length</span>
              </span>
              <span className="stat">
                <strong>{proposal.stats.sources}</strong>
                <span className="small muted">sources</span>
              </span>
              <span className="stat">
                <strong>{proposal.stats.sceneSplits}</strong>
                <span className="small muted">scene cuts</span>
              </span>
              <span className="stat">
                <strong>{proposal.stats.silenceRemoved.toFixed(1)}s</strong>
                <span className="small muted">silence cut</span>
              </span>
              <span className="stat">
                <strong>{proposal.stats.beatsAligned}</strong>
                <span className="small muted">beat cuts</span>
              </span>
            </div>

            <div className="ae-preview">
              <Preview
                project={proposal.project}
                assets={previewAssets}
                playhead={playhead}
                playing={playing}
                offlineIds={new Set<string>()}
                onTogglePlay={() => setPlaying((p) => !p)}
                onSeek={setPlayhead}
                onAssetError={() => undefined}
              />
            </div>

            <div className="ae-notes">
              {proposal.stats.notes.map((n, i) => (
                <p key={`n${i}`} className="small muted">
                  ✓ {n}
                </p>
              ))}
              {proposal.stats.skipped.map((s, i) => (
                <p key={`s${i}`} className="small ae-skip">
                  ○ {s}
                </p>
              ))}
            </div>

            <div className="ae-actions">
              <button type="button" className="btn" onClick={() => setStep("options")}>
                <ChevronLeft size={15} /> Adjust
              </button>
              <button type="button" className="btn" onClick={regenerate}>
                <RefreshCw size={15} /> {t("wiz.regenerate")}
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setPlaying(false);
                  setPlayhead(0);
                }}
                title="Restart preview"
              >
                <Play size={15} /> Restart
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setPlaying(false);
                  onAccept(proposal);
                }}
              >
                <Check size={15} /> {t("wiz.apply")}
              </button>
            </div>
            <p className="small muted">
              Accepting replaces the current timeline as one undoable step (Ctrl+Z). Export with
              “Export WebM” afterwards.
            </p>
          </>
        )}
      </div>
    </div>
  );
}

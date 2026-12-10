/**
 * Text & Typography Studio — searchable preset library, live editing,
 * time-based animation preview with timeline scrubbing, PNG export of the
 * current frame and CSS copy-out.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, CSSProperties, ReactNode } from "react";
import { Check, Copy, Download, Pause, Play, RotateCcw, Search } from "lucide-react";
import {
  computeFrame,
  frameToStyle,
  splitWords,
  staticFrame,
} from "./animation";
import { setPngSource, requestPngExport } from "./canvasExport";
import { renderPresetToBlob } from "./canvasRenderer";
import { toCss } from "./cssExport";
import { FONT_STACKS, loadLocalFontFile } from "./fonts";
import { ANIMATION_LABELS, CATEGORY_LABELS, PRESET_CATEGORIES } from "./types";
import type { GradientStop, PresetCategory, TextPreset } from "./types";
import { PRESET_BY_ID, TEXT_PRESETS, searchPresets } from "./presets";

const WEIGHTS = [200, 300, 400, 500, 600, 700, 800, 900];

function toHex6(color: string): string {
  return /^#[0-9a-f]{6}$/i.test(color) ? color : color.slice(0, 7);
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        fontSize: "var(--fs-sm)",
        color: "var(--text-secondary)",
        marginBottom: 6,
      }}
    >
      <span style={{ whiteSpace: "nowrap", flex: "0 0 auto" }}>{label}</span>
      <span
        style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          flex: "1 1 auto",
          justifyContent: "flex-end",
          minWidth: 0,
        }}
      >
        {children}
      </span>
    </label>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div style={{ marginBottom: 16 }}>
      <div
        style={{
          fontSize: "var(--fs-xs)",
          textTransform: "uppercase",
          letterSpacing: "0.08em",
          color: "var(--text-tertiary)",
          marginBottom: 8,
        }}
      >
        {title}
      </div>
      {children}
    </div>
  );
}

const rangeStyle: CSSProperties = { flex: "1 1 auto", minWidth: 80 };

export function TextStudio() {
  const [preset, setPreset] = useState<TextPreset>({ ...TEXT_PRESETS[0] });
  const [text, setText] = useState("Kaleido Studio");
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState<PresetCategory | "all">("all");
  const [playing, setPlaying] = useState(true);
  const [loop, setLoop] = useState(true);
  const [tMs, setTMs] = useState(0);
  const [playKey, setPlayKey] = useState(0);
  const [copied, setCopied] = useState(false);
  const [localFonts, setLocalFonts] = useState<string[]>([]);
  const [fontMsg, setFontMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const tRef = useRef(0);
  const rafRef = useRef<number | null>(null);

  const patch = useCallback((p: Partial<TextPreset>) => {
    setPreset((prev) => ({ ...prev, ...p }));
  }, []);

  /* ------------------------------ preview loop ----------------------------- */
  useEffect(() => {
    if (!playing) return;
    const duration = Math.max(1, preset.durationMs);
    const start = performance.now() - tRef.current;
    const tick = (now: number) => {
      let t = now - start;
      if (t >= duration) {
        if (loop) {
          t %= duration;
        } else {
          tRef.current = duration;
          setTMs(duration);
          setPlaying(false);
          return;
        }
      }
      tRef.current = t;
      setTMs(t);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [playing, loop, preset.durationMs, playKey]);

  const frame = useMemo(() => computeFrame(preset, tMs, text), [preset, tMs, text]);
  const previewStyle = useMemo(() => frameToStyle(preset, frame), [preset, frame]);
  const words = useMemo(() => splitWords(text), [text]);

  const scrub = (v: number) => {
    tRef.current = v;
    setTMs(v);
    setPlayKey((k) => k + 1);
  };

  const applyPreset = (pr: TextPreset) => {
    setPreset({ ...pr });
    tRef.current = 0;
    setTMs(0);
    setPlayKey((k) => k + 1);
    setPlaying(true);
  };

  const resetPreset = () => {
    const original = PRESET_BY_ID.get(preset.id);
    if (original) applyPreset(original);
  };

  /* -------------------------------- exports -------------------------------- */
  const copyCss = async () => {
    const css = toCss(preset);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(css);
      } else {
        throw new Error("clipboard unavailable");
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = css;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1600);
      } catch {
        setFontMsg({ kind: "err", text: "Clipboard blocked — copy the CSS manually." });
      }
      ta.remove();
    }
  };

  const exportPng = () => {
    const currentFrame = computeFrame(preset, tRef.current, text);
    setPngSource(async () => renderPresetToBlob(preset, text, currentFrame));
    requestPngExport(`text-studio-${preset.id}-${Date.now()}.png`);
  };

  /* --------------------------------- fonts --------------------------------- */
  const onFontFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setFontMsg({ kind: "ok", text: `Loading “${file.name}”…` });
    try {
      const family = await loadLocalFontFile(file);
      setLocalFonts((prev) => (prev.includes(family) ? prev : [...prev, family]));
      patch({ fontFamily: family });
      setFontMsg({ kind: "ok", text: `Loaded “${file.name}” as ${family} — stored on this device only.` });
    } catch (err) {
      setFontMsg({ kind: "err", text: err instanceof Error ? err.message : "Font load failed." });
    }
  };

  /* ------------------------------ gradient edits ---------------------------- */
  const toggleGradient = () => {
    if (preset.gradient) patch({ gradient: null });
    else
      patch({
        gradient: { angle: 90, stops: [{ at: 0, color: "#7c5cff" }, { at: 100, color: "#21d0b2" }] },
      });
  };

  const updateStop = (i: number, change: Partial<GradientStop>) => {
    if (!preset.gradient) return;
    const stops = preset.gradient.stops.map((s, idx) => (idx === i ? { ...s, ...change } : s));
    patch({ gradient: { ...preset.gradient, stops } });
  };

  const addStop = () => {
    if (!preset.gradient || preset.gradient.stops.length >= 3) return;
    const stops = [...preset.gradient.stops, { at: 50, color: "#ffffff" }];
    patch({ gradient: { ...preset.gradient, stops } });
  };

  const removeStop = (i: number) => {
    if (!preset.gradient || preset.gradient.stops.length <= 2) return;
    const stops = preset.gradient.stops.filter((_, idx) => idx !== i);
    patch({ gradient: { ...preset.gradient, stops } });
  };

  const filtered = useMemo(() => searchPresets(query, cat), [query, cat]);

  /* --------------------------------- render -------------------------------- */
  return (
    <div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "flex-start" }}>
        {/* ------------------------------ controls ----------------------------- */}
        <div className="card" style={{ flex: "1 1 320px", minWidth: 300, padding: 16 }}>
          <Section title="Content">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={2}
              aria-label="Text content"
              style={{
                width: "100%",
                resize: "vertical",
                background: "var(--bg-sunken)",
                color: "var(--text-primary)",
                border: "1px solid var(--glass-border)",
                borderRadius: "var(--r-sm)",
                padding: "8px 10px",
                font: "inherit",
                marginBottom: 10,
              }}
            />
            <Row label="Font">
              <select
                value={
                  localFonts.includes(preset.fontFamily)
                    ? preset.fontFamily
                    : (FONT_STACKS.find((f) => f.stack === preset.fontFamily)?.id ?? "system")
                }
                onChange={(e) => {
                  const v = e.target.value;
                  patch({
                    fontFamily: localFonts.includes(v)
                      ? v
                      : (FONT_STACKS.find((f) => f.id === v)?.stack ?? preset.fontFamily),
                  });
                }}
                style={{ maxWidth: 190 }}
                aria-label="Font family"
              >
                {FONT_STACKS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
                {localFonts.map((fam) => (
                  <option key={fam} value={fam}>
                    {fam} (local)
                  </option>
                ))}
              </select>
            </Row>
            <Row label="Weight">
              <select
                value={preset.fontWeight}
                onChange={(e) => patch({ fontWeight: Number(e.target.value) })}
                aria-label="Font weight"
              >
                {WEIGHTS.map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className={`btn btn-sm ${preset.fontStyle === "italic" ? "" : "btn-ghost"}`}
                aria-pressed={preset.fontStyle === "italic"}
                onClick={() => patch({ fontStyle: preset.fontStyle === "italic" ? "normal" : "italic" })}
              >
                Italic
              </button>
            </Row>
            <Row label="Size">
              <input
                type="range"
                min={12}
                max={140}
                value={preset.fontSize}
                style={rangeStyle}
                onChange={(e) => patch({ fontSize: Number(e.target.value) })}
                aria-label="Font size"
              />
              <span className="mono small" style={{ minWidth: 44, textAlign: "right" }}>
                {preset.fontSize}px
              </span>
            </Row>
            <Row label="Tracking">
              <input
                type="range"
                min={-0.05}
                max={0.4}
                step={0.01}
                value={preset.letterSpacing}
                style={rangeStyle}
                onChange={(e) => patch({ letterSpacing: Number(e.target.value) })}
                aria-label="Letter spacing"
              />
              <span className="mono small" style={{ minWidth: 44, textAlign: "right" }}>
                {preset.letterSpacing.toFixed(2)}em
              </span>
            </Row>
            <Row label="Line height">
              <input
                type="range"
                min={0.9}
                max={2.4}
                step={0.05}
                value={preset.lineHeight}
                style={rangeStyle}
                onChange={(e) => patch({ lineHeight: Number(e.target.value) })}
                aria-label="Line height"
              />
              <span className="mono small" style={{ minWidth: 44, textAlign: "right" }}>
                {preset.lineHeight.toFixed(2)}
              </span>
            </Row>
            <Row label="Align">
              {(["left", "center", "right"] as const).map((a) => (
                <button
                  key={a}
                  type="button"
                  className={`btn btn-sm ${preset.textAlign === a ? "" : "btn-ghost"}`}
                  aria-pressed={preset.textAlign === a}
                  onClick={() => patch({ textAlign: a })}
                >
                  {a[0].toUpperCase()}
                </button>
              ))}
              <button
                type="button"
                className={`btn btn-sm ${preset.uppercase ? "" : "btn-ghost"}`}
                aria-pressed={preset.uppercase}
                onClick={() => patch({ uppercase: !preset.uppercase })}
              >
                AA
              </button>
            </Row>
            <label style={{ fontSize: "var(--fs-sm)", color: "var(--text-secondary)" }}>
              Local font file (.ttf/.otf/.woff2):{" "}
              <input type="file" accept=".ttf,.otf,.woff,.woff2,font/*" onChange={onFontFile} />
            </label>
            {fontMsg && (
              <div
                className="small"
                style={{ color: fontMsg.kind === "ok" ? "var(--ok)" : "var(--err)", marginTop: 4 }}
              >
                {fontMsg.text}
              </div>
            )}
          </Section>

          <Section title="Color & decoration">
            <Row label="Color">
              <input
                type="color"
                value={toHex6(preset.color)}
                onChange={(e) => patch({ color: e.target.value })}
                aria-label="Text color"
                style={{ width: 44, height: 26, padding: 0 }}
              />
              <span className="mono small">{preset.color}</span>
            </Row>
            <Row label="Gradient text">
              <input
                type="checkbox"
                checked={preset.gradient !== null}
                onChange={toggleGradient}
                aria-label="Gradient text"
              />
            </Row>
            {preset.gradient && (
              <>
                <Row label="Angle">
                  <input
                    type="range"
                    min={0}
                    max={360}
                    value={preset.gradient.angle}
                    style={rangeStyle}
                    onChange={(e) =>
                      patch({ gradient: { ...preset.gradient!, angle: Number(e.target.value) } })
                    }
                    aria-label="Gradient angle"
                  />
                  <span className="mono small" style={{ minWidth: 44, textAlign: "right" }}>
                    {preset.gradient.angle}°
                  </span>
                </Row>
                {preset.gradient.stops.map((s, i) => (
                  <Row key={i} label={`Stop ${i + 1}`}>
                    <input
                      type="color"
                      value={toHex6(s.color)}
                      onChange={(e) => updateStop(i, { color: e.target.value })}
                      aria-label={`Gradient stop ${i + 1} color`}
                      style={{ width: 44, height: 26, padding: 0 }}
                    />
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={s.at}
                      style={{ ...rangeStyle, maxWidth: 90 }}
                      onChange={(e) => updateStop(i, { at: Number(e.target.value) })}
                      aria-label={`Gradient stop ${i + 1} position`}
                    />
                    <span className="mono small" style={{ minWidth: 34, textAlign: "right" }}>
                      {s.at}%
                    </span>
                    {preset.gradient!.stops.length > 2 && (
                      <button
                        type="button"
                        className="btn btn-sm btn-ghost"
                        onClick={() => removeStop(i)}
                        aria-label={`Remove gradient stop ${i + 1}`}
                      >
                        ×
                      </button>
                    )}
                  </Row>
                ))}
                {preset.gradient.stops.length < 3 && (
                  <button type="button" className="btn btn-sm btn-ghost" onClick={addStop}>
                    + Add stop
                  </button>
                )}
              </>
            )}
            <Row label="Outline width">
              <input
                type="range"
                min={0}
                max={8}
                step={0.5}
                value={preset.strokeWidth}
                style={rangeStyle}
                onChange={(e) => patch({ strokeWidth: Number(e.target.value) })}
                aria-label="Outline width"
              />
              <span className="mono small" style={{ minWidth: 44, textAlign: "right" }}>
                {preset.strokeWidth}px
              </span>
              <input
                type="color"
                value={toHex6(preset.strokeColor)}
                onChange={(e) => patch({ strokeColor: e.target.value })}
                aria-label="Outline color"
                style={{ width: 44, height: 26, padding: 0 }}
              />
            </Row>
            <Row label="Shadow">
              <input
                type="checkbox"
                checked={preset.shadow !== null}
                onChange={(e) =>
                  e.target.checked
                    ? patch({ shadow: { color: "rgba(0,0,0,0.75)", offsetX: 0, offsetY: 8, blur: 20 } })
                    : patch({ shadow: null })
                }
                aria-label="Shadow"
              />
            </Row>
            {preset.shadow && (
              <>
                <Row label="Shadow color">
                  <input
                    type="color"
                    value={toHex6(preset.shadow.color)}
                    onChange={(e) =>
                      patch({ shadow: { ...preset.shadow!, color: e.target.value } })
                    }
                    aria-label="Shadow color"
                    style={{ width: 44, height: 26, padding: 0 }}
                  />
                </Row>
                <Row label="Offset X">
                  <input
                    type="range"
                    min={-40}
                    max={40}
                    value={preset.shadow.offsetX}
                    style={rangeStyle}
                    onChange={(e) =>
                      patch({ shadow: { ...preset.shadow!, offsetX: Number(e.target.value) } })
                    }
                    aria-label="Shadow offset X"
                  />
                  <span className="mono small" style={{ minWidth: 34, textAlign: "right" }}>
                    {preset.shadow.offsetX}
                  </span>
                </Row>
                <Row label="Offset Y">
                  <input
                    type="range"
                    min={-40}
                    max={40}
                    value={preset.shadow.offsetY}
                    style={rangeStyle}
                    onChange={(e) =>
                      patch({ shadow: { ...preset.shadow!, offsetY: Number(e.target.value) } })
                    }
                    aria-label="Shadow offset Y"
                  />
                  <span className="mono small" style={{ minWidth: 34, textAlign: "right" }}>
                    {preset.shadow.offsetY}
                  </span>
                </Row>
                <Row label="Blur">
                  <input
                    type="range"
                    min={0}
                    max={60}
                    value={preset.shadow.blur}
                    style={rangeStyle}
                    onChange={(e) =>
                      patch({ shadow: { ...preset.shadow!, blur: Number(e.target.value) } })
                    }
                    aria-label="Shadow blur"
                  />
                  <span className="mono small" style={{ minWidth: 34, textAlign: "right" }}>
                    {preset.shadow.blur}
                  </span>
                </Row>
              </>
            )}
            <Row label="Background pill">
              <input
                type="checkbox"
                checked={preset.background !== null}
                onChange={(e) =>
                  e.target.checked
                    ? patch({ background: { color: "#14161b", radius: 12, paddingX: 20, paddingY: 12 } })
                    : patch({ background: null })
                }
                aria-label="Background pill"
              />
            </Row>
            {preset.background && (
              <>
                <Row label="BG color">
                  <input
                    type="color"
                    value={toHex6(preset.background.color)}
                    onChange={(e) =>
                      patch({ background: { ...preset.background!, color: e.target.value } })
                    }
                    aria-label="Background color"
                    style={{ width: 44, height: 26, padding: 0 }}
                  />
                </Row>
                <Row label="Radius">
                  <input
                    type="range"
                    min={0}
                    max={999}
                    value={Math.min(preset.background.radius, 999)}
                    style={rangeStyle}
                    onChange={(e) =>
                      patch({ background: { ...preset.background!, radius: Number(e.target.value) } })
                    }
                    aria-label="Background radius"
                  />
                  <span className="mono small" style={{ minWidth: 44, textAlign: "right" }}>
                    {preset.background.radius}px
                  </span>
                </Row>
                <Row label="Padding X">
                  <input
                    type="range"
                    min={0}
                    max={60}
                    value={preset.background.paddingX}
                    style={rangeStyle}
                    onChange={(e) =>
                      patch({ background: { ...preset.background!, paddingX: Number(e.target.value) } })
                    }
                    aria-label="Background padding X"
                  />
                  <span className="mono small" style={{ minWidth: 34, textAlign: "right" }}>
                    {preset.background.paddingX}
                  </span>
                </Row>
                <Row label="Padding Y">
                  <input
                    type="range"
                    min={0}
                    max={40}
                    value={preset.background.paddingY}
                    style={rangeStyle}
                    onChange={(e) =>
                      patch({ background: { ...preset.background!, paddingY: Number(e.target.value) } })
                    }
                    aria-label="Background padding Y"
                  />
                  <span className="mono small" style={{ minWidth: 34, textAlign: "right" }}>
                    {preset.background.paddingY}
                  </span>
                </Row>
              </>
            )}
          </Section>

          <Section title="Animation">
            <Row label="Preset">
              <select
                value={preset.animation}
                onChange={(e) => {
                  patch({ animation: e.target.value as TextPreset["animation"] });
                  tRef.current = 0;
                  setTMs(0);
                  setPlayKey((k) => k + 1);
                  setPlaying(true);
                }}
                aria-label="Animation preset"
              >
                {Object.entries(ANIMATION_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </Row>
            <Row label="Duration">
              <input
                type="range"
                min={200}
                max={4000}
                step={50}
                value={preset.durationMs}
                style={rangeStyle}
                onChange={(e) => patch({ durationMs: Number(e.target.value) })}
                aria-label="Animation duration"
              />
              <span className="mono small" style={{ minWidth: 56, textAlign: "right" }}>
                {(preset.durationMs / 1000).toFixed(2)}s
              </span>
            </Row>
            <div className="row" style={{ gap: 8, marginTop: 4 }}>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setPlaying((p) => !p)}
                aria-pressed={playing}
              >
                {playing ? <Pause size={14} /> : <Play size={14} />}
                {playing ? "Pause" : "Play"}
              </button>
              <button
                type="button"
                className={`btn btn-sm ${loop ? "" : "btn-ghost"}`}
                aria-pressed={loop}
                onClick={() => setLoop((l) => !l)}
              >
                Loop
              </button>
              <button type="button" className="btn btn-sm btn-ghost" onClick={resetPreset}>
                <RotateCcw size={14} /> Reset preset
              </button>
            </div>
          </Section>
        </div>

        {/* ------------------------------- preview ----------------------------- */}
        <div style={{ flex: "2 1 420px", minWidth: 300 }}>
          <div
            style={{
              background: "var(--bg-sunken)",
              border: "1px solid var(--glass-border)",
              borderRadius: "var(--r-md)",
              padding: 24,
              minHeight: 240,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              overflow: "hidden",
            }}
          >
            <div style={previewStyle} data-testid="ts-preview">
              {frame.wordOpacities.length > 0
                ? words.map((w, i) => (
                    <span key={i} style={{ opacity: frame.wordOpacities[i] ?? 1 }}>
                      {i > 0 ? " " : ""}
                      {w}
                    </span>
                  ))
                : frame.visibleText}
            </div>
          </div>

          {/* timeline */}
          <div className="row" style={{ gap: 10, marginTop: 10, alignItems: "center" }}>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setPlaying((p) => !p)}
              aria-label={playing ? "Pause animation" : "Play animation"}
            >
              {playing ? <Pause size={14} /> : <Play size={14} />}
            </button>
            <input
              type="range"
              min={0}
              max={Math.max(1, preset.durationMs)}
              step={10}
              value={Math.min(tMs, preset.durationMs)}
              style={{ flex: 1 }}
              onChange={(e) => scrub(Number(e.target.value))}
              aria-label="Animation timeline"
            />
            <span className="mono small" style={{ whiteSpace: "nowrap" }}>
              {(tMs / 1000).toFixed(2)}s / {(preset.durationMs / 1000).toFixed(2)}s
            </span>
          </div>

          {/* export */}
          <div className="row wrap" style={{ gap: 8, marginTop: 12 }}>
            <button type="button" className="btn btn-sm" onClick={exportPng}>
              <Download size={14} /> Export PNG (current frame)
            </button>
            <button type="button" className="btn btn-sm btn-ghost" onClick={copyCss}>
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? "Copied" : "Copy CSS"}
            </button>
          </div>
          <div className="muted small" style={{ marginTop: 8, lineHeight: 1.5 }}>
            PNG export renders <strong>the current animation frame</strong> (the position of the
            timeline right now) at 2× — not a video of the animation. Copy CSS covers static
            styling. Fonts are system/browser stacks plus any local file you load yourself.
          </div>
        </div>
      </div>

      {/* ---------------------------- preset library --------------------------- */}
      <section className="section">
        <div className="section-head">
          <div>
            <h2 className="section-title">Preset library</h2>
            <p className="section-sub" data-testid="ts-preset-count">
              {filtered.length} of {TEXT_PRESETS.length} original presets
            </p>
          </div>
          <label
            className="row"
            style={{
              gap: 8,
              background: "var(--bg-sunken)",
              border: "1px solid var(--glass-border)",
              borderRadius: "var(--r-sm)",
              padding: "6px 10px",
            }}
          >
            <Search size={14} className="muted" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search presets…"
              aria-label="Search presets"
              style={{
                background: "transparent",
                border: "none",
                outline: "none",
                color: "var(--text-primary)",
                width: 200,
                font: "inherit",
              }}
            />
          </label>
        </div>

        <div className="row wrap" style={{ gap: 6, marginBottom: 12 }}>
          <button
            type="button"
            className={`chip ${cat === "all" ? "on" : ""}`}
            onClick={() => setCat("all")}
          >
            All
          </button>
          {PRESET_CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              className={`chip ${cat === c ? "on" : ""}`}
              onClick={() => setCat(c)}
            >
              {CATEGORY_LABELS[c]}
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <div className="muted small">No preset matches “{query}”.</div>
        ) : (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))",
              gap: 10,
            }}
          >
            {filtered.map((pr) => {
              const mini = staticFrame(pr, pr.name);
              const miniStyle = frameToStyle(pr, mini);
              return (
                <button
                  key={pr.id}
                  type="button"
                  className="card hoverable"
                  data-testid="ts-preset-card"
                  onClick={() => applyPreset(pr)}
                  aria-pressed={preset.id === pr.id}
                  style={{
                    padding: 12,
                    textAlign: "left",
                    cursor: "pointer",
                    border:
                      preset.id === pr.id
                        ? "1px solid var(--brand-1)"
                        : "1px solid var(--glass-border)",
                    background: preset.id === pr.id ? "var(--bg-elevated)" : "var(--bg-raised)",
                    color: "inherit",
                    font: "inherit",
                  }}
                >
                  <div
                    style={{
                      height: 74,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: pr.textAlign === "left" ? "flex-start" : "center",
                      overflow: "hidden",
                      marginBottom: 8,
                      background: "var(--bg-sunken)",
                      borderRadius: "var(--r-sm)",
                      padding: 8,
                    }}
                  >
                    <span
                      style={{
                        ...miniStyle,
                        fontSize: Math.min(pr.fontSize, 26),
                        transform: "none",
                        opacity: 1,
                        maxWidth: "100%",
                        overflow: "hidden",
                        whiteSpace: "nowrap",
                        textOverflow: "ellipsis",
                        display: "block",
                      }}
                    >
                      {pr.name}
                    </span>
                  </div>
                  <div style={{ fontWeight: 600, fontSize: "var(--fs-sm)" }}>{pr.name}</div>
                  <div className="muted" style={{ fontSize: "var(--fs-xs)", marginTop: 2 }}>
                    {CATEGORY_LABELS[pr.category]} · {ANIMATION_LABELS[pr.animation]}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

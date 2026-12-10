/**
 * AI Writing Assistant — a rule-based, fully offline composer.
 *
 * Deterministic generators (seeded variation pools) produce titles,
 * descriptions, hashtags, media prompts and SEO text. No network calls, no
 * model, and the UI says so plainly.
 */

import { useMemo, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { Check, Copy, RefreshCw, Sparkles } from "lucide-react";
import {
  LANGUAGE_LABELS,
  LANGUAGE_ORDER,
  PLATFORM_ORDER,
  PLATFORM_SPECS,
  TONE_LABELS,
  TONE_ORDER,
  generateAll,
} from "./generators";
import type {
  GeneratedBundle,
  Language,
  Platform,
  Tone,
} from "./generators";

interface HistoryItem {
  id: string;
  kind: string;
  text: string;
  at: number;
}

const MAX_HISTORY = 50;

const KIND_LABELS: Record<string, string> = {
  title: "Title",
  description: "Description",
  hashtags: "Hashtags",
  "seo-title": "SEO title",
  "seo-description": "SEO description",
  prompt: "Prompt",
};

async function copyText(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    /* fall through to execCommand */
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = value;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

function Counter({ value, limit }: { value: string; limit: number }) {
  const over = value.length > limit;
  return (
    <span
      className="mono small"
      style={{ color: over ? "var(--err)" : "var(--text-tertiary)", whiteSpace: "nowrap" }}
    >
      {value.length}/{limit}
    </span>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div style={{ marginBottom: 10 }}>
      <label style={{ display: "block" }}>
        <div
          style={{
            fontSize: "var(--fs-xs)",
            textTransform: "uppercase",
            letterSpacing: "0.07em",
            color: "var(--text-tertiary)",
            marginBottom: 4,
          }}
        >
          {label}
        </div>
        {children}
      </label>
      {hint && (
        <div className="muted" style={{ fontSize: "var(--fs-xs)", marginTop: 3 }}>
          {hint}
        </div>
      )}
    </div>
  );
}

const inputStyle: CSSProperties = {
  width: "100%",
  background: "var(--bg-sunken)",
  color: "var(--text-primary)",
  border: "1px solid var(--glass-border)",
  borderRadius: "var(--r-sm)",
  padding: "8px 10px",
  font: "inherit",
};

export function AiWrite() {
  const [topic, setTopic] = useState("");
  const [platform, setPlatform] = useState<Platform>("youtube");
  const [tone, setTone] = useState<Tone>("informative");
  const [language, setLanguage] = useState<Language>("en");
  const [keywordsText, setKeywordsText] = useState("");
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e9));
  const [bundle, setBundle] = useState<GeneratedBundle | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const spec = PLATFORM_SPECS[platform];
  const keywords = useMemo(
    () =>
      keywordsText
        .split(/[,;\n]+/)
        .map((k) => k.trim())
        .filter(Boolean),
    [keywordsText],
  );

  const request = { topic, platform, tone, language, keywords, seed };

  const generate = (nextSeed?: number) => {
    const req = { ...request, seed: nextSeed ?? seed };
    const result = generateAll(req);
    setBundle(result);
    const now = Date.now();
    const items: HistoryItem[] = [];
    result.titles.forEach((t, i) =>
      items.push({ id: `${now}-t${i}`, kind: "title", text: t, at: now }),
    );
    result.descriptions.forEach((d, i) =>
      items.push({ id: `${now}-d${i}`, kind: "description", text: d, at: now }),
    );
    items.push({
      id: `${now}-h`,
      kind: "hashtags",
      text: result.hashtags.join(" "),
      at: now,
    });
    items.push({ id: `${now}-st`, kind: "seo-title", text: result.seo.metaTitle, at: now });
    items.push({
      id: `${now}-sd`,
      kind: "seo-description",
      text: result.seo.metaDescription,
      at: now,
    });
    setHistory((prev) => [...items.reverse(), ...prev].slice(0, MAX_HISTORY));
  };

  const regenerate = () => {
    const next = Math.floor(Math.random() * 1e9);
    setSeed(next);
    generate(next);
  };

  const copy = async (key: string, value: string) => {
    const ok = await copyText(value);
    if (ok) {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((k) => (k === key ? null : k)), 1500);
    }
  };

  const copyBtn = (key: string, value: string) => (
    <button
      type="button"
      className="btn btn-sm btn-ghost"
      onClick={() => void copy(key, value)}
      aria-label="Copy to clipboard"
    >
      {copiedKey === key ? <Check size={14} /> : <Copy size={14} />}
      {copiedKey === key ? "Copied" : "Copy"}
    </button>
  );

  const resultCard = (title: string, body: ReactNode) => (
    <div className="card" style={{ padding: 14, marginBottom: 12 }}>
      <div style={{ fontWeight: 600, marginBottom: 8 }}>{title}</div>
      {body}
    </div>
  );

  const listRows = (
    kind: string,
    items: string[],
    limit: number,
    keyPrefix: string,
  ) => (
    <ol style={{ margin: 0, paddingLeft: 18 }}>
      {items.map((t, i) => (
        <li key={`${keyPrefix}-${i}`} style={{ marginBottom: 8 }}>
          <div
            style={{
              display: "flex",
              gap: 8,
              alignItems: "flex-start",
              justifyContent: "space-between",
            }}
          >
            <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>{t}</span>
            <span style={{ display: "flex", gap: 6, alignItems: "center", flex: "none" }}>
              <Counter value={t} limit={limit} />
              {copyBtn(`${keyPrefix}-${i}`, t)}
            </span>
          </div>
        </li>
      ))}
      <li className="muted small" style={{ marginTop: 2 }}>
        {KIND_LABELS[kind] ?? kind} variants · generated locally from seed {seed}
      </li>
    </ol>
  );

  return (
    <div>
      <div
        className="notice notice-info"
        style={{ marginBottom: 16, display: "flex", gap: 10, alignItems: "flex-start" }}
      >
        <Sparkles size={16} style={{ flex: "none", marginTop: 2 }} />
        <div>
          <strong>
            Template-based offline composer — connect a model backend for neural generation.
          </strong>{" "}
          Everything below is generated by deterministic rule sets and seeded variation pools that
          run entirely in this browser. No network requests, no claims of AI: same inputs and seed
          always produce the same text.
        </div>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "flex-start" }}>
        {/* ------------------------------- inputs ------------------------------ */}
        <div className="card" style={{ flex: "1 1 300px", minWidth: 280, padding: 16 }}>
          <Field label="Topic / niche" hint="What is the content about?">
            <input
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g. sourdough baking"
              style={inputStyle}
            />
          </Field>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <Field label="Platform">
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value as Platform)}
                style={{ ...inputStyle, width: "auto" }}
              >
                {PLATFORM_ORDER.map((p) => (
                  <option key={p} value={p}>
                    {PLATFORM_SPECS[p].label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Tone">
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value as Tone)}
                style={{ ...inputStyle, width: "auto" }}
              >
                {TONE_ORDER.map((t) => (
                  <option key={t} value={t}>
                    {TONE_LABELS[t]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Language">
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as Language)}
                style={{ ...inputStyle, width: "auto" }}
              >
                {LANGUAGE_ORDER.map((l) => (
                  <option key={l} value={l}>
                    {LANGUAGE_LABELS[l]}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field
            label="Keywords (optional)"
            hint="Comma, semicolon or newline separated — used in descriptions, hashtags and SEO."
          >
            <input
              value={keywordsText}
              onChange={(e) => setKeywordsText(e.target.value)}
              placeholder="bread, starter, crust"
              style={inputStyle}
            />
          </Field>

          <div className="row" style={{ gap: 8, marginTop: 4 }}>
            <button type="button" className="btn btn-primary" onClick={() => generate()}>
              <Sparkles size={14} /> Generate
            </button>
            <button type="button" className="btn btn-ghost" onClick={regenerate}>
              <RefreshCw size={14} /> Regenerate
            </button>
          </div>

          <div className="muted small" style={{ marginTop: 12, lineHeight: 1.5 }}>
            <strong>
              {spec.label}: {spec.titleField} ≤ {spec.titleLimit}, description ≤{" "}
              {spec.descriptionLimit}, hashtags ≤ {spec.hashtagLimit}.
            </strong>{" "}
            {spec.note ?? "Limits follow the platform's published documentation where available."}
          </div>
        </div>

        {/* ------------------------------- results ----------------------------- */}
        <div style={{ flex: "2 1 440px", minWidth: 300 }}>
          {!bundle ? (
            <div className="card" style={{ padding: 24, textAlign: "center" }}>
              <div className="muted">
                Nothing generated yet. Enter a topic and press Generate — all work happens offline.
              </div>
            </div>
          ) : (
            <>
              {resultCard(
                `Titles — ${spec.titleField}`,
                listRows("title", bundle.titles, spec.titleLimit, "title"),
              )}
              {resultCard(
                "Descriptions",
                listRows("description", bundle.descriptions, spec.descriptionLimit, "desc"),
              )}
              {resultCard(
                "Hashtags",
                <div>
                  <div
                    style={{
                      display: "flex",
                      gap: 8,
                      alignItems: "flex-start",
                      justifyContent: "space-between",
                    }}
                  >
                    <span style={{ overflowWrap: "anywhere" }}>
                      {bundle.hashtags.join(" ")}
                    </span>
                    <span style={{ display: "flex", gap: 6, alignItems: "center", flex: "none" }}>
                      <span className="mono small" style={{ color: "var(--text-tertiary)" }}>
                        {bundle.hashtags.length}/{spec.hashtagLimit}
                      </span>
                      {copyBtn("hashtags", bundle.hashtags.join(" "))}
                    </span>
                  </div>
                  <div className="muted small" style={{ marginTop: 6 }}>
                    Derived from your keywords plus platform conventions (e.g. TikTok extras),
                    deduplicated and capped at the platform limit.
                  </div>
                </div>,
              )}
              {resultCard(
                "Media prompts (image / video / thumbnail)",
                <div>
                  {(
                    [
                      ["Image", bundle.prompts.image],
                      ["Video", bundle.prompts.video],
                      ["Thumbnail", bundle.prompts.thumbnail],
                    ] as const
                  ).map(([kind, value]) => (
                    <div key={kind} style={{ marginBottom: 8 }}>
                      <div
                        style={{
                          display: "flex",
                          gap: 8,
                          alignItems: "flex-start",
                          justifyContent: "space-between",
                        }}
                      >
                        <span style={{ flex: 1, minWidth: 0 }}>
                          <strong className="small">{kind}</strong>{" "}
                          <span className="muted small">({bundle.prompts.aspect})</span>
                          <div style={{ overflowWrap: "anywhere" }}>{value}</div>
                        </span>
                        <span style={{ flex: "none" }}>
                          {copyBtn(`prompt-${kind}`, value)}
                        </span>
                      </div>
                    </div>
                  ))}
                  <div className="muted small">
                    Prompts are written in English — the working convention for image/video
                    models — with your topic as the subject.
                  </div>
                </div>,
              )}
              {resultCard(
                "SEO meta",
                <div>
                  <div
                    style={{
                      display: "flex",
                      gap: 8,
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                      marginBottom: 8,
                    }}
                  >
                    <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>
                      <strong className="small">Title</strong>
                      <div>{bundle.seo.metaTitle}</div>
                    </span>
                    <span style={{ display: "flex", gap: 6, alignItems: "center", flex: "none" }}>
                      <Counter value={bundle.seo.metaTitle} limit={spec.seoTitleLimit} />
                      {copyBtn("seo-title", bundle.seo.metaTitle)}
                    </span>
                  </div>
                  <div
                    style={{
                      display: "flex",
                      gap: 8,
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                      marginBottom: 8,
                    }}
                  >
                    <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>
                      <strong className="small">Description</strong>
                      <div>{bundle.seo.metaDescription}</div>
                    </span>
                    <span style={{ display: "flex", gap: 6, alignItems: "center", flex: "none" }}>
                      <Counter
                        value={bundle.seo.metaDescription}
                        limit={spec.seoDescriptionLimit}
                      />
                      {copyBtn("seo-description", bundle.seo.metaDescription)}
                    </span>
                  </div>
                  <div
                    style={{
                      display: "flex",
                      gap: 8,
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                    }}
                  >
                    <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>
                      <strong className="small">Slug</strong>
                      <div className="mono">{bundle.seo.slug}</div>
                    </span>
                    <span style={{ flex: "none" }}>{copyBtn("slug", bundle.seo.slug)}</span>
                  </div>
                </div>,
              )}
            </>
          )}
        </div>
      </div>

      {/* ------------------------------- history ------------------------------ */}
      <section className="section">
        <div className="section-head">
          <div>
            <h2 className="section-title">Session history</h2>
            <p className="section-sub">
              {history.length} variant{history.length === 1 ? "" : "s"} generated this session —
              kept in memory only, cleared when you reload.
            </p>
          </div>
        </div>
        <div className="card" style={{ padding: 14 }}>
          {history.length === 0 ? (
            <div className="muted small">
              Generate something and every variant will be listed here for quick copying.
            </div>
          ) : (
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {history.map((h) => (
                <li key={h.id} style={{ marginBottom: 8 }}>
                  <div
                    style={{
                      display: "flex",
                      gap: 8,
                      alignItems: "flex-start",
                      justifyContent: "space-between",
                    }}
                  >
                    <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>
                      <span className="chip" style={{ marginRight: 6, pointerEvents: "none" }}>
                        {KIND_LABELS[h.kind] ?? h.kind}
                      </span>
                      {h.text}
                    </span>
                    <span style={{ flex: "none" }}>{copyBtn(`hist-${h.id}`, h.text)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <div className="muted small" style={{ marginTop: 4 }}>
        Tip: every field is clamped on a word boundary to stay inside the platform limit, so the
        counters never exceed the published maximum.
      </div>
    </div>
  );
}

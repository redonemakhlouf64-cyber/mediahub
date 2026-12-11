/**
 * Subtitle parsing / serialisation / timing — pure functions, no DOM.
 * Supports SubRip (.srt) and WebVTT (.vtt) including common dialects:
 * comma/decimal separators, BOM, numeric cue ids, VTT headers/settings.
 */

export interface Cue {
  id: number;
  start: number; // seconds
  end: number; // seconds
  text: string;
  /** WebVTT settings e.g. "align:start position:20%" — preserved on round-trip. */
  settings?: string;
}

export type SubFormat = "srt" | "vtt";

const TS_SRT = /^(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})\s*-->\s*(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})(.*)$/;
const TS_VTT = /^(\d{1,2}):(\d{2}):(\d{2})\.(\d{1,3})\s*-->\s*(\d{1,2}):(\d{2}):(\d{2})\.(\d{1,3})(.*)$/;

function partsToSeconds(
  h: string,
  m: string,
  s: string,
  ms: string,
): number {
  const frac = ms.padEnd(3, "0").slice(0, 3);
  return (
    Number(h) * 3600 + Number(m) * 60 + Number(s) + Number(frac) / 1000
  );
}

export function formatTimestamp(sec: number, sep: "," | "." = ","): string {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  const total = Math.round(sec * 1000);
  const ms = total % 1000;
  const s = Math.floor(total / 1000) % 60;
  const m = Math.floor(total / 60000) % 60;
  const h = Math.floor(total / 3600000);
  const pad = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)}${sep}${pad(ms, 3)}`;
}

export function parseTimestamp(ts: string): number {
  const m = ts.trim().match(/^(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})$/);
  if (!m) throw new Error(`Invalid timestamp: ${ts}`);
  return partsToSeconds(m[1], m[2], m[3], m[4]);
}

/** Parse SRT or VTT content. Format is auto-detected, or forced. */
export function parseSubtitles(
  content: string,
  forceFormat?: SubFormat,
): { cues: Cue[]; format: SubFormat } {
  const text = content.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const isVtt =
    forceFormat === "vtt" || (forceFormat !== "srt" && /^WEBVTT\b/m.test(text));
  const body = isVtt ? text.replace(/^WEBVTT.*(?:\n|$)/, "") : text;

  const lines = body.split("\n");
  const cues: Cue[] = [];
  let i = 0;
  let nextId = 1;

  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i++;
      continue;
    }
    // Optional numeric id line (SRT) — skip it
    let tsLineIdx = i;
    if (/^\d+$/.test(line) && i + 1 < lines.length) {
      tsLineIdx = i + 1;
    }
    const tsLine = lines[tsLineIdx].trim();
    // Accept either dialect per line (dialect-mixing tolerance)
    const m = tsLine.match(TS_VTT) ?? tsLine.match(TS_SRT);
    if (!m) {
      i++;
      continue;
    }
    const start = partsToSeconds(m[1], m[2], m[3], m[4]);
    const end = partsToSeconds(m[5], m[6], m[7], m[8]);
    const settings = m[9]?.trim() || undefined;
    const textLines: string[] = [];
    let j = tsLineIdx + 1;
    while (j < lines.length && lines[j].trim() !== "") {
      textLines.push(lines[j]);
      j++;
    }
    if (textLines.length === 0 && !(end > start)) {
      i = j + 1;
      continue;
    }
    cues.push({
      id: nextId++,
      start,
      end,
      text: textLines.join("\n").trimEnd(),
      ...(settings ? { settings } : {}),
    });
    i = j + 1;
  }

  return { cues, format: isVtt ? "vtt" : "srt" };
}

export function serializeSRT(cues: Cue[]): string {
  return cues
    .map(
      (c, idx) =>
        `${idx + 1}\n${formatTimestamp(c.start, ",")} --> ${formatTimestamp(c.end, ",")}\n${c.text}`,
    )
    .join("\n\n") + (cues.length ? "\n" : "");
}

export function serializeVTT(cues: Cue[]): string {
  const head = "WEBVTT\n\n";
  return (
    head +
    cues
      .map(
        (c) =>
          `${formatTimestamp(c.start, ".")} --> ${formatTimestamp(c.end, ".")}${c.settings ? " " + c.settings : ""}\n${c.text}`,
      )
      .join("\n\n") +
    (cues.length ? "\n" : "")
  );
}

export function serialize(cues: Cue[], format: SubFormat): string {
  return format === "vtt" ? serializeVTT(cues) : serializeSRT(cues);
}

/* ------------------------------------------------------------ timing tools */

export function shift(cues: Cue[], deltaSeconds: number): Cue[] {
  return cues.map((c) => ({
    ...c,
    start: Math.max(0, c.start + deltaSeconds),
    end: Math.max(0, c.end + deltaSeconds),
  }));
}

/** Scale all timings (e.g. video speed change) keeping order. */
export function rescale(cues: Cue[], factor: number): Cue[] {
  return cues.map((c) => ({
    ...c,
    start: c.start * factor,
    end: c.end * factor,
  }));
}

export function sortByTime(cues: Cue[]): Cue[] {
  return [...cues].sort((a, b) => a.start - b.start || a.end - b.end);
}

export interface CueIssue {
  index: number;
  kind: "overlap" | "negative" | "zero-length" | "too-short" | "too-long" | "gap";
  message: string;
}

/** Validate cue timing; returns human-readable issues. */
export function validateCues(cues: Cue[]): CueIssue[] {
  const issues: CueIssue[] = [];
  const sorted = sortByTime(cues);
  sorted.forEach((c, idx) => {
    if (c.end <= c.start) {
      issues.push({ index: c.id, kind: "zero-length", message: `Cue ${c.id}: end ≤ start.` });
    }
    const dur = c.end - c.start;
    if (dur > 0 && dur < 0.3) {
      issues.push({ index: c.id, kind: "too-short", message: `Cue ${c.id}: under 0.3s.` });
    }
    if (dur > 8) {
      issues.push({ index: c.id, kind: "too-long", message: `Cue ${c.id}: longer than 8s.` });
    }
    if (idx > 0) {
      const prev = sorted[idx - 1];
      if (c.start < prev.end) {
        issues.push({ index: c.id, kind: "overlap", message: `Cue ${c.id} overlaps cue ${prev.id}.` });
      } else if (c.start - prev.end > 5) {
        issues.push({ index: c.id, kind: "gap", message: `Cue ${c.id}: >5s gap after cue ${prev.id}.` });
      }
    }
  });
  return issues;
}

/** The cue visible at time t (last matching wins). */
export function cueAt(cues: Cue[], t: number): Cue | null {
  let found: Cue | null = null;
  for (const c of cues) {
    if (t >= c.start && t < c.end) found = c;
  }
  return found;
}

/** Merge cues that are too fragmented: join when gap < minGap seconds. */
export function mergeCues(cues: Cue[], minGap = 0.12): Cue[] {
  const sorted = sortByTime(cues);
  const out: Cue[] = [];
  for (const c of sorted) {
    const prev = out[out.length - 1];
    if (prev && c.start - prev.end <= minGap) {
      prev.end = Math.max(prev.end, c.end);
      prev.text = `${prev.text} ${c.text}`.trim();
    } else {
      out.push({ ...c });
    }
  }
  return out.map((c, i) => ({ ...c, id: i + 1 }));
}

/** Split a cue at time t (both halves keep proportionate text). */
export function splitCue(cues: Cue[], id: number, at: number): Cue[] {
  const out: Cue[] = [];
  for (const c of cues) {
    if (c.id !== id || at <= c.start || at >= c.end) {
      out.push(c);
      continue;
    }
    const words = c.text.split(/\s+/);
    const cut = Math.max(1, Math.round((at - c.start) / (c.end - c.start) * words.length));
    out.push({ ...c, end: at, text: words.slice(0, cut).join(" ") });
    out.push({ ...c, id: c.id + 0.5, start: at, text: words.slice(cut).join(" ") });
  }
  return renumber(sortByTime(out));
}

export function renumber(cues: Cue[]): Cue[] {
  return sortByTime(cues).map((c, i) => ({ ...c, id: i + 1 }));
}

/* ------------------------------------------------------- style & rendering */

export interface SubtitleStyle {
  fontFamily: string;
  fontSize: number; // px at 1080p reference, scaled by video height
  color: string;
  background: string; // rgba() or "transparent"
  bold: boolean;
  italic: boolean;
  outline: number; // px stroke
  outlineColor: string;
  position: "bottom" | "top" | "middle";
  marginPct: number; // % from the chosen edge
}

export const DEFAULT_STYLE: SubtitleStyle = {
  fontFamily: "system-ui, sans-serif",
  fontSize: 42,
  color: "#ffffff",
  background: "rgba(0,0,0,0.55)",
  bold: true,
  italic: false,
  outline: 2,
  outlineColor: "#000000",
  position: "bottom",
  marginPct: 6,
};

/** Scale the reference-font size to an actual video height. */
export function scaledFontSize(style: SubtitleStyle, videoHeight: number): number {
  return Math.max(10, Math.round((style.fontSize / 1080) * videoHeight));
}

/* ------------------------------------------------------------ bidirectional */

/** Unicode ranges written right-to-left (Arabic, Hebrew, Syriac, Thaana…). */
function isRtlScript(cp: number): boolean {
  return (
    (cp >= 0x0590 && cp <= 0x05ff) || // Hebrew
    (cp >= 0x0600 && cp <= 0x06ff) || // Arabic
    (cp >= 0x0700 && cp <= 0x074f) || // Syriac
    (cp >= 0x0750 && cp <= 0x077f) || // Arabic Supplement
    (cp >= 0x0780 && cp <= 0x07bf) || // Thaana
    (cp >= 0x07c0 && cp <= 0x07ff) || // NKo
    (cp >= 0x0800 && cp <= 0x083f) || // Samaritan
    (cp >= 0x0840 && cp <= 0x085f) || // Mandaic
    (cp >= 0x08a0 && cp <= 0x08ff) || // Arabic Extended-A
    (cp >= 0xfb1d && cp <= 0xfdff) || // Hebrew/Arabic presentation forms
    (cp >= 0xfe70 && cp <= 0xfeff) // Arabic presentation forms-B
  );
}

/**
 * Bidi rule P2/P3: the first *strong* character decides the paragraph
 * direction. Weak/neutral characters (digits — including Arabic-Indic —,
 * punctuation, whitespace, tashkeel marks) never decide, so “123 مرحبا”
 * correctly resolves to RTL and “hello مرحبا” to LTR. Used to set `dir` on
 * cue editors and the burn-in preview so Arabic shapes and orders properly.
 */
export function detectDirection(text: string): "rtl" | "ltr" {
  for (const ch of text) {
    if (/[\s\p{N}\p{P}\p{S}\p{M}]/u.test(ch)) continue;
    return isRtlScript(ch.codePointAt(0) ?? 0) ? "rtl" : "ltr";
  }
  return "ltr";
}

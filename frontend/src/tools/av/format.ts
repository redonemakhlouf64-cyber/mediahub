/**
 * Formatting & parsing helpers shared by the AV tools.
 *
 * Everything here is pure so it can be unit-tested without a DOM.
 */

export function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

/** Human byte size, e.g. `1.4 MB`. */
export function formatBytes(n: number): string {
  if (!Number.isFinite(n) || n < 0) return "—";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let v = n;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v >= 10 || i === 0 ? Math.round(v) : v.toFixed(1)} ${units[i]}`;
}

/** Byte size without spaces — safe for filenames, e.g. `1.4MB`. */
export function formatBytesCompact(n: number): string {
  return formatBytes(n).replace(/\s+/g, "");
}

/** `m:ss` (or `h:mm:ss` for long media). */
export function formatTimestamp(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
    : `${m}:${String(s).padStart(2, "0")}`;
}

/** Short stamp with tenths, e.g. `0:03.4` — used on contact-sheet labels. */
export function formatTimestampTenth(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00.0";
  const whole = Math.floor(sec);
  const tenth = Math.floor((sec - whole) * 10 + 1e-9);
  return `${formatTimestamp(whole)}.${tenth}`;
}

/** Parse one timestamp token: `12`, `12.5`, `1:23`, `1:02:03.25`. */
export function parseTimestamp(token: string): number | null {
  const t = token.trim();
  if (t === "") return null;
  const hms = /^(?:(\d+):)?(\d{1,2}):(\d{1,2}(?:\.\d+)?)$/.exec(t);
  if (hms) {
    const h = hms[1] !== undefined ? Number(hms[1]) : 0;
    return h * 3600 + Number(hms[2]) * 60 + Number(hms[3]);
  }
  const ms = /^(\d+):(\d{1,2}(?:\.\d+)?)$/.exec(t);
  if (ms) return Number(ms[1]) * 60 + Number(ms[2]);
  if (/^\d+(\.\d+)?$/.test(t)) return Number(t);
  return null;
}

export interface ParsedTimestamps {
  times: number[];
  /** Tokens that could not be parsed (reported honestly, never silently dropped). */
  errors: string[];
}

/** Parse a comma/whitespace separated timestamp list. */
export function parseTimestamps(input: string): ParsedTimestamps {
  const tokens = input.split(/[\s,;]+/).filter(Boolean);
  const times: number[] = [];
  const errors: string[] = [];
  for (const tok of tokens) {
    const t = parseTimestamp(tok);
    if (t === null) errors.push(tok);
    else times.push(t);
  }
  return { times, errors };
}

/** Strip path fragments, control characters and characters illegal on Windows/macOS. */
export function sanitizeDownloadName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "file";
  const cleaned = base
    // eslint-disable-next-line no-control-regex -- control chars are illegal in filenames/text
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/^\.+/, "")
    .replace(/[<>:"|?*]/g, "_")
    .trim();
  return (cleaned || "file").slice(0, 180);
}

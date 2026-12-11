/**
 * Smart-renamer pattern engine (pure).
 *
 * Tokens: {name} {index} {index:000} {date} {width} {height} {duration}s
 * {type} {size}. Unknown numeric metadata resolves to 0 so names stay
 * deterministic; unknown tokens are left visible in the preview.
 */

import { formatBytesCompact } from "./format";

export interface RenameMeta {
  /** Original filename including extension. */
  name: string;
  /** File last-modified timestamp (ms). */
  lastModified: number;
  /** File size in bytes. */
  size: number;
  width?: number;
  height?: number;
  durationSec?: number;
}

export interface RenameResult {
  old: string;
  new: string;
}

export function splitName(name: string): { base: string; ext: string } {
  const slash = Math.max(name.lastIndexOf("/"), name.lastIndexOf("\\"));
  const leaf = slash >= 0 ? name.slice(slash + 1) : name;
  const dot = leaf.lastIndexOf(".");
  if (dot <= 0) return { base: leaf, ext: "" };
  return { base: leaf.slice(0, dot), ext: leaf.slice(dot + 1) };
}

function padIndex(index: number, width: number): string {
  const s = String(Math.max(0, Math.floor(index)));
  return s.length >= width ? s : "0".repeat(width - s.length) + s;
}

function dateStamp(ms: number): string {
  const d = new Date(Number.isFinite(ms) ? ms : 0);
  if (Number.isNaN(d.getTime())) return "1970-01-01";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0";
  return String(Math.round(sec * 100) / 100);
}

/** Expand a pattern for one file. `{index:000}` pads to the zero count. */
export function expandPattern(pattern: string, meta: RenameMeta, index: number): string {
  const { base, ext } = splitName(meta.name);
  return pattern.replace(/\{(\w+)(?::([^}]+))?\}/g, (match, token: string, fmt?: string) => {
    switch (token) {
      case "name":
        return base;
      case "index":
        return padIndex(index, fmt ? Math.max(1, fmt.length) : 1);
      case "date":
        return dateStamp(meta.lastModified);
      case "width":
        return String(meta.width ?? 0);
      case "height":
        return String(meta.height ?? 0);
      case "duration":
        return formatDuration(meta.durationSec ?? 0);
      case "type":
        return ext.toLowerCase();
      case "size":
        return formatBytesCompact(meta.size);
      default:
        return match; // unknown token stays visible instead of vanishing
    }
  });
}

/** Make a string safe as a filename part on Windows/macOS/Linux. */
export function sanitizeRenamePart(value: string): string {
  const cleaned = value
    // eslint-disable-next-line no-control-regex -- control chars are illegal in filenames/text
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[<>:"/\\|?*]/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, "")
    .replace(/\.+$/, "");
  return cleaned.slice(0, 150);
}

/**
 * De-duplicate names (case-insensitive) by appending ` (n)` before the
 * extension: `photo.jpg` → `photo (1).jpg`.
 */
export function resolveConflicts(names: string[]): string[] {
  const seen = new Map<string, number>();
  const out: string[] = [];
  for (const name of names) {
    const key = name.toLowerCase();
    const count = seen.get(key) ?? 0;
    seen.set(key, count + 1);
    if (count === 0) {
      out.push(name);
      continue;
    }
    const { base, ext } = splitName(name);
    let candidate = `${base} (${count})${ext ? `.${ext}` : ""}`;
    let n = count;
    while (seen.has(candidate.toLowerCase())) {
      n++;
      candidate = `${base} (${n})${ext ? `.${ext}` : ""}`;
    }
    seen.set(candidate.toLowerCase(), 1);
    out.push(candidate);
  }
  return out;
}

export interface PlanOptions {
  /** Append " (n)" suffixes when expanded names collide (default true). */
  resolveConflicts?: boolean;
}

/** Full rename plan: expand, sanitize, optionally de-duplicate. */
export function planRenames(
  metas: RenameMeta[],
  pattern: string,
  startIndex: number,
  opts: PlanOptions = {},
): RenameResult[] {
  const expanded = metas.map((meta, i) => {
    const name = sanitizeRenamePart(expandPattern(pattern, meta, startIndex + i));
    const { ext } = splitName(meta.name);
    const withExt = ext && !name.toLowerCase().endsWith(`.${ext.toLowerCase()}`)
      ? `${name}.${ext}`
      : name;
    return { old: meta.name, new: withExt || "renamed" };
  });
  const unique =
    opts.resolveConflicts === false
      ? expanded.map((e) => e.new)
      : resolveConflicts(expanded.map((e) => e.new));
  return expanded.map((e, i) => ({ old: e.old, new: unique[i] }));
}

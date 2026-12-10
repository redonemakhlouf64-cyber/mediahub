/** Tiny typed localStorage wrapper with namespacing and safe JSON parsing. */

const NS = "kaleido.v1.";

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(NS + key);
    if (raw == null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(NS + key, JSON.stringify(value));
  } catch {
    /* quota or private mode — storage is a convenience, never a requirement */
  }
}

export const store = { read, write };

/* ------------------------------ theme ------------------------------ */
export type Theme = "dark" | "light";

export function getTheme(): Theme {
  return read<Theme>("theme", "dark");
}

export function setTheme(theme: Theme): void {
  document.documentElement.setAttribute("data-theme", theme);
  write("theme", theme);
}

/* --------------------------- favorites ---------------------------- */
export function getFavorites(): string[] {
  return read<string[]>("favorites", []);
}

export function toggleFavorite(toolId: string): string[] {
  const favs = getFavorites();
  const next = favs.includes(toolId)
    ? favs.filter((f) => f !== toolId)
    : [...favs, toolId];
  write("favorites", next);
  return next;
}

/* --------------------- recent projects (local) --------------------- */
export interface RecentProject {
  id: string;
  name: string;
  kind: string;
  openedAt: number;
}

export function getRecents(): RecentProject[] {
  return read<RecentProject[]>("recents", []);
}

export function pushRecent(p: Omit<RecentProject, "openedAt">): RecentProject[] {
  const list = getRecents().filter((r) => r.id !== p.id);
  const next = [{ ...p, openedAt: Date.now() }, ...list].slice(0, 8);
  write("recents", next);
  return next;
}

/* --------------------------- history ------------------------------ */
export interface HistoryEntry {
  id: string;
  toolId: string;
  toolName: string;
  fileName: string;
  at: number;
  outcome: "completed" | "failed" | "cancelled";
}

export function getHistory(): HistoryEntry[] {
  return read<HistoryEntry[]>("history", []);
}

export function pushHistory(h: Omit<HistoryEntry, "id" | "at">): HistoryEntry[] {
  const next = [
    { ...h, id: crypto.randomUUID(), at: Date.now() },
    ...getHistory(),
  ].slice(0, 200);
  write("history", next);
  return next;
}

/* ------------------------ storage quota --------------------------- */
export interface QuotaPrefs {
  maxFileBytes: number; // per-file limit, bytes
  maxQueueDepth: number;
}

export const DEFAULT_QUOTA: QuotaPrefs = {
  maxFileBytes: 2 * 1024 * 1024 * 1024, // 2 GiB
  maxQueueDepth: 20,
};

export function getQuota(): QuotaPrefs {
  return { ...DEFAULT_QUOTA, ...read<Partial<QuotaPrefs>>("quota", {}) };
}

export function setQuota(q: QuotaPrefs): void {
  write("quota", q);
}

/**
 * Autosave — debounced persistence of the project to localStorage.
 *
 * Key: "kaleido.v1.videoProject". Stores the same envelope as an exported
 * project file (assets without their session-scoped blob URLs).
 */

import { buildProjectFile, parseProjectFile, ProjectFileError } from "./serialize";
import type { MediaAsset, Project } from "./types";

export const AUTOSAVE_KEY = "kaleido.v1.videoProject";
export const AUTOSAVE_DEBOUNCE_MS = 600;

export interface AutosaveEntry {
  project: Project;
  assets: MediaAsset[];
  savedAt: string;
}

/** Persist immediately (call from the debounced effect). */
export function saveAutosave(project: Project, assets: readonly MediaAsset[]): void {
  try {
    const file = buildProjectFile(project, assets);
    localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(file));
  } catch {
    /* quota exceeded or private mode — autosave is best-effort */
  }
}

/** Read a previously autosaved project, or null when absent/corrupt. */
export function loadAutosave(): AutosaveEntry | null {
  try {
    const raw = localStorage.getItem(AUTOSAVE_KEY);
    if (raw == null) return null;
    const { project, assets } = parseProjectFile(raw);
    const savedAt = readSavedAt(raw);
    return { project, assets, savedAt };
  } catch (e) {
    if (e instanceof ProjectFileError) return null;
    return null;
  }
}

function readSavedAt(raw: string): string {
  try {
    const parsed = JSON.parse(raw) as { savedAt?: unknown };
    return typeof parsed.savedAt === "string" ? parsed.savedAt : "";
  } catch {
    return "";
  }
}

export function clearAutosave(): void {
  try {
    localStorage.removeItem(AUTOSAVE_KEY);
  } catch {
    /* ignore */
  }
}

export function hasAutosave(): boolean {
  try {
    return localStorage.getItem(AUTOSAVE_KEY) != null;
  } catch {
    return false;
  }
}

export function formatSavedAt(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "earlier";
  const diff = (Date.now() - t) / 1000;
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} h ago`;
  return new Date(t).toLocaleString();
}

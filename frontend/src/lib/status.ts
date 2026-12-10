import type { ImplementationStatus, ToolCategory } from "../types";

export const STATUS_LABEL: Record<ImplementationStatus, string> = {
  IMPLEMENTED: "Implemented",
  IMPLEMENTED_WITH_LIMITATIONS: "Implemented · limitations",
  EXPERIMENTAL: "Experimental",
  REQUIRES_GPU: "Requires GPU",
  REQUIRES_BACKEND: "Requires backend",
  BLOCKED: "Blocked",
  NOT_IMPLEMENTED: "Not implemented",
};

export const STATUS_CLASS: Record<ImplementationStatus, string> = {
  IMPLEMENTED: "pill pill-ok",
  IMPLEMENTED_WITH_LIMITATIONS: "pill pill-warn",
  EXPERIMENTAL: "pill pill-info",
  REQUIRES_GPU: "pill pill-ai",
  REQUIRES_BACKEND: "pill pill-ai",
  BLOCKED: "pill pill-err",
  NOT_IMPLEMENTED: "pill pill-muted",
};

export const CATEGORY_LABEL: Record<ToolCategory, string> = {
  video: "Video",
  image: "Image",
  audio: "Audio",
  ai: "AI",
  download: "Download",
  design: "Design",
  subtitle: "Subtitles",
  tools: "Utilities",
};

export const CATEGORY_VAR: Record<ToolCategory, string> = {
  video: "var(--cat-video)",
  image: "var(--cat-image)",
  audio: "var(--cat-audio)",
  ai: "var(--cat-ai)",
  download: "var(--cat-download)",
  design: "var(--cat-design)",
  subtitle: "var(--cat-subtitle)",
  tools: "var(--cat-tools)",
};

/** Statuses that are honestly usable end-to-end today. */
export function isUsable(status: ImplementationStatus): boolean {
  return status === "IMPLEMENTED" || status === "IMPLEMENTED_WITH_LIMITATIONS";
}

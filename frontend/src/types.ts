/**
 * Kaleido Studio — core shared types.
 *
 * ImplementationStatus is the honesty system: every tool in the registry
 * must carry one of these states. Nothing may be labelled IMPLEMENTED
 * unless a real pipeline exists behind it.
 */

export type ImplementationStatus =
  | "IMPLEMENTED"
  | "IMPLEMENTED_WITH_LIMITATIONS"
  | "EXPERIMENTAL"
  | "REQUIRES_GPU"
  | "REQUIRES_BACKEND"
  | "BLOCKED"
  | "NOT_IMPLEMENTED";

export type ToolCategory =
  | "video"
  | "image"
  | "audio"
  | "ai"
  | "download"
  | "design"
  | "subtitle"
  | "tools";

export type RuntimeKind =
  | "browser"
  | "backend"
  | "hybrid"
  | "none";

export interface Tool {
  /** Stable id used in routes, favorites, telemetry-free analytics. */
  id: string;
  name: string;
  description: string;
  category: ToolCategory;
  /** Lucide icon name resolved at render time (see iconMap). */
  icon: string;
  /** Route path, e.g. "/tools/qr-generator". */
  route: string;
  status: ImplementationStatus;
  runtime: RuntimeKind;
  /** Whether GPU improves speed/quality meaningfully. */
  gpuUseful: boolean;
  /** Short honest note shown on the tool page. */
  statusNote?: string;
  /** Keywords for global search. */
  keywords?: string[];
  /** Grouping used on the homepage / catalog. */
  group: "studio" | "core" | "utility" | "ai";
}

export type JobState =
  | "queued"
  | "running"
  | "completed"
  | "failed"
  | "cancelled";

export interface MediaFile {
  id: string;
  name: string;
  size: number;
  type: string;
  lastModified: number;
  /** Object URL for local preview — revoked on cleanup. */
  previewUrl?: string;
  kind: "video" | "audio" | "image" | "document" | "unknown";
  /** Probed dimensions/duration when available. */
  meta?: {
    width?: number;
    height?: number;
    durationSec?: number;
  };
}

export interface UploadRecord {
  file: MediaFile;
  progress: number; // 0..100
  state: JobState;
  error?: string;
  startedAt: number;
  finishedAt?: number;
}

export interface ProcessingJob {
  id: string;
  toolId: string;
  title: string;
  detail?: string;
  state: JobState;
  progress: number; // 0..100
  startedAt: number;
  finishedAt?: number;
  error?: string;
  resultUrl?: string;
  resultName?: string;
}

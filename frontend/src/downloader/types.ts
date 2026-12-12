import type { LucideIcon } from "lucide-react";

/**
 * Truthful provider statuses — mirrors the backend vocabulary in
 * `backend/app/providers/base.py` one-to-one (a unit test keeps the two
 * lists in lockstep).
 */
export type ProviderStatus =
  | "available"
  | "limited"
  | "backend_required"
  | "temp_unavailable"
  | "unsupported"
  | "auth_required";

export const PROVIDER_STATUSES: readonly ProviderStatus[] = [
  "available",
  "limited",
  "backend_required",
  "temp_unavailable",
  "unsupported",
  "auth_required",
];

/** One download source, in its own module so a broken one cannot take the rest down. */
export interface ProviderDef {
  id: string;
  name: string;
  icon: LucideIcon;
  patterns: RegExp[];
  /** Current truthful status (overridden by the backend when it is online). */
  status: ProviderStatus;
  /** i18n key for the short honest note shown under the name. */
  noteKey: string;
  /** Official service link offered when we cannot process the URL. */
  official?: string;
  /** True → this app transfers the file browser-native (with progress). */
  browserNative: boolean;
  /** True → metadata can be fetched browser-native (CORS-enabled API). */
  browserMetadata?: boolean;
}

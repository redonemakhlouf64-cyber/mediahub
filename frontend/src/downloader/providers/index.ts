import type { ProviderDef, ProviderStatus } from "../types";
import { direct } from "./direct";
import { archive } from "./archive";
import { youtube } from "./youtube";
import { tiktok } from "./tiktok";
import { instagram } from "./instagram";
import { facebook } from "./facebook";
import { reddit } from "./reddit";
import { x } from "./x";
import { pinterest } from "./pinterest";
import { vimeo } from "./vimeo";
import { dailymotion } from "./dailymotion";
import { twitch } from "./twitch";
import { soundcloud } from "./soundcloud";
import { tumblr } from "./tumblr";
import { threads } from "./threads";
import { linkedin } from "./linkedin";

/**
 * Provider registry: URL → owning source.
 *
 * Detection is pure and local (works offline); statuses are truthful
 * static values that the backend overrides when it is connected — the
 * backend is the runtime source of truth for availability.
 */
export const PROVIDERS: ProviderDef[] = [
  direct,
  archive,
  youtube,
  tiktok,
  instagram,
  facebook,
  reddit,
  x,
  pinterest,
  vimeo,
  dailymotion,
  twitch,
  soundcloud,
  tumblr,
  threads,
  linkedin,
];

/** Detect the provider for an http(s) URL, or null when no module claims it. */
export function detectProvider(raw: string): ProviderDef | null {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    const host = u.hostname.toLowerCase();
    // Host patterns (platforms) win over path patterns (direct media files).
    return (
      PROVIDERS.find((p) => p.patterns.some((rx) => rx.test(host))) ??
      PROVIDERS.find((p) => p.patterns.some((rx) => rx.test(u.href))) ??
      null
    );
  } catch {
    return null;
  }
}

/** Status payload served by `GET /api/download/providers`. */
export interface RemoteProvider {
  id: string;
  status: ProviderStatus;
}

/** Merge backend-reported statuses (runtime truth) over the static registry. */
export function mergeRemoteStatuses(
  providers: ProviderDef[],
  remote: RemoteProvider[],
): ProviderDef[] {
  const map = new Map(remote.map((r) => [r.id, r.status]));
  return providers.map((p) => {
    const status = map.get(p.id);
    return status && status !== p.status ? { ...p, status } : p;
  });
}

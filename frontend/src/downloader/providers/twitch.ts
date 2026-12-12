import type { ProviderDef } from "../types";
import { Twitch } from "lucide-react";

/** Twitch — own module: one broken provider cannot break detection. */
export const twitch: ProviderDef = {
  id: "twitch",
  name: "Twitch",
  icon: Twitch,
  patterns: [/(^|\.)twitch\.tv$/],
  status: "backend_required",
  noteKey: "dl.note.twitch",
  official: "https://www.twitch.tv",
  browserNative: false,
};

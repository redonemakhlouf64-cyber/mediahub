import type { ProviderDef } from "../types";
import { AudioLines } from "lucide-react";

/** SoundCloud — own module: one broken provider cannot break detection. */
export const soundcloud: ProviderDef = {
  id: "soundcloud",
  name: "SoundCloud",
  icon: AudioLines,
  patterns: [/(^|\.)soundcloud\.com$/],
  status: "backend_required",
  noteKey: "dl.note.soundcloud",
  official: "https://soundcloud.com",
  browserNative: false,
};

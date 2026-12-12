import type { ProviderDef } from "../types";
import { Youtube } from "lucide-react";

/** YouTube — own module: one broken provider cannot break detection. */
export const youtube: ProviderDef = {
  id: "youtube",
  name: "YouTube",
  icon: Youtube,
  patterns: [/(^|\.)youtube\.com$/, /(^|\.)youtu\.be$/],
  status: "backend_required",
  noteKey: "dl.note.youtube",
  official: "https://www.youtube.com",
  browserNative: false,
};

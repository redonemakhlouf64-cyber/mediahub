import type { ProviderDef } from "../types";
import { Film } from "lucide-react";

/** Vimeo — own module: one broken provider cannot break detection. */
export const vimeo: ProviderDef = {
  id: "vimeo",
  name: "Vimeo",
  icon: Film,
  patterns: [/(^|\.)vimeo\.com$/],
  status: "backend_required",
  noteKey: "dl.note.vimeo",
  official: "https://vimeo.com",
  browserNative: false,
};

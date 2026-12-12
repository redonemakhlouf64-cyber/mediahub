import type { ProviderDef } from "../types";
import { Instagram } from "lucide-react";

/** Instagram — own module: one broken provider cannot break detection. */
export const instagram: ProviderDef = {
  id: "instagram",
  name: "Instagram",
  icon: Instagram,
  patterns: [/(^|\.)instagram\.com$/],
  status: "backend_required",
  noteKey: "dl.note.instagram",
  official: "https://www.instagram.com",
  browserNative: false,
};

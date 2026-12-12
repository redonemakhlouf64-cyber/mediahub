import type { ProviderDef } from "../types";
import { Linkedin } from "lucide-react";

/** LinkedIn — own module: one broken provider cannot break detection. */
export const linkedin: ProviderDef = {
  id: "linkedin",
  name: "LinkedIn",
  icon: Linkedin,
  patterns: [/(^|\.)linkedin\.com$/, /(^|\.)lnkd\.in$/],
  status: "auth_required",
  noteKey: "dl.note.linkedin",
  official: "https://www.linkedin.com",
  browserNative: false,
};

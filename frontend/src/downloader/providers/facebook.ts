import type { ProviderDef } from "../types";
import { Facebook } from "lucide-react";

/** Facebook — own module: one broken provider cannot break detection. */
export const facebook: ProviderDef = {
  id: "facebook",
  name: "Facebook",
  icon: Facebook,
  patterns: [/(^|\.)facebook\.com$/, /(^|\.)fb\.watch$/],
  status: "backend_required",
  noteKey: "dl.note.facebook",
  official: "https://www.facebook.com",
  browserNative: false,
};

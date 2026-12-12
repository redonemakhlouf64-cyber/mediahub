import type { ProviderDef } from "../types";
import { Twitter } from "lucide-react";

/** X / Twitter — own module: one broken provider cannot break detection. */
export const x: ProviderDef = {
  id: "x",
  name: "X / Twitter",
  icon: Twitter,
  patterns: [/(^|\.)twitter\.com$/, /(^|\.)x\.com$/, /(^|\.)t\.co$/],
  status: "backend_required",
  noteKey: "dl.note.x",
  official: "https://x.com",
  browserNative: false,
};

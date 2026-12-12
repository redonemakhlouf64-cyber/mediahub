import type { ProviderDef } from "../types";
import { Pin } from "lucide-react";

/** Pinterest — own module: one broken provider cannot break detection. */
export const pinterest: ProviderDef = {
  id: "pinterest",
  name: "Pinterest",
  icon: Pin,
  patterns: [/(^|\.)pinterest\.[a-z.]+$/, /(^|\.)pin\.it$/],
  status: "backend_required",
  noteKey: "dl.note.pinterest",
  official: "https://www.pinterest.com",
  browserNative: false,
};

import type { ProviderDef } from "../types";
import { Newspaper } from "lucide-react";

/** Tumblr — own module: one broken provider cannot break detection. */
export const tumblr: ProviderDef = {
  id: "tumblr",
  name: "Tumblr",
  icon: Newspaper,
  patterns: [/(^|\.)tumblr\.com$/],
  status: "backend_required",
  noteKey: "dl.note.tumblr",
  official: "https://www.tumblr.com",
  browserNative: false,
};

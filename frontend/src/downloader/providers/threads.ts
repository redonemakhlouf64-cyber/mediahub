import type { ProviderDef } from "../types";
import { AtSign } from "lucide-react";

/** Threads — own module: one broken provider cannot break detection. */
export const threads: ProviderDef = {
  id: "threads",
  name: "Threads",
  icon: AtSign,
  patterns: [/(^|\.)threads\.net$/],
  status: "unsupported",
  noteKey: "dl.note.threads",
  official: "https://www.threads.net",
  browserNative: false,
};

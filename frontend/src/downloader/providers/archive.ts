import type { ProviderDef } from "../types";
import { Archive } from "lucide-react";

/** Internet Archive — public metadata API (verified `Access-Control-Allow-Origin: *`). */
export const archive: ProviderDef = {
  id: "archive",
  name: "Public Media Archives",
  icon: Archive,
  patterns: [/(^|\.)archive\.org$/],
  status: "available",
  noteKey: "dl.note.archive",
  official: "https://archive.org",
  browserNative: true,
  browserMetadata: true,
};

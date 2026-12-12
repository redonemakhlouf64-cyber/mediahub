import type { ProviderDef } from "../types";
import { Video } from "lucide-react";

/** TikTok — own module: one broken provider cannot break detection. */
export const tiktok: ProviderDef = {
  id: "tiktok",
  name: "TikTok",
  icon: Video,
  patterns: [/(^|\.)tiktok\.com$/, /(^|\.)vm\.tiktok\.com$/],
  status: "backend_required",
  noteKey: "dl.note.tiktok",
  official: "https://www.tiktok.com",
  browserNative: false,
};

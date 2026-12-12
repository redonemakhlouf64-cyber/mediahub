import type { ProviderDef } from "../types";
import { MessageCircle } from "lucide-react";

/** Reddit — own module: one broken provider cannot break detection. */
export const reddit: ProviderDef = {
  id: "reddit",
  name: "Reddit",
  icon: MessageCircle,
  patterns: [/(^|\.)reddit\.com$/, /(^|\.)redd\.it$/],
  status: "backend_required",
  noteKey: "dl.note.reddit",
  official: "https://www.reddit.com",
  browserNative: false,
};

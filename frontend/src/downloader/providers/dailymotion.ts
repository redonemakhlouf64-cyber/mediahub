import type { ProviderDef } from "../types";
import { MonitorPlay } from "lucide-react";

/** Dailymotion — own module: one broken provider cannot break detection. */
export const dailymotion: ProviderDef = {
  id: "dailymotion",
  name: "Dailymotion",
  icon: MonitorPlay,
  patterns: [/(^|\.)dailymotion\.com$/, /(^|\.)dai\.ly$/],
  status: "backend_required",
  noteKey: "dl.note.dailymotion",
  official: "https://www.dailymotion.com",
  browserNative: false,
};

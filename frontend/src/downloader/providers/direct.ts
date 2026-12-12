import type { ProviderDef } from "../types";
import { FileDown } from "lucide-react";

/** Direct media URLs — browser-native transfer with progress. */
export const direct: ProviderDef = {
  id: "direct",
  name: "Direct media URL",
  icon: FileDown,
  patterns: [
    /\.(mp4|webm|mkv|mov|m4v|avi|mp3|wav|ogg|oga|flac|m4a|aac|jpg|jpeg|png|webp|gif|avif|pdf)(\?|#|$)/i,
  ],
  status: "limited",
  noteKey: "dl.note.direct",
  browserNative: true,
};

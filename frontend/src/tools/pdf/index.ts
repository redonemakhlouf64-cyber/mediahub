import type { ComponentType } from "react";
import { PdfImage } from "./PdfImage";

/** PDF tools: image → PDF writer (browser-native). */
export const TOOL_UI_PDF: Record<string, ComponentType> = {
  "pdf-image": PdfImage,
};

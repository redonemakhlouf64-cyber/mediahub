import type { ComponentType } from "react";
import { QrTool } from "./qr/QrTool";
import { GifMaker } from "./gif/GifMaker";
import { GifVideoConverter } from "./gif/GifVideoConverter";
import { MetadataInspector } from "./metadata/MetadataInspector";
import { ExifViewer } from "./exif/ExifViewer";

/**
 * Media utilities area: QR generation, GIF encode/decode, metadata & EXIF.
 * Each entry maps a registry tool id to its real, local-only workspace.
 */
export const TOOL_UI_MEDIA: Record<string, ComponentType> = {
  "qr-generator": QrTool,
  "gif-maker": GifMaker,
  "gif-to-video": GifVideoConverter,
  "metadata-inspector": MetadataInspector,
  "exif-viewer": ExifViewer,
};

import type { ComponentType } from "react";
import { registerImageRunners } from "./common/jobsBridge";
import { ImageConverter } from "./converter/ImageConverter";
import { ImageCompressor } from "./compressor/ImageCompressor";
import { Filters } from "./filters/Filters";
import { ColorPalette } from "./palette/ColorPalette";
import { AspectConverter } from "./aspect/AspectConverter";
import { DuplicateDetector } from "./duplicates/DuplicateDetector";
import { StickerMaker } from "./sticker/StickerMaker";
import { ThumbnailMaker } from "./thumbnail/ThumbnailMaker";

// Register the long-job runners as soon as the image area is imported, so the
// shared queue can execute conversion, compression, filtering, reframing,
// hashing, sticker export and thumbnail rendering.
registerImageRunners();

/** Image utilities: convert, compress, filter, palette, reframe, dedupe, stickers, thumbnails. */
export const TOOL_UI_IMAGE: Record<string, ComponentType> = {
  "image-converter": ImageConverter,
  "image-compressor": ImageCompressor,
  filters: Filters,
  "color-palette": ColorPalette,
  "aspect-converter": AspectConverter,
  "duplicate-detector": DuplicateDetector,
  "sticker-maker": StickerMaker,
  "thumbnail-maker": ThumbnailMaker,
};

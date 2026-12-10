/**
 * Pure geometry for the Aspect Ratio Converter.
 *
 * All functions return plain rectangles so the fit / fill / pad / crop
 * modes can be unit-tested without a canvas (`__tests__/geometry.test.ts`).
 */

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface RatioPreset {
  id: string;
  label: string;
  w: number;
  h: number;
}

/** Common social/video ratios. `custom` is handled by `parseRatio`. */
export const RATIO_PRESETS: readonly RatioPreset[] = [
  { id: "1:1", label: "Square 1:1", w: 1, h: 1 },
  { id: "4:5", label: "Portrait 4:5", w: 4, h: 5 },
  { id: "3:4", label: "Portrait 3:4", w: 3, h: 4 },
  { id: "16:9", label: "Widescreen 16:9", w: 16, h: 9 },
  { id: "9:16", label: "Vertical 9:16", w: 9, h: 16 },
  { id: "21:9", label: "Ultrawide 21:9", w: 21, h: 9 },
] as const;

/**
 * Parse "16:9", "16/9" or a plain decimal like "1.78" into a ratio.
 * Returns null for empty, zero or non-numeric input.
 */
export function parseRatio(text: string): { w: number; h: number } | null {
  const t = text.trim();
  if (!t) return null;
  const m = /^(\d+(?:\.\d+)?)\s*[:/]\s*(\d+(?:\.\d+)?)$/.exec(t);
  if (m) {
    const w = Number(m[1]);
    const h = Number(m[2]);
    if (w > 0 && h > 0) return { w, h };
    return null;
  }
  const dec = Number(t);
  if (Number.isFinite(dec) && dec > 0) return { w: dec, h: 1 };
  return null;
}

/**
 * Output canvas size for a ratio given a fixed output width.
 * Height is derived from the ratio and rounded to whole pixels (min 1).
 */
export function targetDims(
  ratioW: number,
  ratioH: number,
  outWidth: number,
): { width: number; height: number } {
  if (!(ratioW > 0) || !(ratioH > 0)) throw new Error("Ratio must be positive.");
  if (!(outWidth > 0)) throw new Error("Output width must be positive.");
  return {
    width: Math.max(1, Math.round(outWidth)),
    height: Math.max(1, Math.round((outWidth * ratioH) / ratioW)),
  };
}

/**
 * "Fit" / "pad": scale the source to fit entirely inside the box and centre
 * it. Never crops, never enlarges beyond the box.
 */
export function fitBox(srcW: number, srcH: number, boxW: number, boxH: number): Rect {
  if (srcW <= 0 || srcH <= 0 || boxW <= 0 || boxH <= 0) {
    throw new Error("Dimensions must be positive.");
  }
  const scale = Math.min(boxW / srcW, boxH / srcH);
  const width = srcW * scale;
  const height = srcH * scale;
  return {
    x: (boxW - width) / 2,
    y: (boxH - height) / 2,
    width,
    height,
  };
}

/**
 * "Cover" placement of a source into a box (scales up to cover, may overflow).
 * Used by drawImage-style rendering; the caller clips to the box.
 */
export function coverBox(srcW: number, srcH: number, boxW: number, boxH: number): Rect {
  if (srcW <= 0 || srcH <= 0 || boxW <= 0 || boxH <= 0) {
    throw new Error("Dimensions must be positive.");
  }
  const scale = Math.max(boxW / srcW, boxH / srcH);
  const width = srcW * scale;
  const height = srcH * scale;
  return {
    x: (boxW - width) / 2,
    y: (boxH - height) / 2,
    width,
    height,
  };
}

/**
 * "Fill": source crop rectangle of the box's aspect that covers the box.
 * `focusX` / `focusY` (0..1) pick which part survives the crop — 0.5 centres.
 */
export function coverRect(
  srcW: number,
  srcH: number,
  boxW: number,
  boxH: number,
  focusX = 0.5,
  focusY = 0.5,
): Rect {
  if (srcW <= 0 || srcH <= 0 || boxW <= 0 || boxH <= 0) {
    throw new Error("Dimensions must be positive.");
  }
  const scale = Math.max(boxW / srcW, boxH / srcH);
  const width = Math.min(srcW, boxW / scale);
  const height = Math.min(srcH, boxH / scale);
  return {
    x: Math.min(Math.max((srcW - width) * focusX, 0), srcW - width),
    y: Math.min(Math.max((srcH - height) * focusY, 0), srcH - height),
    width,
    height,
  };
}

/**
 * "Crop": the largest rectangle of `ratioW:ratioH` that fits inside the
 * source, positioned by focus (0..1). Never upscales — the crop is then
 * drawn into the output box.
 */
export function focusCropRect(
  srcW: number,
  srcH: number,
  ratioW: number,
  ratioH: number,
  focusX = 0.5,
  focusY = 0.5,
): Rect {
  if (srcW <= 0 || srcH <= 0 || !(ratioW > 0) || !(ratioH > 0)) {
    throw new Error("Dimensions and ratio must be positive.");
  }
  const target = ratioW / ratioH;
  const source = srcW / srcH;
  let width: number;
  let height: number;
  if (source > target) {
    height = srcH;
    width = srcH * target;
  } else {
    width = srcW;
    height = srcW / target;
  }
  return {
    x: Math.min(Math.max((srcW - width) * focusX, 0), srcW - width),
    y: Math.min(Math.max((srcH - height) * focusY, 0), srcH - height),
    width,
    height,
  };
}

/**
 * Compute the draw instructions for one image → one output canvas.
 * Shared by the aspect converter's fit / fill / pad / crop modes.
 */
export interface ComposePlan {
  /** Output canvas size. */
  out: { width: number; height: number };
  /** Where to draw the source image inside the canvas (may overflow for fill). */
  draw: Rect;
  /** Source crop rectangle (identity rect when nothing is cropped). */
  source: Rect;
}

export type ComposeMode = "fit" | "fill" | "pad" | "crop";

export function planCompose(
  srcW: number,
  srcH: number,
  mode: ComposeMode,
  outWidth: number,
  ratioW: number,
  ratioH: number,
  focusX = 0.5,
  focusY = 0.5,
): ComposePlan {
  const out = targetDims(ratioW, ratioH, outWidth);
  const full: Rect = { x: 0, y: 0, width: srcW, height: srcH };
  switch (mode) {
    case "fit":
    case "pad":
      return { out, draw: fitBox(srcW, srcH, out.width, out.height), source: full };
    case "fill": {
      const crop = coverRect(srcW, srcH, out.width, out.height, focusX, focusY);
      return {
        out,
        draw: { x: 0, y: 0, width: out.width, height: out.height },
        source: crop,
      };
    }
    case "crop": {
      const crop = focusCropRect(srcW, srcH, ratioW, ratioH, focusX, focusY);
      return {
        out,
        draw: { x: 0, y: 0, width: out.width, height: out.height },
        source: crop,
      };
    }
  }
}

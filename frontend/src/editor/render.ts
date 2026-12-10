/**
 * Shared geometry + text helpers used by BOTH the DOM preview and the canvas
 * exporter so that what you see while editing matches what the exported
 * WebM contains.
 */

import type { CanvasSize, Clip, MediaAsset, TextStyle } from "./model/types";
import { defaultTextStyle } from "./model/defaults";
import { textLayout, textStyleToFont } from "./model/timeline";

/** Fitted (contain) size of a media asset on the canvas, before `transform.scale`. */
export function mediaFitSize(
  asset: Pick<MediaAsset, "width" | "height">,
  canvas: CanvasSize,
): { width: number; height: number } {
  const aw = asset.width > 0 ? asset.width : canvas.width;
  const ah = asset.height > 0 ? asset.height : canvas.height;
  const k = Math.min(canvas.width / aw, canvas.height / ah);
  return { width: aw * k, height: ah * k };
}

/** Center point (canvas px) of a clip's transform, shared by preview/export. */
export function clipCenter(clip: Clip, canvas: CanvasSize): { cx: number; cy: number } {
  return {
    cx: canvas.width / 2 + (clip.transform.x / 100) * canvas.width,
    cy: canvas.height / 2 + (clip.transform.y / 100) * canvas.height,
  };
}

export interface TextBlock {
  lines: string[];
  fontSizePx: number;
  lineH: number;
  /** Canvas-px center y of the whole block. */
  blockCenterY: number;
  /** Canvas-px center y of the FIRST line. */
  firstLineCenterY: number;
  /** Anchor x (left/center/right edge depending on align). */
  x: number;
  align: "left" | "center" | "right";
  font: string;
  style: TextStyle;
  /** Horizontal padding around background plates, in px. */
  platePadX: number;
}

/** Multi-line layout for a text clip — identical math for preview and export. */
export function textBlock(clip: Clip, canvas: CanvasSize): TextBlock {
  const base = textLayout(clip, canvas.width, canvas.height);
  const style = clip.text?.style ?? defaultTextStyle();
  const raw = clip.text?.value ?? "";
  const lines = raw.length > 0 ? raw.split("\n") : [""];
  const lineH = base.fontSizePx * 1.2;
  const blockH = Math.max(lineH, lines.length * lineH);
  const align = base.textAlign === "left" ? "left" : base.textAlign === "right" ? "right" : "center";
  return {
    lines,
    fontSizePx: base.fontSizePx,
    lineH,
    blockCenterY: base.y,
    firstLineCenterY: base.y - blockH / 2 + lineH / 2,
    x: base.x,
    align,
    font: textStyleToFont(style, base.fontSizePx),
    style,
    platePadX: base.fontSizePx * 0.25,
  };
}

/** Inline style for a media layer (video/image) in the DOM preview. */
export function mediaLayerStyle(
  asset: Pick<MediaAsset, "width" | "height">,
  clip: Clip,
  canvas: CanvasSize,
  opacity: number,
  filterCss: string,
): React.CSSProperties {
  const fit = mediaFitSize(asset, canvas);
  const { cx, cy } = clipCenter(clip, canvas);
  const c = clip.crop;
  return {
    position: "absolute",
    left: cx,
    top: cy,
    width: fit.width * clip.transform.scale,
    height: fit.height * clip.transform.scale,
    transform: `translate(-50%, -50%) rotate(${clip.transform.rotation}deg)`,
    // inset(top right bottom left) — mirrors the exporter's ctx.clip() rect.
    clipPath: c
      ? `inset(${(c.y * 100).toFixed(4)}% ${((1 - c.x - c.w) * 100).toFixed(4)}% ${(
          (1 - c.y - c.h) *
          100
        ).toFixed(4)}% ${(c.x * 100).toFixed(4)}%)`
      : undefined,
    opacity,
    filter: filterCss || undefined,
    objectFit: "contain",
  };
}

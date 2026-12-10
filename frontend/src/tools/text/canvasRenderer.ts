/**
 * Canvas renderer for the Text Studio.
 *
 * Applies the same preset data as the DOM preview (gradient fill, stroke,
 * shadow, background pill, alignment, tracking, case) to a 2D canvas so the
 * current animation frame can be exported as a PNG. Word-by-word highlight
 * frames are drawn word by word with per-word alpha; typewriter frames draw
 * only the revealed characters.
 *
 * jsdom has no canvas implementation — this module is exercised in the
 * browser, while the pure layout maths is kept in exported helpers.
 */

import type { FrameValues } from "./animation";
import { splitWords } from "./animation";
import type { TextPreset } from "./types";

export interface LayoutOptions {
  /** Wrap width for the text block (px). */
  maxWidth?: number;
  /** Transparent margin around the whole canvas (px). */
  margin?: number;
}

export interface LineBox {
  words: { text: string; x: number; wordIndex: number }[];
  width: number;
  /** Y centre of the line. */
  y: number;
}

export interface Layout {
  lines: LineBox[];
  /** Size of the padded content box (includes background padding). */
  boxWidth: number;
  boxHeight: number;
  paddingX: number;
  paddingY: number;
  /** Baseline-free line height in px. */
  lineHeightPx: number;
  maxWidth: number;
}

function fontString(preset: TextPreset, fontSize: number): string {
  return `${preset.fontStyle} ${preset.fontWeight} ${fontSize}px ${preset.fontFamily}`;
}

/**
 * Wrap words into lines and position them. Pure given a measure function —
 * unit testable without a real canvas.
 */
export function layoutLines(
  words: string[],
  measure: (s: string) => number,
  opts: { maxWidth: number; lineHeightPx: number; paddingX: number; paddingY: number },
): { lines: LineBox[]; boxWidth: number; boxHeight: number } {
  const spaceW = measure(" ");
  const lines: LineBox[] = [];
  let current: { text: string; x: number; wordIndex: number }[] = [];
  let currentW = 0;
  let maxWidthSeen = 0;

  const flush = () => {
    if (current.length === 0) return;
    lines.push({
      words: current,
      width: currentW,
      y: 0, // assigned below
    });
    maxWidthSeen = Math.max(maxWidthSeen, currentW);
    current = [];
    currentW = 0;
  };

  words.forEach((word, idx) => {
    const w = measure(word);
    if (current.length > 0 && currentW + spaceW + w > opts.maxWidth) flush();
    current.push({ text: word, x: current.length > 0 ? currentW + spaceW : 0, wordIndex: idx });
    currentW += (current.length > 1 ? spaceW : 0) + w;
  });
  flush();

  const lineH = opts.lineHeightPx;
  lines.forEach((l, i) => {
    l.y = opts.paddingY + lineH * (i + 0.5);
  });

  const boxWidth = maxWidthSeen + opts.paddingX * 2;
  const boxHeight = lines.length * lineH + opts.paddingY * 2;
  return { lines, boxWidth, boxHeight };
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.arcTo(x + w, y, x + w, y + radius, radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
  ctx.lineTo(x + radius, y + h);
  ctx.arcTo(x, y + h, x, y + h - radius, radius);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}

/** Horizontal draw with manual per-character tracking (no canvas letterSpacing dependency). */
function drawTracked(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  tracking: number,
  mode: "fill" | "stroke",
): void {
  const draw = (s: string, cx: number) => {
    if (mode === "fill") ctx.fillText(s, cx, y);
    else ctx.strokeText(s, cx, y);
  };
  if (tracking === 0) {
    draw(text, x);
    return;
  }
  let cursor = x;
  for (const ch of text) {
    draw(ch, cursor);
    cursor += ctx.measureText(ch).width + tracking;
  }
}

/**
 * Render `text` at animation frame `frame` onto `canvas`.
 *
 * The frame's opacity, letter spacing, revealed characters, per-word alpha
 * AND transform (translate/scale) are all applied, with extra bleed so a
 * mid-animation offset never clips. Returns the pixel size used.
 */
export function renderPresetFrame(
  canvas: HTMLCanvasElement,
  preset: TextPreset,
  text: string,
  frame: FrameValues,
  opts: LayoutOptions = {},
): { width: number; height: number } {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas context unavailable.");

  const margin = opts.margin ?? 24;
  const maxWidth = opts.maxWidth ?? 1080;
  const scale = 2; // export at 2× for crisp text

  const fontSize = preset.fontSize;
  const lineHeightPx = fontSize * preset.lineHeight;
  const paddingX = preset.background ? preset.background.paddingX : 0;
  const paddingY = preset.background ? preset.background.paddingY : 0;
  const trackingPx = frame.letterSpacingEm * fontSize;
  const displayText = preset.uppercase
    ? frame.visibleText.toLocaleUpperCase()
    : frame.visibleText;

  ctx.font = fontString(preset, fontSize);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";

  const words = splitWords(displayText);
  const layout = layoutLines(words, (s) => ctx.measureText(s).width, {
    maxWidth,
    lineHeightPx,
    paddingX,
    paddingY,
  });
  // Never emit a zero-sized canvas (empty typewriter frames).
  const boxW = Math.max(layout.boxWidth, fontSize * 4);
  const boxH = Math.max(layout.boxHeight, lineHeightPx + paddingY * 2);
  const lines = layout.lines;

  // Reserve room for the frame's transform so mid-animation offsets and
  // overshoot scales are never clipped.
  const bleedX =
    Math.abs(frame.translateX) + Math.max(0, boxW * (frame.scale - 1)) / 2 + 2;
  const bleedY =
    Math.abs(frame.translateY) + Math.max(0, boxH * (frame.scale - 1)) / 2 + 2;

  const fullW = Math.ceil(boxW + margin * 2 + bleedX * 2);
  const fullH = Math.ceil(boxH + margin * 2 + bleedY * 2);
  canvas.width = fullW * scale;
  canvas.height = fullH * scale;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, fullW, fullH);

  const boxX = margin + bleedX;
  const boxY = margin + bleedY;
  const centerX = boxX + boxW / 2;
  const centerY = boxY + boxH / 2;

  const setShadow = () => {
    if (preset.shadow) {
      const s = preset.shadow;
      ctx.shadowColor = s.color;
      ctx.shadowBlur = s.blur;
      ctx.shadowOffsetX = s.offsetX;
      ctx.shadowOffsetY = s.offsetY;
    } else {
      ctx.shadowColor = "transparent";
      ctx.shadowBlur = 0;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
    }
  };
  const clearShadow = () => {
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
  };

  ctx.save();
  ctx.translate(centerX + frame.translateX, centerY + frame.translateY);
  ctx.scale(frame.scale, frame.scale);
  ctx.translate(-centerX, -centerY);

  // Background plate — fades with the text, exactly like the DOM preview,
  // and never carries the text shadow.
  if (preset.background) {
    const bg = preset.background;
    ctx.save();
    clearShadow();
    ctx.globalAlpha = frame.opacity;
    ctx.fillStyle = bg.color;
    roundRectPath(ctx, boxX, boxY, boxW, boxH, bg.radius);
    ctx.fill();
    ctx.restore();
  }

  const contentX = boxX + paddingX;
  const contentW = boxW - paddingX * 2;

  const lineStartX = (lineW: number): number => {
    if (preset.textAlign === "left") return contentX;
    if (preset.textAlign === "right") return contentX + contentW - lineW;
    return contentX + (contentW - lineW) / 2;
  };

  ctx.fillStyle = preset.color;
  if (preset.gradient) {
    const rad = (preset.gradient.angle * Math.PI) / 180;
    const dx = (Math.cos(rad) * boxW) / 2;
    const dy = (Math.sin(rad) * boxH) / 2;
    const grad = ctx.createLinearGradient(centerX - dx, centerY - dy, centerX + dx, centerY + dy);
    preset.gradient.stops
      .slice()
      .sort((a, b) => a.at - b.at)
      .forEach((st) => grad.addColorStop(Math.max(0, Math.min(1, st.at / 100)), st.color));
    ctx.fillStyle = grad;
  }

  const wordCount = splitWords(text).length;
  const perWordAlpha = frame.wordOpacities.length === wordCount && wordCount > 0;

  const strokePass = preset.strokeWidth > 0;
  if (strokePass) {
    ctx.lineWidth = preset.strokeWidth * 2;
    ctx.lineJoin = "round";
    ctx.miterLimit = 2;
    ctx.strokeStyle = preset.strokeColor;
  }

  const drawLinePass = (line: LineBox, mode: "fill" | "stroke", wordAlpha?: number[]) => {
    const startX = lineStartX(line.width);
    line.words.forEach((word) => {
      const alpha = wordAlpha ? (wordAlpha[word.wordIndex] ?? 1) : 1;
      if (alpha <= 0.001) return;
      ctx.globalAlpha = alpha * frame.opacity;
      drawTracked(ctx, word.text, startX + word.x, line.y, trackingPx, mode);
    });
    ctx.globalAlpha = 1;
  };

  const alphas = perWordAlpha ? frame.wordOpacities : undefined;

  // The shadow is drawn exactly once: by the widest silhouette (the stroke
  // when one exists, otherwise the fill), so fade/word alpha is respected.
  setShadow();
  if (strokePass) for (const line of lines) drawLinePass(line, "stroke", alphas);
  if (strokePass) clearShadow();
  for (const line of lines) drawLinePass(line, "fill", alphas);

  ctx.restore();

  return { width: fullW, height: fullH };
}

/** Render a preset frame to a PNG blob (transparent margin included). */
export async function renderPresetToBlob(
  preset: TextPreset,
  text: string,
  frame: FrameValues,
  opts: LayoutOptions = {},
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  renderPresetFrame(canvas, preset, text, frame, opts);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );
  if (!blob) throw new Error("PNG encoding failed in this browser.");
  return blob;
}

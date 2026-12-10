/**
 * Canvas renderer for the Thumbnail Maker.
 *
 * Draws a `Scene` (produced by the pure `resolveScene`) onto a canvas:
 * background → base image (cover-cropped into its slot) → panels →
 * gradients → shapes → stroked/filled/wrapped text. Kept separate from
 * `templates.ts` so all geometry math stays unit-testable without a canvas.
 */

import type { Scene, SceneShape, SceneText } from "./templates";

export type RenderSource = ImageBitmap | HTMLImageElement;

function fillBackground(ctx: CanvasRenderingContext2D, scene: Scene): void {
  ctx.fillStyle = scene.background;
  ctx.fillRect(0, 0, scene.width, scene.height);
}

/** Draw `image` cover-style (centre-cropped) into `rect`. */
function drawCover(
  ctx: CanvasRenderingContext2D,
  image: RenderSource,
  rect: { x: number; y: number; width: number; height: number },
): void {
  const iw = image.width;
  const ih = image.height;
  if (iw <= 0 || ih <= 0) return;
  const scale = Math.max(rect.width / iw, rect.height / ih);
  const sw = rect.width / scale;
  const sh = rect.height / scale;
  const sx = (iw - sw) / 2;
  const sy = (ih - sh) / 2;
  ctx.drawImage(image, sx, sy, sw, sh, rect.x, rect.y, rect.width, rect.height);
}

/** CSS-like linear gradient. Angle: 90 = top → bottom (per templates.ts). */
function gradientFill(
  ctx: CanvasRenderingContext2D,
  g: { x: number; y: number; width: number; height: number; from: string; to: string; angle: number },
): CanvasGradient {
  const a = (g.angle * Math.PI) / 180;
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  const len = Math.abs(g.width * dx) + Math.abs(g.height * dy);
  const cx = g.x + g.width / 2;
  const cy = g.y + g.height / 2;
  const grad = ctx.createLinearGradient(
    cx - (dx * len) / 2,
    cy - (dy * len) / 2,
    cx + (dx * len) / 2,
    cy + (dy * len) / 2,
  );
  grad.addColorStop(0, g.from);
  grad.addColorStop(1, g.to);
  return grad;
}

function drawShape(ctx: CanvasRenderingContext2D, s: SceneShape): void {
  ctx.save();
  if (s.kind === "line") {
    ctx.strokeStyle = s.stroke;
    ctx.lineWidth = Math.max(1, s.strokeWidth);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(s.x + s.width, s.y + s.height);
    ctx.stroke();
    ctx.restore();
    return;
  }

  ctx.beginPath();
  if (s.kind === "rect") {
    ctx.rect(s.x, s.y, s.width, s.height);
  } else {
    ctx.ellipse(s.x + s.width / 2, s.y + s.height / 2, s.width / 2, s.height / 2, 0, 0, Math.PI * 2);
  }
  if (s.fill && s.fill !== "transparent") {
    ctx.fillStyle = s.fill;
    ctx.fill();
  }
  if (s.strokeWidth > 0 && s.stroke && s.stroke !== "transparent") {
    ctx.strokeStyle = s.stroke;
    ctx.lineWidth = s.strokeWidth;
    ctx.stroke();
  }
  ctx.restore();
}

/** Greedy word wrap; over-long words are hard-broken per character. */
function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const paragraphs = text.split("\n");
  const out: string[] = [];
  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let line = "";
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth || !line) {
        if (!line && ctx.measureText(word).width > maxWidth) {
          // hard-break a single word that cannot fit
          let chunk = "";
          for (const ch of word) {
            if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
              out.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          line = chunk;
        } else {
          line = candidate;
        }
      } else {
        out.push(line);
        line = word;
      }
    }
    if (line) out.push(line);
  }
  return out.length > 0 ? out : [""];
}

function drawText(ctx: CanvasRenderingContext2D, t: SceneText): void {
  if (!t.text.trim()) return;
  let fontPx = t.fontPx;
  let lines: string[] = [];
  let lineH = 0;

  // Auto-fit: shrink (bounded) until the block fits its box height.
  for (let i = 0; i < 24; i += 1) {
    ctx.font = `${t.weight} ${fontPx}px ${t.family}`;
    lines = wrapText(ctx, t.text, t.width);
    lineH = fontPx * 1.16;
    const needed = lines.length * lineH;
    if (needed <= t.height || fontPx <= 10) break;
    fontPx = Math.max(10, fontPx * 0.92);
  }

  ctx.font = `${t.weight} ${fontPx}px ${t.family}`;
  ctx.textAlign = t.align;
  ctx.textBaseline = "alphabetic";

  const totalH = lines.length * lineH;
  let y: number;
  if (t.valign === "top") y = t.y + fontPx;
  else if (t.valign === "bottom") y = t.y + t.height - totalH + fontPx;
  else y = t.y + (t.height - totalH) / 2 + fontPx;

  const x = t.align === "left" ? t.x : t.align === "center" ? t.x + t.width / 2 : t.x + t.width;

  for (const line of lines) {
    if (t.strokeWidth > 0 && t.strokeColor && t.strokeColor !== "transparent") {
      ctx.lineJoin = "round";
      ctx.lineWidth = t.strokeWidth;
      ctx.strokeStyle = t.strokeColor;
      ctx.strokeText(line, x, y);
    }
    ctx.fillStyle = t.color;
    ctx.fillText(line, x, y);
    y += lineH;
  }
}

/**
 * Render a resolved scene (optionally over a base image) onto `canvas`.
 * The canvas is resized to the scene's dimensions.
 */
export function renderScene(
  canvas: HTMLCanvasElement,
  scene: Scene,
  image: RenderSource | null,
): void {
  canvas.width = scene.width;
  canvas.height = scene.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D is unavailable in this browser.");

  fillBackground(ctx, scene);
  if (image && scene.imageRect) drawCover(ctx, image, scene.imageRect);
  for (const p of scene.panels) {
    ctx.fillStyle = p.fill;
    ctx.fillRect(p.x, p.y, p.width, p.height);
  }
  for (const g of scene.gradients) {
    ctx.fillStyle = gradientFill(ctx, g);
    ctx.fillRect(g.x, g.y, g.width, g.height);
  }
  for (const s of scene.shapes) drawShape(ctx, s);
  for (const t of scene.texts) drawText(ctx, t);
}

/**
 * Canvas image pipeline for the batch processor: convert, resize, compress.
 * Sizing math lives in ../imageOps (pure, unit-tested); this module does
 * the DOM pixel work.
 */

import { computeTargetSize, swapExtension, clampQuality, type ResizeMode } from "../imageOps";

export type OutputFormat = "png" | "jpeg" | "webp";

export interface ImageRenderSpec {
  format: OutputFormat;
  /** 1..100 — ignored by PNG (lossless). */
  quality: number;
  resize?: {
    mode: ResizeMode;
    value: number;
    maxWidth?: number;
    maxHeight?: number;
    allowUpscale?: boolean;
  };
}

export interface ImageRenderResult {
  blob: Blob;
  width: number;
  height: number;
  name: string;
}

const MIME: Record<OutputFormat, string> = {
  png: "image/png",
  jpeg: "image/jpeg",
  webp: "image/webp",
};

export function loadImageElement(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    const done = () => {
      URL.revokeObjectURL(url);
    };
    img.onload = () => {
      done();
      resolve(img);
    };
    img.onerror = () => {
      done();
      reject(new Error(`“${file.name}” could not be decoded as an image by this browser.`));
    };
    img.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error(`The browser failed to encode ${mime}.`));
      },
      mime,
      mime === "image/png" ? undefined : quality,
    );
  });
}

/** Draw → (optional resize) → encode. Returns the actual output blob. */
export async function renderImage(
  file: File,
  spec: ImageRenderSpec,
  onStage?: (pct: number, detail: string) => void,
): Promise<ImageRenderResult> {
  onStage?.(20, `Decoding ${file.name}…`);
  const img = await loadImageElement(file);
  const quality = clampQuality(spec.quality);

  let targetW = img.naturalWidth;
  let targetH = img.naturalHeight;
  if (spec.resize) {
    onStage?.(50, "Computing target size…");
    const size = computeTargetSize(img.naturalWidth, img.naturalHeight, spec.resize.mode, spec.resize.value, {
      maxWidth: spec.resize.maxWidth,
      maxHeight: spec.resize.maxHeight,
      allowUpscale: spec.resize.allowUpscale,
    });
    targetW = size.width;
    targetH = size.height;
  }

  onStage?.(65, `Rendering ${targetW}×${targetH}…`);
  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D is not available in this browser.");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, targetW, targetH);

  onStage?.(82, `Encoding ${spec.format.toUpperCase()}…`);
  const blob = await canvasToBlob(canvas, MIME[spec.format], quality / 100);
  return { blob, width: targetW, height: targetH, name: swapExtension(file.name, spec.format) };
}

/** Default output format when the user says "keep". */
export function formatFor(sourceType: string): OutputFormat {
  if (sourceType === "image/jpeg" || sourceType === "image/jpg") return "jpeg";
  if (sourceType === "image/webp") return "webp";
  return "png";
}

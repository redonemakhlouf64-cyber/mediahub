/**
 * Image → frame helpers shared by the GIF tools.
 *
 * Everything here is honest about what a browser can and cannot do: decoding
 * goes through the browser's own image decoder (createImageBitmap or <img>),
 * rasterising needs a 2D canvas, and any missing capability throws a
 * plain-language error that the UI shows instead of pretending it worked.
 */
import type { GifFrame } from "./gif-encoder";

export interface FrameOptions {
  /** Longest side cap in pixels; larger images are scaled down (default 512). */
  maxDim?: number;
  /** Frame delay for the produced frame (default 100 ms). */
  delayMs?: number;
}

export interface FilesToFramesResult {
  frames: GifFrame[];
  /** Per-file failures — the caller shows these instead of hiding them. */
  errors: string[];
  /** True when at least one image was scaled down to fit `maxDim`. */
  scaled: boolean;
}

function requireCanvas(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error(
      "This browser has no 2D canvas, so images cannot be rasterised here. " +
        "SVG-based tools on this page still work.",
    );
  }
  return canvas;
}

interface LoadedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  release: () => void;
}

/** Decode an image file with the browser's own decoder. */
async function loadImage(file: File): Promise<LoadedImage> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      return { source: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close() };
    } catch {
      // Fall through to the <img> route — some formats need it.
    }
  }

  if (typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
    throw new Error(
      `Cannot decode "${file.name}": this environment has no image decoder ` +
        "(neither createImageBitmap nor object URLs are available).",
    );
  }

  const url = URL.createObjectURL(file);
  try {
    const img = document.createElement("img");
    img.decoding = "async";
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () =>
        reject(
          new Error(
            `Could not decode "${file.name}" — this browser does not support that image format.`,
          ),
        );
      img.src = url;
    });
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, release: () => undefined };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Decode one image file into an RGBA frame, scaled to fit `maxDim`. */
export async function fileToFrame(
  file: File,
  opts: FrameOptions = {},
): Promise<GifFrame> {
  return (await fileToFrameInfo(file, opts)).frame;
}

/** As `fileToFrame`, but also reports whether the image had to be scaled. */
export async function fileToFrameInfo(
  file: File,
  opts: FrameOptions = {},
): Promise<{ frame: GifFrame; scaled: boolean }> {
  const maxDim = opts.maxDim ?? 512;
  const delayMs = opts.delayMs ?? 100;
  const image = await loadImage(file);
  try {
    if (image.width < 1 || image.height < 1) {
      throw new Error(`Could not read the pixel dimensions of "${file.name}".`);
    }
    const scale = Math.min(1, maxDim / Math.max(image.width, image.height));
    const width = Math.max(1, Math.round(image.width * scale));
    const height = Math.max(1, Math.round(image.height * scale));

    const canvas = requireCanvas();
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("This browser has no 2D canvas.");
    ctx.drawImage(image.source, 0, 0, width, height);
    const pixels = ctx.getImageData(0, 0, width, height);
    return {
      frame: { rgba: pixels.data, width, height, delayMs },
      scaled: scale < 1,
    };
  } finally {
    image.release();
  }
}

/**
 * Decode many image files in order. Files that fail are reported in `errors`
 * while the rest still come through — one bad file never silently blanks the
 * whole animation.
 */
export async function filesToFrames(
  files: readonly File[],
  opts: FrameOptions = {},
): Promise<FilesToFramesResult> {
  const frames: GifFrame[] = [];
  const errors: string[] = [];
  let scaled = false;

  for (const file of files) {
    try {
      const result = await fileToFrameInfo(file, opts);
      frames.push(result.frame);
      scaled = scaled || result.scaled;
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e));
    }
  }

  return { frames, errors, scaled };
}

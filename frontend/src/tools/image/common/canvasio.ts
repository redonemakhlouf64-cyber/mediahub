/**
 * Canvas decode/encode helpers shared by every image tool.
 *
 * Browser-only (never called from jsdom tests). Two honesty guarantees live
 * here:
 *  - `supportsEncoding` feature-detects by *really* encoding a probe canvas
 *    and checking the returned blob's MIME type, because browsers silently
 *    fall back to PNG for formats they don't support.
 *  - `measureBlob` re-decodes the encoded output so reported dimensions come
 *    from the actual file, not from what we asked the encoder for.
 */

export type ImageSource = ImageBitmap | HTMLImageElement;

/** Decode a blob to a drawable source (createImageBitmap, <img> fallback). */
export async function decodeImage(src: Blob): Promise<ImageSource> {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(src);
    } catch {
      // fall through to <img> decoding
    }
  }
  const url = URL.createObjectURL(src);
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("This file could not be decoded as an image."));
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export interface CanvasHandle {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
}

/** Create a 2D canvas; throws when the browser denies a context. */
export function createCanvas(width: number, height: number): CanvasHandle {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas 2D is unavailable in this browser.");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  return { canvas, ctx };
}

/**
 * Encode a canvas to a blob, *verifying* the encoder honoured the requested
 * MIME type (unsupported formats silently come back as PNG otherwise).
 */
export async function encodeCanvas(
  canvas: HTMLCanvasElement,
  mime: string,
  quality = 0.92,
): Promise<Blob> {
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((b) => resolve(b), mime, quality);
  });
  if (!blob) throw new Error(`Encoding to ${mime} failed — try a different format.`);
  if (blob.type && blob.type !== mime) {
    throw new Error(
      `This browser cannot encode ${mime} (it produced ${blob.type || "nothing"} instead).`,
    );
  }
  return blob;
}

const supportCache = new Map<string, Promise<boolean>>();

/**
 * Feature-detect encoding support by performing a real 2×2 encode and
 * checking the resulting blob type. Cached per MIME type.
 */
export function supportsEncoding(mime: string): Promise<boolean> {
  let probe = supportCache.get(mime);
  if (!probe) {
    probe = (async () => {
      try {
        const { canvas, ctx } = createCanvas(2, 2);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, 2, 2);
        const blob = await new Promise<Blob | null>((resolve) => {
          canvas.toBlob((b) => resolve(b), mime, 0.8);
        });
        return !!blob && blob.type === mime;
      } catch {
        return false;
      }
    })();
    supportCache.set(mime, probe);
  }
  return probe;
}

/** Measure the real dimensions of an encoded image blob by decoding it. */
export async function measureBlob(blob: Blob): Promise<{ width: number; height: number }> {
  const src = await decodeImage(blob);
  const width = src.width;
  const height = src.height;
  if (typeof ImageBitmap !== "undefined" && src instanceof ImageBitmap) src.close();
  if (width <= 0 || height <= 0) throw new Error("Could not measure the encoded image.");
  return { width, height };
}

/** Read RGBA pixels from a canvas context. */
export function readPixels(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
): Uint8ClampedArray {
  return ctx.getImageData(0, 0, width, height).data;
}

/** Write an RGBA byte array back to the canvas. */
export function writePixels(
  ctx: CanvasRenderingContext2D,
  data: Uint8ClampedArray,
  width: number,
  height: number,
): void {
  // createImageData + set avoids ImageData-constructor overloads that differ
  // across TypeScript DOM lib versions.
  const img = ctx.createImageData(width, height);
  img.data.set(data);
  ctx.putImageData(img, 0, 0);
}

/** Draw an image source scaled to fill a canvas of the given size. */
export function drawToCanvas(
  handle: CanvasHandle,
  src: ImageSource,
  width: number,
  height: number,
): void {
  handle.ctx.clearRect(0, 0, width, height);
  handle.ctx.drawImage(src, 0, 0, width, height);
}

/** Release a decoded bitmap when the runtime gave us one. */
export function closeSource(src: ImageSource): void {
  if (typeof ImageBitmap !== "undefined" && src instanceof ImageBitmap) src.close();
}

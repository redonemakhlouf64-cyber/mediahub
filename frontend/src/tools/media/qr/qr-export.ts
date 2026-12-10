/**
 * PNG rendering for the QR tool. Canvas-backed, so it needs a browser with a
 * working 2D context — callers must surface the thrown error rather than
 * pretend an export happened.
 */
import { qrToRgba, type QrMatrix } from "./qr-encoder";

/** Render a QR matrix to a PNG blob. Throws a plain-language error on failure. */
export async function qrToPngBlob(qr: QrMatrix, scale = 8): Promise<Blob> {
  const { width, data } = qrToRgba(qr, scale, 4);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = width;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error(
      "This browser has no 2D canvas, so PNG export cannot run here. SVG export still works.",
    );
  }
  const image = ctx.createImageData(width, width);
  image.data.set(data);
  ctx.putImageData(image, 0, 0);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) {
    throw new Error("The browser refused to encode the PNG (canvas.toBlob returned nothing).");
  }
  return blob;
}

/**
 * File/format helpers for the image tools: image-type detection and
 * human-readable byte strings (kept out of the component module so fast
 * refresh only sees components there).
 */

const IMAGE_EXT = /\.(png|jpe?g|webp|avif|gif|bmp|svg)$/i;

export function isImageFile(f: File, accept = "image/*"): boolean {
  if (accept === "*") return true;
  if (f.type.startsWith("image/")) return true;
  // some systems report an empty MIME type — fall back to the extension
  return f.type === "" && IMAGE_EXT.test(f.name);
}

/** Bytes → human string (mirrors lib/upload.formatBytes without pulling the store). */
export function bytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

/** Copy text to the clipboard with a truthful success/failure result. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

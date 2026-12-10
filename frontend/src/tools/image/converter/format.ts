/**
 * Pure helpers for the Image Converter: format metadata, output naming and
 * size-delta reporting. Encoding itself lives in `common/canvasio.ts`.
 */

export interface ImageFormat {
  mime: string;
  label: string;
  ext: string;
  lossy: boolean;
}

/** Formats the converter offers. AVIF support is feature-detected at runtime. */
export const IMAGE_FORMATS: readonly ImageFormat[] = [
  { mime: "image/png", label: "PNG", ext: "png", lossy: false },
  { mime: "image/jpeg", label: "JPEG", ext: "jpg", lossy: true },
  { mime: "image/webp", label: "WebP", ext: "webp", lossy: true },
  { mime: "image/avif", label: "AVIF", ext: "avif", lossy: true },
] as const;

export function formatForMime(mime: string): ImageFormat | undefined {
  return IMAGE_FORMATS.find((f) => f.mime === mime);
}

export function extForMime(mime: string): string {
  return formatForMime(mime)?.ext ?? "png";
}

export function isLossy(mime: string): boolean {
  return formatForMime(mime)?.lossy ?? false;
}

/** Strip a filename's extension, sanitize it and append the target extension. */
export function outName(sourceName: string, mime: string): string {
  const base = sourceName
    .replace(/\.[^.]*$/, "")
    .replace(/[\\/:*?"<>|]+/g, "-")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 80);
  const safe = base.length > 0 ? base : "image";
  return `${safe}.${extForMime(mime)}`;
}

/**
 * Percentage change from `before` to `after` bytes.
 * Positive = grew, negative = shrank. Returns 0 when `before` is 0.
 */
export function percentDelta(before: number, after: number): number {
  if (before <= 0) return 0;
  return ((after - before) / before) * 100;
}

/** Human summary used in result rows: "-23.4% vs source". */
export function deltaLabel(before: number, after: number): string {
  const pct = percentDelta(before, after);
  const abs = Math.abs(pct);
  const rounded = abs >= 10 ? Math.round(abs) : Math.round(abs * 10) / 10;
  if (rounded === 0) return "no change vs source";
  return `${pct < 0 ? "−" : "+"}${rounded}% vs source`;
}

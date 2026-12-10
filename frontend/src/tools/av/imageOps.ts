/**
 * Image sizing / output-naming math for the batch processor (pure).
 * The actual pixel work happens on a canvas in the pipeline module.
 */

export type ResizeMode = "scale" | "width" | "height" | "fit";

export interface TargetSizeOptions {
  /** Max width for `fit` mode. */
  maxWidth?: number;
  /** Max height for `fit` mode. */
  maxHeight?: number;
  /** Allow growing beyond the source size (default false). */
  allowUpscale?: boolean;
}

export interface Size {
  width: number;
  height: number;
}

function round(v: number): number {
  return Math.max(1, Math.round(v));
}

/**
 * Compute the output size for a resize operation.
 * Aspect ratio is preserved in every mode; results are always ≥ 1 px and
 * never upscale unless explicitly allowed.
 */
export function computeTargetSize(
  srcW: number,
  srcH: number,
  mode: ResizeMode,
  value: number,
  opts: TargetSizeOptions = {},
): Size {
  if (!(srcW > 0) || !(srcH > 0)) throw new Error("computeTargetSize: invalid source size.");
  const aspect = srcW / srcH;
  let width: number;
  let height: number;

  switch (mode) {
    case "scale": {
      if (!(value > 0)) throw new Error("computeTargetSize: scale must be > 0.");
      width = round((srcW * value) / 100);
      height = round((srcH * value) / 100);
      break;
    }
    case "width": {
      if (!(value > 0)) throw new Error("computeTargetSize: width must be > 0.");
      width = round(value);
      height = round(value / aspect);
      break;
    }
    case "height": {
      if (!(value > 0)) throw new Error("computeTargetSize: height must be > 0.");
      height = round(value);
      width = round(value * aspect);
      break;
    }
    case "fit": {
      const maxW = opts.maxWidth && opts.maxWidth > 0 ? opts.maxWidth : srcW;
      const maxH = opts.maxHeight && opts.maxHeight > 0 ? opts.maxHeight : srcH;
      const scale = Math.min(maxW / srcW, maxH / srcH);
      width = round(srcW * scale);
      height = round(srcH * scale);
      break;
    }
  }

  if (!opts.allowUpscale) {
    if (width > srcW) {
      width = srcW;
      height = round(srcW / aspect);
    }
    if (height > srcH) {
      height = srcH;
      width = round(srcH * aspect);
    }
  }
  return { width: Math.max(1, width), height: Math.max(1, height) };
}

/** Replace/append a file extension, e.g. `a.JPEG` + `png` → `a.png`. */
export function swapExtension(name: string, ext: string): string {
  const dot = name.lastIndexOf(".");
  const base = dot > 0 ? name.slice(0, dot) : name;
  return `${base}.${ext.replace(/^\.+/, "")}`;
}

/** Clamp a quality percentage to the 1..100 range. */
export function clampQuality(q: number): number {
  if (!Number.isFinite(q)) return 80;
  return Math.min(100, Math.max(1, Math.round(q)));
}

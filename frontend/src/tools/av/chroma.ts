/**
 * Chroma-key helpers shared by the Background Studio workspace.
 *
 * The actual keying runs on the GPU (WebGL fragment shader in
 * `components/ChromaKeyStudio.tsx`); this module owns the testable
 * browser-capability probes and colour conversions around it.
 */

/** Candidate recording mimes — MP4 first (universal playback), WebM fallback. */
const MP4_MIMES = [
  "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
  "video/mp4;codecs=avc1.42E01E",
  "video/mp4",
];
const WEBM_MIMES = [
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm",
];

/** First mime this browser can actually record, or "" when none (honest). */
export function probeChromaExportMime(): string {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
    return "";
  }
  for (const m of [...MP4_MIMES, ...WEBM_MIMES]) {
    try {
      if (MediaRecorder.isTypeSupported(m)) return m;
    } catch {
      /* keep probing — a throwing probe means "not supported" */
    }
  }
  return "";
}

/** File extension for a recording mime ("video/mp4" → "mp4"). */
export function mimeToExt(mime: string): string {
  if (mime.startsWith("video/mp4")) return "mp4";
  if (mime.startsWith("video/webm")) return "webm";
  return "webm";
}

/** "#7c5cff" → [124, 92, 255]; null for anything malformed. */
export function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** [124, 92, 255] → "#7c5cff". */
export function rgbToHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

/**
 * JS mirror of the shader's chroma distance (YUV chroma-plane distance,
 * 0..~1.4). Used by tests to verify the keying maths and by the UI for the
 * sampled-colour readout — keep in sync with the GLSL `toYuv`/`distance`.
 */
export function chromaDistance(a: [number, number, number], b: [number, number, number]): number {
  const toYuv = ([r, g, bl]: [number, number, number]): [number, number] => {
    const y = 0.299 * r + 0.587 * g + 0.114 * bl;
    return [((bl - y) * 0.565) / 255, ((r - y) * 0.713) / 255];
  };
  const [ay, av] = toYuv(a);
  const [by, bv] = toYuv(b);
  return Math.hypot(ay - by, av - bv);
}

/** smoothstep mirror (edge0, edge1, x) with edge0 < edge1 guaranteed. */
export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(edge1 - edge0, 1e-6)));
  return t * t * (3 - 2 * t);
}

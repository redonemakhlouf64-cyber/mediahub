/**
 * Chroma-key helper maths and browser-capability probes (Background Studio).
 * The GPU shader mirrors `chromaDistance`/`smoothstep` — these tests pin the
 * reference implementation the GLSL is written against.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  chromaDistance,
  hexToRgb,
  mimeToExt,
  probeChromaExportMime,
  rgbToHex,
  smoothstep,
} from "../chroma";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("hexToRgb / rgbToHex", () => {
  it("parses #rrggbb case-insensitively", () => {
    expect(hexToRgb("#7c5cff")).toEqual([124, 92, 255]);
    expect(hexToRgb("7C5CFF")).toEqual([124, 92, 255]);
    expect(hexToRgb(" #000000 ")).toEqual([0, 0, 0]);
  });

  it("rejects malformed values instead of guessing", () => {
    expect(hexToRgb("#fff")).toBeNull();
    expect(hexToRgb("#gggggg")).toBeNull();
    expect(hexToRgb("")).toBeNull();
    expect(hexToRgb("not a color")).toBeNull();
  });

  it("round-trips through rgbToHex", () => {
    expect(rgbToHex(...hexToRgb("#0a1428")!)).toBe("#0a1428");
    expect(rgbToHex(255, 255, 255)).toBe("#ffffff");
  });

  it("clamps out-of-range channels", () => {
    expect(rgbToHex(-10, 300, 128)).toBe("#00ff80");
  });
});

describe("probeChromaExportMime", () => {
  it('returns "" when MediaRecorder is missing', () => {
    vi.stubGlobal("MediaRecorder", undefined);
    expect(probeChromaExportMime()).toBe("");
  });

  it("prefers MP4 when the browser records it", () => {
    vi.stubGlobal("MediaRecorder", {
      isTypeSupported: (m: string) => m.startsWith("video/mp4"),
    });
    expect(probeChromaExportMime()).toContain("video/mp4");
  });

  it("falls back to WebM in WebM-only browsers", () => {
    vi.stubGlobal("MediaRecorder", {
      isTypeSupported: (m: string) => m.startsWith("video/webm"),
    });
    expect(probeChromaExportMime()).toContain("video/webm");
  });

  it('returns "" when nothing is recordable (honest, no fake mime)', () => {
    vi.stubGlobal("MediaRecorder", { isTypeSupported: () => false });
    expect(probeChromaExportMime()).toBe("");
  });

  it("survives a throwing isTypeSupported", () => {
    vi.stubGlobal("MediaRecorder", {
      isTypeSupported: () => {
        throw new Error("boom");
      },
    });
    expect(probeChromaExportMime()).toBe("");
  });
});

describe("mimeToExt", () => {
  it("maps containers to file extensions", () => {
    expect(mimeToExt("video/mp4;codecs=avc1.42E01E")).toBe("mp4");
    expect(mimeToExt("video/webm;codecs=vp9")).toBe("webm");
    expect(mimeToExt("")).toBe("webm");
  });
});

describe("chromaDistance (shader reference)", () => {
  const GREEN: [number, number, number] = [0, 177, 64];
  const MAGENTA: [number, number, number] = [255, 0, 255];

  it("is zero for identical colours", () => {
    expect(chromaDistance(GREEN, GREEN)).toBe(0);
  });

  it("separates key green from a non-key colour", () => {
    // The whole point: key green must be far from skin/red in the chroma plane.
    expect(chromaDistance(GREEN, [220, 170, 150])).toBeGreaterThan(0.2);
  });

  it("is symmetric", () => {
    expect(chromaDistance(GREEN, MAGENTA)).toBeCloseTo(chromaDistance(MAGENTA, GREEN), 10);
  });

  it("measures the chroma plane only (greys never trigger the key)", () => {
    // Any two greys share u=v=0 → pure luma differences are invisible.
    expect(chromaDistance([10, 10, 10], [245, 245, 245])).toBeLessThan(1e-9);
    // …while a saturated key colour sits far from neutral grey.
    expect(chromaDistance(GREEN, [128, 128, 128])).toBeGreaterThan(0.1);
  });
});

describe("smoothstep (shader reference)", () => {
  it("clamps outside the edge range", () => {
    expect(smoothstep(0.2, 0.4, 0.1)).toBe(0);
    expect(smoothstep(0.2, 0.4, 0.9)).toBe(1);
  });

  it("is 0.5 at the midpoint", () => {
    expect(smoothstep(0.2, 0.4, 0.3)).toBeCloseTo(0.5, 6);
  });

  it("never divides by zero when edges collapse", () => {
    expect(Number.isFinite(smoothstep(0.3, 0.3, 0.3))).toBe(true);
    expect(smoothstep(0.3, 0.3, 0.9)).toBe(1);
  });
});

import { describe, it, expect } from "vitest";
import jsQR from "jsqr";
import { encodeQr, qrToRgba, qrToSvg, EC_LEVELS, MAX_BYTE_LENGTH } from "../qr/qr-encoder";
import type { EcLevel } from "../qr/qr-encoder";

/**
 * Round-trip verification: render the generated matrix to an RGBA buffer and
 * decode it with the independent `jsqr` decoder.
 */
function decode(qr: ReturnType<typeof encodeQr>): string {
  const { width, data } = qrToRgba(qr, 6, 4);
  const result = jsQR(data, width, width);
  expect(result, "jsqr failed to decode the generated matrix").not.toBeNull();
  return result!.data;
}

/** Byte length that forces exactly `version` at level L (fits L, not L-1). */
function textForVersion(version: number): string {
  const caps: Record<number, number> = {
    1: 17,
    2: 32,
    3: 53,
    4: 78,
    5: 106,
    6: 134,
    7: 154,
    8: 192,
  };
  const len = version === 1 ? 10 : caps[version - 1] + 1;
  return "x".repeat(len);
}

describe("qr-encoder (byte mode, versions 1–8)", () => {
  it("round-trips short ASCII text at every EC level", () => {
    const text = "HELLO WORLD 123";
    for (const level of EC_LEVELS) {
      const qr = encodeQr(text, level);
      expect(decode(qr), `level ${level}`).toBe(text);
      expect(qr.ecLevel).toBe(level);
      expect(qr.size).toBe(17 + 4 * qr.version);
    }
  });

  it("round-trips a URL", () => {
    const url = "https://example.com/path?q=1&x=%20y";
    expect(decode(encodeQr(url, "M"))).toBe(url);
  });

  it("round-trips UTF-8 text (jsqr decodes the byte stream as UTF-8)", () => {
    const text = "héllo wörld — café ✓ 日本語";
    const qr = encodeQr(text, "Q");
    expect(decode(qr)).toBe(text);
  });

  it("auto-selects the smallest version that fits (v1–v8 covered)", () => {
    for (let version = 1; version <= 8; version++) {
      const text = textForVersion(version);
      const qr = encodeQr(text, "L");
      expect(qr.version, `expected version ${version}`).toBe(version);
      expect(decode(qr)).toBe(text);
    }
  });

  it("produces version 7+ codes (version info blocks) that still decode", () => {
    // 110 bytes at M fits v7 (122) but not v6 (106) → exercises version info.
    const text = "m".repeat(110);
    const qr = encodeQr(text, "M");
    expect(qr.version).toBe(7);
    expect(decode(qr)).toBe(text);

    // 160 bytes at L forces version 8 (largest alignment/block structure).
    const long = "L".repeat(160);
    const qr8 = encodeQr(long, "L");
    expect(qr8.version).toBe(8);
    expect(decode(qr8)).toBe(long);
  });

  it("handles multi-block versions (v5 Q/H have group-2 blocks)", () => {
    for (const [text, level] of [
      ["block structure check Q", "Q"],
      ["block structure check HHHHHHH", "H"],
    ] as [string, EcLevel][]) {
      expect(decode(encodeQr(text, level))).toBe(text);
    }
    // Force v5-Q: needs > 46 bytes (v4-Q cap) but ≤ 60 bytes (v5-Q cap).
    const big = "q".repeat(55);
    const qr = encodeQr(big, "Q");
    expect(qr.version).toBe(5);
    expect(decode(qr)).toBe(big);
  });

  it("picks a mask and stamps valid format info", () => {
    const qr = encodeQr("mask check", "M");
    expect(qr.mask).toBeGreaterThanOrEqual(0);
    expect(qr.mask).toBeLessThanOrEqual(7);
    expect(decode(qr)).toBe("mask check");
  });

  it("rejects empty input and over-long input with clear errors", () => {
    expect(() => encodeQr("", "L")).toThrow(/empty|too long/i);
    expect(() => encodeQr("y".repeat(MAX_BYTE_LENGTH + 1), "L")).toThrow(/too long/i);
    // 100 bytes exceeds every v1–8 capacity at level H (max 86).
    expect(() => encodeQr("z".repeat(100), "H")).toThrow(/too long/i);
  });

  it("qrToRgba paints a quiet zone and black modules", () => {
    const qr = encodeQr("png", "L");
    const { width, data } = qrToRgba(qr, 2, 4);
    expect(width).toBe((qr.size + 8) * 2);
    // Top-left quiet zone pixel is white.
    expect(data[0]).toBe(255);
    // Centre of the top-left finder module (0,0) is black.
    const px = ((4 * 2 + 1) * width + (4 * 2 + 1)) * 4;
    expect(data[px]).toBe(0);
  });

  it("qrToSvg emits a valid standalone document", () => {
    const svg = qrToSvg(encodeQr("svg export", "M"));
    expect(svg).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toContain('fill="#000000"');
    expect(svg).toContain("<path");
    // viewBox covers size + quiet zone on both axes.
    const qr = encodeQr("svg export", "M");
    expect(svg).toContain(`viewBox="0 0 ${qr.size + 8} ${qr.size + 8}"`);
  });
});

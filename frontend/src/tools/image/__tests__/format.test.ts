import { describe, it, expect } from "vitest";
import {
  IMAGE_FORMATS,
  formatForMime,
  extForMime,
  isLossy,
  outName,
  percentDelta,
  deltaLabel,
} from "../converter/format";

describe("converter format helpers", () => {
  it("describes the four offered formats", () => {
    expect(IMAGE_FORMATS.map((f) => f.mime)).toEqual([
      "image/png",
      "image/jpeg",
      "image/webp",
      "image/avif",
    ]);
    expect(isLossy("image/png")).toBe(false);
    expect(isLossy("image/jpeg")).toBe(true);
    expect(formatForMime("image/avif")?.label).toBe("AVIF");
    expect(formatForMime("image/tiff")).toBeUndefined();
  });

  it("maps mime types to extensions with a safe fallback", () => {
    expect(extForMime("image/jpeg")).toBe("jpg");
    expect(extForMime("image/webp")).toBe("webp");
    expect(extForMime("application/unknown")).toBe("png");
  });

  it("builds output names from source names", () => {
    expect(outName("photo.JPG", "image/webp")).toBe("photo.webp");
    expect(outName("my holiday/pic.png", "image/jpeg")).toBe("my-holiday-pic.jpg");
    expect(outName("", "image/png")).toBe("image.png");
    expect(outName(".png", "image/avif")).toBe("image.avif");
  });

  it("measures percentage change honestly", () => {
    expect(percentDelta(1000, 750)).toBe(-25);
    expect(percentDelta(1000, 1250)).toBe(25);
    expect(percentDelta(0, 100)).toBe(0);
    expect(deltaLabel(1000, 750)).toBe("−25% vs source");
    expect(deltaLabel(1000, 1000)).toBe("no change vs source");
    expect(deltaLabel(1000, 1005)).toBe("+0.5% vs source");
  });
});

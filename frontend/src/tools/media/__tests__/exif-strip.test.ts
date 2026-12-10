import { describe, expect, it } from "vitest";
import { stripExif, stripExifJpeg, stripExifPng } from "../exif/strip";
import { parseExif } from "../exif/exif";
import { parsePng } from "../metadata/png";
import { parseJpeg } from "../metadata/jpeg";
import { makeJpeg, makePng } from "./container-fixtures";

describe("stripExif — JPEG", () => {
  it("removes the Exif APP1 and leaves everything else byte-identical", () => {
    const jpeg = makeJpeg({ app0: true, exif: true });
    const result = stripExif(jpeg);

    expect(result.format).toBe("jpeg");
    expect(result.removed).toBe(1);
    expect(result.removedLabels).toEqual(["APP1 Exif"]);
    expect(result.hadExif).toBe(true);

    const info = parseJpeg(result.bytes);
    expect(info.segments.map((s) => s.marker)).not.toContain("APP1");
    expect(info.segments.map((s) => s.marker)).toContain("APP0");
    expect(info.exifPresent).toBe(false);
    expect(parseExif(result.bytes).present).toBe(false);
    // Scan data and EOI survived intact (the stuffed 0xff00 pair included).
    const tail = [...result.bytes.subarray(result.bytes.length - 8)];
    expect(tail).toEqual([0x12, 0x34, 0xff, 0x00, 0x56, 0x78, 0xff, 0xd9]);
    // and the image still parses as JPEG
    expect(info.truncated).toBe(false);
  });

  it("keeps XMP by default and removes it when asked", () => {
    const jpeg = makeJpeg({ app0: true, exif: true, xmp: true });
    const kept = stripExif(jpeg);
    expect(kept.removed).toBe(1);
    expect(parseJpeg(kept.bytes).segments.filter((s) => s.marker === "APP1")).toHaveLength(1);

    const dropped = stripExif(jpeg, { includeXmp: true });
    expect(dropped.removed).toBe(2);
    expect(dropped.removedLabels).toEqual(["APP1 Exif", "APP1 XMP"]);
    expect(parseJpeg(dropped.bytes).segments.filter((s) => s.marker === "APP1")).toHaveLength(0);
  });

  it("reports honestly when there is no EXIF to remove", () => {
    const jpeg = makeJpeg({ app0: true });
    const result = stripExif(jpeg);
    expect(result.removed).toBe(0);
    expect(result.hadExif).toBe(false);
    expect([...result.bytes]).toEqual([...jpeg]);
  });

  it("handles a JPEG that already ended at SOS", () => {
    const jpeg = makeJpeg({ exif: true });
    const result = stripExif(jpeg);
    expect(result.hadExif).toBe(true);
    expect(result.bytes[0]).toBe(0xff);
    expect(result.bytes[1]).toBe(0xd8);
    expect(result.bytes[result.bytes.length - 2]).toBe(0xff);
    expect(result.bytes[result.bytes.length - 1]).toBe(0xd9);
  });
});

describe("stripExif — PNG", () => {
  it("drops the eXIf chunk and keeps other chunks valid", () => {
    const png = makePng(true);
    const result = stripExif(png);
    expect(result.format).toBe("png");
    expect(result.removed).toBe(1);
    expect(result.removedLabels).toEqual(["chunk eXIf"]);
    expect(result.hadExif).toBe(true);

    const info = parsePng(result.bytes);
    expect(info.chunks.map((c) => c.type)).not.toContain("eXIf");
    expect(info.chunks.map((c) => c.type)).toEqual(["IHDR", "tEXt", "IEND"]);
    expect(info.bitDepth).toBe(8);
    expect(info.width).toBe(1);
  });

  it("is a no-op when there is no eXIf chunk", () => {
    const png = makePng(false);
    const result = stripExif(png);
    expect(result.removed).toBe(0);
    expect(result.hadExif).toBe(false);
    expect([...result.bytes]).toEqual([...png]);
  });

  it("keeps the text chunk keyword intact", () => {
    const result = stripExifPng(makePng(true));
    const text = String.fromCharCode(...result.bytes.subarray(40, 48));
    expect(text).toContain("Comment");
  });
});

describe("stripExif — format handling", () => {
  it("refuses containers it cannot safely rewrite", () => {
    // EBML header bytes — a WebM file.
    const webm = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x01, 0x02, 0x03, 0x04]);
    expect(() => stripExif(webm)).toThrow(/only implemented for JPEG and PNG/);
  });

  it("throws a clear error for garbage", () => {
    expect(() => stripExif(new Uint8Array([1, 2, 3, 4]))).toThrow(/only implemented for JPEG and PNG/);
    expect(() => stripExifJpeg(new Uint8Array([0x89, 0x50]))).toThrow(/SOI/);
    expect(() => stripExifPng(new Uint8Array([0xff, 0xd8]))).toThrow(/signature/);
  });
});

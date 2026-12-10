import { describe, it, expect } from "vitest";
import {
  clamp,
  formatBytes,
  formatBytesCompact,
  formatTimestamp,
  formatTimestampTenth,
  parseTimestamp,
  parseTimestamps,
  sanitizeDownloadName,
} from "../format";

describe("format helpers", () => {
  it("clamps values", () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-3, 0, 10)).toBe(0);
    expect(clamp(99, 0, 10)).toBe(10);
  });

  it("formats byte sizes", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(999)).toBe("999 B");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(10 * 1024 * 1024)).toBe("10 MB");
    expect(formatBytes(-1)).toBe("—");
    expect(formatBytesCompact(1536)).toBe("1.5KB");
  });

  it("formats timestamps", () => {
    expect(formatTimestamp(0)).toBe("0:00");
    expect(formatTimestamp(65)).toBe("1:05");
    expect(formatTimestamp(3671)).toBe("1:01:11");
    expect(formatTimestamp(-2)).toBe("0:00");
    expect(formatTimestampTenth(3.96)).toBe("0:03.9");
    expect(formatTimestampTenth(0)).toBe("0:00.0");
  });

  it("parses timestamp tokens in every accepted form", () => {
    expect(parseTimestamp("12")).toBe(12);
    expect(parseTimestamp("12.5")).toBe(12.5);
    expect(parseTimestamp("1:23")).toBe(83);
    expect(parseTimestamp("1:02:03.25")).toBe(3723.25);
    expect(parseTimestamp("02:03")).toBe(123);
    expect(parseTimestamp("abc")).toBeNull();
    expect(parseTimestamp("")).toBeNull();
  });

  it("parses timestamp lists and reports bad tokens", () => {
    const r = parseTimestamps("1:23, 45.5  1:02:03; nope, 7");
    expect(r.times).toEqual([83, 45.5, 3723, 7]);
    expect(r.errors).toEqual(["nope"]);
  });

  it("sanitizes download names", () => {
    expect(sanitizeDownloadName("a/b/c.mp4")).toBe("c.mp4");
    expect(sanitizeDownloadName('bad<name>?.png')).toBe("bad_name__.png");
    expect(sanitizeDownloadName("..hidden")).toBe("hidden");
    expect(sanitizeDownloadName("")).toBe("file");
    expect(sanitizeDownloadName("   ")).toBe("file");
  });
});

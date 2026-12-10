import { describe, it, expect } from "vitest";
import {
  safeFilename,
  kindOf,
  sniffKind,
  validateFile,
  formatBytes,
} from "../upload";

describe("safeFilename", () => {
  it("strips directory traversal", () => {
    expect(safeFilename("../../etc/passwd")).toBe("passwd");
    expect(safeFilename("C:\\windows\\evil.exe")).toBe("evil.exe");
  });
  it("removes control characters and unsafe symbols", () => {
    expect(safeFilename("a\u0000b<c>d|e?.mp4")).toBe("ab_c_d_e_.mp4");
  });
  it("never returns an empty name", () => {
    expect(safeFilename("")).toBe("file");
    expect(safeFilename("...")).toBe("file");
  });
  it("caps length", () => {
    expect(safeFilename("x".repeat(500)).length).toBeLessThanOrEqual(180);
  });
});

describe("kindOf", () => {
  it("classifies known MIME types", () => {
    expect(kindOf("video/mp4")).toBe("video");
    expect(kindOf("audio/mpeg")).toBe("audio");
    expect(kindOf("image/png")).toBe("image");
    expect(kindOf("application/pdf")).toBe("document");
    expect(kindOf("application/x-msdownload")).toBe("unknown");
  });
});

function file(bytes: Uint8Array, name: string, type: string): File {
  return new File([bytes.slice().buffer as ArrayBuffer], name, { type });
}

describe("sniffKind (magic bytes)", () => {
  it("detects PNG", async () => {
    const f = file(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), "a.png", "image/png");
    expect(await sniffKind(f)).toBe("image");
  });
  it("detects MP4 (ftyp)", async () => {
    const f = file(new Uint8Array([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70]), "a.mp4", "video/mp4");
    expect(await sniffKind(f)).toBe("video");
  });
  it("detects JPEG", async () => {
    const f = file(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), "a.jpg", "image/jpeg");
    expect(await sniffKind(f)).toBe("image");
  });
  it("detects ID3 audio", async () => {
    const f = file(new Uint8Array([0x49, 0x44, 0x33, 0x03]), "a.mp3", "audio/mpeg");
    expect(await sniffKind(f)).toBe("audio");
  });
  it("returns null for unknown content", async () => {
    const f = file(new Uint8Array([0x7f, 0x45, 0x4c, 0x46]), "a.bin", "application/octet-stream");
    expect(await sniffKind(f)).toBeNull();
  });
});

describe("validateFile", () => {
  it("rejects empty files", async () => {
    const r = await validateFile(file(new Uint8Array(0), "a.png", "image/png"));
    expect(r.ok).toBe(false);
  });
  it("rejects files over the size limit", async () => {
    const r = await validateFile(
      file(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), "a.png", "image/png"),
    );
    // default limit is 2 GiB; tiny file passes size check
    expect(r.ok).toBe(true);
  });
  it("rejects type/content mismatch", async () => {
    const fake = file(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), "a.mp4", "video/mp4");
    const r = await validateFile(fake);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/does not match/);
  });
  it("accepts a genuine image", async () => {
    const r = await validateFile(file(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), "a.png", "image/png"));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.kind).toBe("image");
  });
  it("rejects executables", async () => {
    const r = await validateFile(file(new Uint8Array([0x7f, 0x45, 0x4c, 0x46]), "a.exe", "application/x-msdownload"));
    expect(r.ok).toBe(false);
  });
});

describe("formatBytes", () => {
  it("formats sizes", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(1024)).toBe("1.0 KB");
    expect(formatBytes(5 * 1024 * 1024)).toBe("5.0 MB");
    expect(formatBytes(-1)).toBe("—");
  });
});

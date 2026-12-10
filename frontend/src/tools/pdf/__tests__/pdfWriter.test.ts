/**
 * PDF writer tests — structure, byte-accurate xref offsets (with binary
 * JPEG payloads), multi-page bookkeeping and input validation.
 */

import { describe, expect, it } from "vitest";
import { buildPdfFromJpegs, type PdfImagePage } from "../pdfWriter";

/** Minimal JPEG-looking payload: SOI marker + arbitrary bytes. */
function fakeJpeg(seed: number, length = 64): Uint8Array {
  const bytes = new Uint8Array(length);
  bytes[0] = 0xff;
  bytes[1] = 0xd8;
  for (let i = 2; i < length; i++) bytes[i] = (seed + i * 7) % 256;
  return bytes;
}

function decodeAscii(bytes: Uint8Array): string {
  // Keep newlines (structure-significant); map everything else non-printable
  // to NUL so binary JPEG bytes can never collide with our ASCII matches.
  return Array.from(bytes)
    .map((b) => (b === 10 ? "\n" : b >= 32 && b < 127 ? String.fromCharCode(b) : "\u0000"))
    .join("");
}

function page(seed: number, widthPx = 800, heightPx = 600, len = 64): PdfImagePage {
  return { jpeg: fakeJpeg(seed, len), widthPx, heightPx };
}

/** Byte-subarray search (TypedArray.indexOf only takes a single number). */
function indexOfSub(hay: Uint8Array, needle: Uint8Array): number {
  outer: for (let i = 0; i <= hay.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) {
      if (hay[i + j] !== needle[j]) continue outer;
    }
    return i;
  }
  return -1;
}

describe("buildPdfFromJpegs", () => {
  it("writes a valid header, trailer and EOF marker", () => {
    const pdf = buildPdfFromJpegs([page(1)]);
    const text = decodeAscii(pdf);
    expect(text.startsWith("%PDF-1.4\n")).toBe(true);
    expect(text).toContain("/Type /Catalog");
    expect(text).toContain("/Type /Pages");
    expect(text).toContain("/Type /Page");
    expect(text.trimEnd().endsWith("%%EOF")).toBe(true);
  });

  it("embeds JPEG data verbatim as a DCTDecode XObject", () => {
    const jpeg = fakeJpeg(9, 100);
    const pdf = buildPdfFromJpegs([{ jpeg, widthPx: 640, heightPx: 480 }]);
    const text = decodeAscii(pdf);
    expect(text).toContain("/Filter /DCTDecode");
    expect(text).toContain("/Width 640");
    expect(text).toContain("/Height 480");
    // the exact payload bytes appear in the file
    expect(indexOfSub(pdf, jpeg)).toBeGreaterThan(0);
    expect(text).toContain(`/Length ${jpeg.length}`);
  });

  it("produces byte-accurate xref offsets even with binary payloads", () => {
    const pdf = buildPdfFromJpegs([page(1, 800, 600, 300), page(2, 100, 100, 17)]);
    const text = decodeAscii(pdf);

    const xrefPos = Number(/startxref\n(\d+)/.exec(text)?.[1]);
    expect(Number.isInteger(xrefPos)).toBe(true);
    expect(decodeAscii(pdf.slice(xrefPos, xrefPos + 4))).toBe("xref");

    // parse the xref table: entries after "0 N"
    const table = text.slice(xrefPos).split("\n");
    const [, countStr] = table[1].split(" ");
    const count = Number(countStr);
    expect(count).toBe(2 + 2 * 3 + 1); // objects + free head

    for (let n = 1; n < count; n++) {
      const entry = table[2 + n];
      const m = /^(\d{10}) (\d{5}) n $/.exec(entry);
      expect(m, `xref entry ${n}: "${entry}"`).not.toBeNull();
      const objOffset = Number(m![1]);
      // at that byte offset the object must actually start
      const at = decodeAscii(pdf.slice(objOffset, objOffset + 12));
      expect(at.startsWith(`${n} 0 obj`), `obj ${n} at ${objOffset}`).toBe(true);
    }
  });

  it("numbers pages, contents and images contiguously for 3 pages", () => {
    const pdf = buildPdfFromJpegs([page(1), page(2), page(3)]);
    const text = decodeAscii(pdf);
    expect(text).toContain("/Count 3");
    expect(text).toContain("3 0 R 6 0 R 9 0 R"); // Kids array
    for (const obj of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]) {
      expect(text, `object ${obj}`).toContain(`${obj} 0 obj`);
    }
    expect(text).not.toContain("12 0 obj");
    // contents stream scales the image to the page box
    expect(text).toMatch(/q \d+\.\d{2} 0 0 \d+\.\d{2} 0 0 cm \/Im0 Do Q/);
  });

  it("converts CSS px to PDF points at 96 dpi", () => {
    const pdf = buildPdfFromJpegs([page(1, 192, 96)]);
    const text = decodeAscii(pdf);
    // 192px * 72/96 = 144pt, 96px * 72/96 = 72pt
    expect(text).toContain("/MediaBox [0 0 144.00 72.00]");
  });

  it("rejects empty input and non-JPEG payloads", () => {
    expect(() => buildPdfFromJpegs([])).toThrow(/No images/);
    expect(() =>
      buildPdfFromJpegs([{ jpeg: new Uint8Array([1, 2, 3, 4]), widthPx: 10, heightPx: 10 }]),
    ).toThrow(/not JPEG/);
    expect(() =>
      buildPdfFromJpegs([{ jpeg: fakeJpeg(1), widthPx: 0, heightPx: 10 }]),
    ).toThrow(/invalid dimensions/);
  });
});

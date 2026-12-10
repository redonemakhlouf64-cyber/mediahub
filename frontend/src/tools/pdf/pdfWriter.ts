/**
 * Minimal PDF writer: one JPEG per page, no dependencies.
 *
 * Each page's image is embedded as a DCTDecode image XObject drawn to fill
 * the page's MediaBox (CSS px → PDF pt at 96 dpi). Byte offsets in the xref
 * table are tracked in bytes (not characters) so binary JPEG payloads cannot
 * corrupt the table — verified by the unit tests with a parser-lite.
 */

export interface PdfImagePage {
  jpeg: Uint8Array;
  widthPx: number;
  heightPx: number;
}

/** Build a complete PDF document from JPEG-encoded images (one per page). */
export function buildPdfFromJpegs(pages: PdfImagePage[]): Uint8Array {
  if (pages.length === 0) {
    throw new Error("No images — add at least one image before building a PDF.");
  }
  for (const [i, p] of pages.entries()) {
    if (p.jpeg.length < 4 || p.jpeg[0] !== 0xff || p.jpeg[1] !== 0xd8) {
      throw new Error(`Image ${i + 1} is not JPEG data (missing SOI marker).`);
    }
    if (!(p.widthPx > 0) || !(p.heightPx > 0)) {
      throw new Error(`Image ${i + 1} has invalid dimensions.`);
    }
  }

  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let offset = 0;
  const push = (data: Uint8Array | string): void => {
    const bytes = typeof data === "string" ? enc.encode(data) : data;
    chunks.push(bytes);
    offset += bytes.length;
  };

  const count = pages.length;
  const objCount = 2 + count * 3; // catalog + pages + (page, contents, image) per page
  const offsets = new Array<number>(objCount + 1).fill(0);
  const beginObj = (n: number): void => {
    offsets[n] = offset;
    push(`${n} 0 obj\n`);
  };
  const pt = (px: number): string => ((px * 72) / 96).toFixed(2);

  push("%PDF-1.4\n");

  beginObj(1);
  push("<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  beginObj(2);
  const kids = pages.map((_, i) => `${3 + i * 3} 0 R`).join(" ");
  push(`<< /Type /Pages /Kids [${kids}] /Count ${count} >>\nendobj\n`);

  pages.forEach((page, i) => {
    const pageNum = 3 + i * 3;
    const contentNum = pageNum + 1;
    const imgNum = pageNum + 2;
    const wPt = pt(page.widthPx);
    const hPt = pt(page.heightPx);

    beginObj(pageNum);
    push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${wPt} ${hPt}] ` +
        `/Resources << /XObject << /Im0 ${imgNum} 0 R >> >> ` +
        `/Contents ${contentNum} 0 R >>\nendobj\n`,
    );

    const content = `q ${wPt} 0 0 ${hPt} 0 0 cm /Im0 Do Q`;
    beginObj(contentNum);
    push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream\nendobj\n`);

    beginObj(imgNum);
    push(
      `<< /Type /XObject /Subtype /Image /Width ${page.widthPx} /Height ${page.heightPx} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpeg.length} >>\nstream\n`,
    );
    push(page.jpeg);
    push("\nendstream\nendobj\n");
  });

  const xrefPos = offset;
  push(`xref\n0 ${objCount + 1}\n`);
  push("0000000000 65535 f \n");
  for (let n = 1; n <= objCount; n++) {
    push(`${String(offsets[n]).padStart(10, "0")} 00000 n \n`);
  }
  push(`trailer\n<< /Size ${objCount + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`);

  const out = new Uint8Array(offset);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}

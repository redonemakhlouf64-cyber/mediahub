/**
 * PDF ⇄ Image tool — the image → PDF direction is real and local: JPEGs are
 * embedded losslessly, other formats are re-encoded to JPEG at 92% quality
 * through a canvas. PDF → image rendering needs pdf.js (not bundled) and is
 * honestly reported as unavailable until the backend stage.
 */

import { useRef, useState } from "react";
import { Download, FileText, Plus, Trash2 } from "lucide-react";
import { buildPdfFromJpegs, type PdfImagePage } from "./pdfWriter";

interface Entry {
  page: PdfImagePage;
  name: string;
}

async function toPage(file: File): Promise<PdfImagePage> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const widthPx = img.naturalWidth;
    const heightPx = img.naturalHeight;
    if (!(widthPx > 0) || !(heightPx > 0)) {
      throw new Error("could not read image dimensions");
    }
    // JPEG passes through untouched (lossless embed).
    if (file.type === "image/jpeg") {
      return { jpeg: new Uint8Array(await file.arrayBuffer()), widthPx, heightPx };
    }
    const canvas = document.createElement("canvas");
    canvas.width = widthPx;
    canvas.height = heightPx;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas unavailable");
    ctx.drawImage(img, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.92),
    );
    if (!blob) throw new Error("JPEG re-encode failed");
    return { jpeg: new Uint8Array(await blob.arrayBuffer()), widthPx, heightPx };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function PdfImage() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const addFiles = async (files: FileList) => {
    setBusy(true);
    const added: Entry[] = [];
    const failed: string[] = [];
    for (const file of Array.from(files)) {
      try {
        added.push({ page: await toPage(file), name: file.name });
      } catch (err) {
        failed.push(`${file.name}: ${err instanceof Error ? err.message : "unreadable"}`);
      }
    }
    setEntries((prev) => [...prev, ...added]);
    setBusy(false);
    const ok = `Added ${added.length} image${added.length === 1 ? "" : "s"}.`;
    setNotice(failed.length > 0 ? `${ok} Failed: ${failed.join("; ")}` : ok);
  };

  const buildPdf = () => {
    if (entries.length === 0) {
      setNotice("Add at least one image first.");
      return;
    }
    try {
      const pdf = buildPdfFromJpegs(entries.map((e) => e.page));
      const blob = new Blob([pdf.slice().buffer as ArrayBuffer], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "kaleido-images.pdf";
      a.click();
      URL.revokeObjectURL(url);
      setNotice(
        `Wrote ${entries.length}-page PDF (${(pdf.length / 1024).toFixed(1)} KiB). ` +
          "JPEGs are embedded losslessly; other formats were re-encoded at 92% quality.",
      );
    } catch (err) {
      setNotice(`PDF build failed: ${err instanceof Error ? err.message : "unknown error"}`);
    }
  };

  return (
    <div className="pdf-tool" data-testid="pdf-image">
      <div className="notice notice-warn">
        <strong>Honest scope:</strong> image → PDF works fully in your browser (JPEG pass-through,
        PNG/WebP/AVIF/GIF re-encode). <strong>PDF → image is not available in this build</strong> —
        rendering PDF pages needs pdf.js, which ships with the backend stage.
      </div>

      <div className="row" style={{ gap: 8, margin: "10px 0", flexWrap: "wrap" }}>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => inputRef.current?.click()} disabled={busy}>
          <Plus size={14} /> {busy ? "Reading images…" : "Add images"}
        </button>
        <button type="button" className="btn btn-sm" onClick={buildPdf} disabled={entries.length === 0}>
          <Download size={14} /> Build PDF ({entries.length})
        </button>
        {entries.length > 0 && (
          <button type="button" className="btn btn-sm" onClick={() => setEntries([])}>
            <Trash2 size={14} /> Clear
          </button>
        )}
        <input
          ref={inputRef}
          type="file"
          multiple
          accept="image/*"
          hidden
          onChange={(e) => {
            if (e.target.files?.length) void addFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {notice && (
        <div className="notice notice-ok" role="status">
          {notice}
        </div>
      )}

      {entries.length === 0 ? (
        <div className="empty">
          <p className="muted">No images yet — each image becomes one PDF page.</p>
        </div>
      ) : (
        <ul className="pdf-list">
          {entries.map((e, i) => (
            <li key={`${e.name}-${i}`} className="upload-row">
              <FileText size={14} />
              <span className="mono small">
                {i + 1}. {e.name} — {e.page.widthPx}×{e.page.heightPx}px,{' '}
                {(e.page.jpeg.length / 1024).toFixed(1)} KiB JPEG
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

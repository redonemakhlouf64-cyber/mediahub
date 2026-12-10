/**
 * Download helpers shared by the media tools.
 *
 * All of them degrade honestly: if the environment has no object URLs
 * (jsdom, some embedded webviews) they throw a clear error that the tool
 * surfaces instead of silently doing nothing.
 */

function triggerAnchor(href: string, filename: string): void {
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/** Download raw bytes as a file via an object URL. */
export function downloadBytes(data: Uint8Array | string, filename: string, mime: string): void {
  if (typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
    throw new Error("This environment has no object URLs — downloads are browser-only.");
  }
  // Uint8Array must be handed to Blob as an ArrayBuffer-backed part.
  const part: BlobPart =
    typeof data === "string" ? data : (data.slice().buffer as ArrayBuffer);
  const url = URL.createObjectURL(new Blob([part], { type: mime }));
  try {
    triggerAnchor(url, filename);
  } finally {
    // Give the browser a moment to start the download before releasing.
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
}

/** Download via a data: URI (used for SVG — no blob needed). */
export function downloadDataUri(uri: string, filename: string): void {
  triggerAnchor(uri, filename);
}

/** Release an object URL created for a preview. */
export function revokeUrl(url: string | null): void {
  if (url && typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
    URL.revokeObjectURL(url);
  }
}

/** Create an object URL for a preview, or throw a clear error. */
export function createObjectUrl(blob: Blob): string {
  if (typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
    throw new Error("This environment has no object URLs — previews are browser-only.");
  }
  return URL.createObjectURL(blob);
}

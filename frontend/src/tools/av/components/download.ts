/**
 * Sequential object-URL download helpers for the AV workspaces.
 * Browsers allow one download per user click, so batches click in sequence.
 */

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Click a download for one object URL. */
export function triggerDownload(url: string, name: string): void {
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/** Sequential anchor clicks — browsers allow one download per click. */
export async function downloadSequentially(
  items: { url: string; name: string }[],
  delayMs = 400,
): Promise<void> {
  for (const item of items) {
    triggerDownload(item.url, item.name);
    await sleep(delayMs);
  }
}

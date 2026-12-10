/**
 * PNG export pipeline for the Text Studio, wired into the shared job queue.
 *
 * The workspace registers a render source right before enqueueing, so the
 * job runner can encode the *current* preview frame (the exact values the
 * animation state machine produced) without passing React state around.
 */

import { enqueue, registerRunner } from "../../lib/jobs";

export type PngSource = () => Promise<Blob>;

let source: PngSource | null = null;

/** Called by the workspace whenever a frame is available for export. */
export function setPngSource(next: PngSource | null): void {
  source = next;
}

/**
 * Queue a PNG export job. Exports the frame currently shown in the preview
 * — an animation frame, not a flattened video.
 */
export function requestPngExport(fileName: string): void {
  enqueue("text-studio", fileName, "PNG of the current animation frame");
}

registerRunner("text-studio", async (job, ctx) => {
  if (!source) {
    throw new Error("No Text Studio preview is mounted — open the tool first.");
  }
  ctx.onProgress(15, "Rendering the current frame…");
  const blob = await source();
  ctx.onProgress(70, "Encoding PNG…");
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement("a");
    a.href = url;
    a.download = job.title;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
  } catch {
    /* download blocked — the result link in the queue still works */
  }
  ctx.onProgress(100, "PNG ready");
  return { resultUrl: url, resultName: job.title };
});

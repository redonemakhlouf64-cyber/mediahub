/**
 * Formatting helpers for the media tools: human-readable byte sizes and
 * error-to-message conversion (kept out of the component module so fast
 * refresh only sees components there).
 */

/** Human-readable byte size (KiB/MiB). */
export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KiB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MiB`;
}

/** Error → message helper. */
export function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/**
 * Font handling for the Text Studio.
 *
 * Only fonts that ship with the system or the browser are offered — open
 * system stacks and generic families, never proprietary design fonts.
 * Users can additionally load a font file they own through the FontFace API
 * (loaded from a local File, no upload, no network).
 */

export interface FontStack {
  id: string;
  label: string;
  /** Full CSS font-family stack including fallbacks. */
  stack: string;
}

export const FONT_STACKS: readonly FontStack[] = [
  {
    id: "system",
    label: "System UI",
    stack:
      'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  },
  {
    id: "sans",
    label: "Sans (Helvetica/Arial)",
    stack: '"Helvetica Neue", Helvetica, Arial, sans-serif',
  },
  {
    id: "liberation-sans",
    label: "Liberation Sans",
    stack: '"Liberation Sans", Arial, Helvetica, sans-serif',
  },
  {
    id: "dejavu-sans",
    label: "DejaVu Sans",
    stack: '"DejaVu Sans", "Bitstream Vera Sans", Verdana, sans-serif',
  },
  {
    id: "noto-sans",
    label: "Noto Sans",
    stack: '"Noto Sans", "Segoe UI", system-ui, sans-serif',
  },
  {
    id: "verdana",
    label: "Verdana",
    stack: "Verdana, Tahoma, Geneva, sans-serif",
  },
  {
    id: "trebuchet",
    label: "Trebuchet",
    stack: '"Trebuchet MS", "Lucida Grande", sans-serif',
  },
  {
    id: "georgia",
    label: "Georgia (serif)",
    stack: "Georgia, 'Times New Roman', serif",
  },
  {
    id: "noto-serif",
    label: "Noto Serif",
    stack: '"Noto Serif", Georgia, serif',
  },
  {
    id: "liberation-serif",
    label: "Liberation Serif",
    stack: '"Liberation Serif", "Times New Roman", Times, serif',
  },
  {
    id: "dejavu-serif",
    label: "DejaVu Serif",
    stack: '"DejaVu Serif", Georgia, serif',
  },
  {
    id: "mono",
    label: "Monospace",
    stack:
      'ui-monospace, "SFMono-Regular", Menlo, Consolas, "Liberation Mono", monospace',
  },
  {
    id: "noto-mono",
    label: "Noto Sans Mono",
    stack: '"Noto Sans Mono", "DejaVu Sans Mono", monospace',
  },
  {
    id: "serif",
    label: "Serif (generic)",
    stack: "serif",
  },
  {
    id: "sans-generic",
    label: "Sans-serif (generic)",
    stack: "sans-serif",
  },
] as const;

export const DEFAULT_FONT_STACK = FONT_STACKS[0].stack;

/** Every system stack as a plain string array — handy for tests. */
export function fontStackValues(): string[] {
  return FONT_STACKS.map((f) => f.stack);
}

/**
 * Build a safe, unique family name for a locally loaded font file.
 * Pure — unit tested.
 */
export function localFontFamily(fileName: string): string {
  const base = fileName.replace(/\.[^.]+$/, "");
  const slug =
    base
      .normalize("NFKD")
      .replace(/[^\p{L}\p{N}\p{M}\s-]+/gu, "-")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/^-+|-+$/g, "")
      .slice(0, 40)
      .replace(/[\s-]+$/g, "") || "Local";
  return `Kaleido Local ${slug}`;
}

/**
 * Load a font file chosen by the user via the FontFace API and register it
 * with `document.fonts`. Everything happens locally: the file never leaves
 * the device. Returns the family name to use in `fontFamily`.
 */
export async function loadLocalFontFile(file: File): Promise<string> {
  if (typeof FontFace === "undefined" || !document.fonts) {
    throw new Error(
      "This browser does not expose the FontFace API — local font loading is unavailable.",
    );
  }
  const family = localFontFamily(file.name);
  const url = URL.createObjectURL(file);
  try {
    const face = new FontFace(family, `url(${url})`);
    await face.load();
    document.fonts.add(face);
  } catch (e) {
    URL.revokeObjectURL(url);
    const msg = e instanceof Error ? e.message : String(e);
    throw new Error(`Could not load “${file.name}” as a font: ${msg}`, { cause: e });
  }
  return family;
}

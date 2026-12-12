import { useState } from "react";
import { planRenames, type RenameMeta } from "../renamer";
import { probeFileMeta, type FileMeta } from "../pipeline/meta";
import { formatBytes } from "../format";
import {
  Dropzone,
  ErrorNote,
  Field,
  Limitation,
} from "./ui";
import { downloadSequentially } from "./download";;

interface Entry {
  key: string;
  file: File;
  meta: FileMeta;
}

const TOKENS = [
  "{name}",
  "{index:000}",
  "{date}",
  "{width}",
  "{height}",
  "{duration}s",
  "{type}",
  "{size}",
];

/**
 * Pattern-based batch renamer. Browsers cannot rename files on disk, so
 * the tool downloads copies under the new names — stated plainly in the UI.
 */
export function SmartRenamer() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [pattern, setPattern] = useState("{name}_{index:000}");
  const [startIndex, setStartIndex] = useState(1);
  const [resolve, setResolve] = useState(true);
  const [busyCount, setBusyCount] = useState(0);

  const addFiles = async (files: File[]) => {
    setBusyCount((n) => n + files.length);
    for (const file of files) {
      const meta = await probeFileMeta(file);
      setEntries((prev) => [...prev, { key: `${file.name}-${file.size}-${Math.random().toString(36).slice(2)}`, file, meta }]);
      setBusyCount((n) => Math.max(0, n - 1));
    }
  };

  const metas: RenameMeta[] = entries.map((e) => ({
    name: e.file.name,
    lastModified: e.file.lastModified,
    size: e.file.size,
    width: e.meta.width,
    height: e.meta.height,
    durationSec: e.meta.durationSec,
  }));

  const plan = pattern.trim()
    ? planRenames(metas, pattern, startIndex, { resolveConflicts: resolve })
    : [];
  const collisions = new Set(
    plan.map((p) => p.new.toLowerCase()),
  ).size !== plan.length;

  const download = async (index: number) => {
    const entry = entries[index];
    if (!entry || !plan[index]) return;
    await downloadSequentially([
      { url: URL.createObjectURL(entry.file), name: plan[index].new },
    ]);
  };

  const downloadAll = async () => {
    const items = entries.map((entry, i) => ({
      url: URL.createObjectURL(entry.file),
      name: plan[i]?.new ?? entry.file.name,
    }));
    await downloadSequentially(items);
  };

  return (
    <div className="card">
      <Dropzone
        accept="*/*"
        multiple
        title="Drop files to rename"
        hint="Images, videos, audio, documents — metadata tokens are probed locally"
        onFiles={(files) => void addFiles(files)}
      />

      {entries.length > 0 && (
        <>
          <div className="grid grid-2" style={{ marginTop: 14, gap: 12 }}>
            <Field
              label="Pattern"
              hint="Unknown numeric tokens render as 0; unknown tokens stay visible"
            >
              <input
                className="mono"
                value={pattern}
                onChange={(e) => setPattern(e.target.value)}
                style={{ width: "100%" }}
              />
            </Field>
            <div style={{ display: "grid", gap: 8, alignContent: "start" }}>
              <div className="row wrap" style={{ gap: 6 }}>
                {TOKENS.map((t) => (
                  <button
                    key={t}
                    className="chip"
                    onClick={() => setPattern((p) => p + t)}
                    title="Insert token"
                  >
                    {t}
                  </button>
                ))}
              </div>
              <div className="row wrap" style={{ gap: 12 }}>
                <label className="row small" style={{ gap: 6 }}>
                  Start index
                  <input
                    type="number"
                    min={0}
                    value={startIndex}
                    style={{ width: 90 }}
                    onChange={(e) => setStartIndex(Math.max(0, Number(e.target.value) || 0))}
                  />
                </label>
                <label className="row small" style={{ gap: 6 }}>
                  <input
                    type="checkbox"
                    checked={resolve}
                    onChange={(e) => setResolve(e.target.checked)}
                  />
                  Resolve collisions with “ (1)”, “ (2)”…
                </label>
              </div>
            </div>
          </div>

          {busyCount > 0 && (
            <div className="notice notice-info" style={{ marginTop: 12 }}>
              Probing metadata for {busyCount} file(s)…
            </div>
          )}
          {!pattern.trim() && <ErrorNote>Enter a pattern to preview names.</ErrorNote>}
          {collisions && (
            <ErrorNote>
              Two or more files would get the same name — enable conflict resolution or change
              the pattern.
            </ErrorNote>
          )}

          <div className="row" style={{ marginTop: 14 }}>
            <button
              className="btn btn-primary"
              disabled={plan.length === 0 || collisions}
              onClick={() => void downloadAll()}
            >
              Download {plan.length} renamed cop{plan.length === 1 ? "y" : "ies"}
            </button>
            <span className="muted small">
              {entries.length} file(s) · pattern “{pattern}”
            </span>
          </div>

          <div style={{ marginTop: 12, maxHeight: 360, overflowY: "auto" }}>
            <div className="table-wrap"><table className="table">
              <thead>
                <tr>
                  <th>Current name</th>
                  <th>New name</th>
                  <th>Size</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {entries.map((entry, i) => (
                  <tr key={entry.key}>
                    <td className="mono" style={{ textDecoration: "line-through", opacity: 0.7 }}>
                      {entry.file.name}
                    </td>
                    <td className="mono" style={{ fontWeight: 600 }}>
                      {plan[i]?.new ?? "—"}
                    </td>
                    <td className="muted small">{formatBytes(entry.file.size)}</td>
                    <td>
                      <button
                        className="btn btn-sm"
                        disabled={!plan[i]}
                        onClick={() => void download(i)}
                      >
                        Save copy
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          </div>
        </>
      )}

      <Limitation>
        <strong>Browsers cannot rename files on disk.</strong> This tool downloads{" "}
        <em>copies</em> of your files under the new names — the originals are never touched or
        uploaded. {widthTokenNote()}
      </Limitation>
    </div>
  );
}

function widthTokenNote(): string {
  return "{width} {height} {duration}s come from a local metadata probe and show 0 when the browser can't read them.";
}

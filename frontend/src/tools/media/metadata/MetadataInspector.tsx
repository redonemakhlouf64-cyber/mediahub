/**
 * Metadata Inspector — drops a media file in, gets a real container parse:
 * MP4/MOV and WebM boxes, PNG chunks, JPEG markers, WAV RIFF headers.
 * All parsing is pure and local (see ./index.ts + sibling parsers).
 */

import { useState } from "react";
import { FileSearch } from "lucide-react";
import { inspectMedia, type Inspection } from "./index";
import { MediaDropzone, Notice } from "../common/ui";
import { formatBytes } from "../common/format";;

interface Loaded {
  name: string;
  size: number;
  inspection: Inspection;
}

export function MetadataInspector() {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);

  const onFile = async (file: File) => {
    setError(null);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      setLoaded({ name: file.name, size: bytes.length, inspection: inspectMedia(bytes, file.name) });
    } catch (e) {
      setLoaded(null);
      setError(e instanceof Error ? e.message : "Could not read that file.");
    }
  };

  if (!loaded) {
    return (
      <div data-testid="metadata-inspector">
        {error && <Notice kind="err">{error}</Notice>}
        <MediaDropzone
          accept="video/*,image/*,audio/*,.mp4,.mov,.webm,.mkv,.png,.jpg,.jpeg,.wav"
          title="Inspect a media file"
          hint="MP4/MOV, WebM/MKV, PNG, JPEG, WAV — parsed directly from the bytes, nothing is uploaded"
          onFiles={(files) => void onFile(files[0])}
        />
      </div>
    );
  }

  const { inspection } = loaded;
  return (
    <div data-testid="metadata-inspector" style={{ display: "grid", gap: 12 }}>
      <div className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "baseline" }}>
        <FileSearch size={16} />
        <strong>{loaded.name}</strong>
        <span className="badge">{inspection.format}</span>
        <span className="badge">{inspection.kind}</span>
        <span className="small muted">{formatBytes(loaded.size)}</span>
        <span className="spacer" />
        <button type="button" className="btn btn-sm" onClick={() => setLoaded(null)}>
          Inspect another
        </button>
      </div>

      {inspection.rows.length === 0 ? (
        <Notice kind="warn">Format recognised, but no metadata fields were found in it.</Notice>
      ) : (
        <div className="table-wrap"><table className="table">
          <tbody>
            {inspection.rows.map((row) => (
              <tr key={row.label}>
                <td className="small muted" style={{ whiteSpace: "nowrap", width: 220 }}>
                  {row.label}
                </td>
                <td className="mono small">{row.value}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      )}

      {inspection.notes.length > 0 && (
        <div style={{ display: "grid", gap: 4 }}>
          {inspection.notes.map((note) => (
            <Notice key={note} kind="info">
              {note}
            </Notice>
          ))}
        </div>
      )}
    </div>
  );
}

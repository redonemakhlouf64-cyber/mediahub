/**
 * EXIF Viewer — reads JPEG EXIF (camera, capture settings, GPS) with the
 * in-house parser and can strip metadata before sharing. Non-JPEG inputs
 * are reported honestly instead of showing empty sections.
 */

import { useState } from "react";
import { Eye, ShieldOff } from "lucide-react";
import { parseExif, type ExifResult } from "./exif";
import { stripExif } from "./strip";
import { downloadBytes } from "../common/download";
import { MediaDropzone, Notice } from "../common/ui";
import { formatBytes } from "../common/format";;

interface Loaded {
  name: string;
  size: number;
  bytes: Uint8Array;
  result: ExifResult;
}

function Row({ label, value }: { label: string; value: string | number | undefined }) {
  if (value === undefined || value === "" || value === null) return null;
  return (
    <tr>
      <td className="small muted" style={{ whiteSpace: "nowrap", width: 190 }}>
        {label}
      </td>
      <td className="mono small">{String(value)}</td>
    </tr>
  );
}

export function ExifViewer() {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const onFile = async (file: File) => {
    setError(null);
    setNotice(null);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      setLoaded({ name: file.name, size: bytes.length, bytes, result: parseExif(bytes) });
    } catch (e) {
      setLoaded(null);
      setError(e instanceof Error ? e.message : "Could not read that file.");
    }
  };

  const strip = () => {
    if (!loaded) return;
    try {
      const out = stripExif(loaded.bytes);
      const dot = loaded.name.lastIndexOf(".");
      const base = dot > 0 ? loaded.name.slice(0, dot) : loaded.name;
      const ext = dot > 0 ? loaded.name.slice(dot) : out.format === "png" ? ".png" : ".jpg";
      downloadBytes(
        out.bytes,
        `${base}-stripped${ext}`,
        out.format === "png" ? "image/png" : "image/jpeg",
      );
      setNotice(
        out.hadExif
          ? `Removed ${out.removed} segment(s): ${out.removedLabels.join(", ") || "metadata blocks"}. ` +
              `Wrote ${formatBytes(out.bytes.length)} (${out.bytes.length < loaded.size ? "smaller" : "same size"} than the original).`
          : "That file carries no EXIF/XMP metadata — nothing to remove.",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Strip failed.");
    }
  };

  if (!loaded) {
    return (
      <div data-testid="exif-viewer">
        {error && <Notice kind="err">{error}</Notice>}
        <MediaDropzone
          accept="image/*,.jpg,.jpeg,.png"
          title="Open an image to read its EXIF"
          hint="JPEG EXIF is read in full (camera, lens, exposure, GPS); PNG is accepted for metadata stripping"
          onFiles={(files) => void onFile(files[0])}
        />
      </div>
    );
  }

  const r = loaded.result;
  return (
    <div data-testid="exif-viewer" style={{ display: "grid", gap: 12 }}>
      <div className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "baseline" }}>
        <Eye size={16} />
        <strong>{loaded.name}</strong>
        <span className="small muted">{formatBytes(loaded.size)}</span>
        {r.present && <span className="badge">EXIF found</span>}
        <span className="spacer" />
        <button type="button" className="btn btn-primary btn-sm" onClick={strip}>
          <ShieldOff size={14} /> Strip & download
        </button>
        <button type="button" className="btn btn-sm" onClick={() => setLoaded(null)}>
          Open another
        </button>
      </div>

      {error && <Notice kind="err">{error}</Notice>}
      {notice && <Notice kind="ok">{notice}</Notice>}

      {!r.present ? (
        <Notice kind="warn">
          No EXIF block found. {r.warnings.join(" ") || "The file has no readable EXIF segment."}
        </Notice>
      ) : (
        <>
          <div className="table-wrap"><table className="table">
            <tbody>
              <Row label="Camera make" value={r.make} />
              <Row label="Camera model" value={r.model} />
              <Row label="Software" value={r.software} />
              <Row label="Date taken" value={r.dateTimeOriginal ?? r.dateTime} />
              <Row label="Orientation" value={r.orientationLabel} />
              <Row label="Resolution" value={r.xResolution !== undefined ? `${r.xResolution} × ${r.yResolution ?? "?"} ${r.resolutionUnit ?? ""}` : undefined} />
              <Row label="Exposure" value={r.exposureTime} />
              <Row label="Aperture" value={r.fNumber} />
              <Row label="ISO" value={r.iso} />
              <Row label="Focal length" value={r.focalLength} />
              <Row label="Exposure bias" value={r.exposureBias} />
              <Row label="Metering" value={r.meteringMode} />
              <Row label="Flash" value={r.flash} />
              <Row label="Color space" value={r.colorSpace} />
              {r.gps && (
                <>
                  <Row label="GPS tags" value={r.gps.tags.join(", ")} />
                  <Row
                    label="GPS coordinates"
                    value={
                      r.gps.latitude !== undefined && r.gps.longitude !== undefined
                        ? `${r.gps.latitude.toFixed(6)}, ${r.gps.longitude.toFixed(6)}`
                        : "present but incomplete"
                    }
                  />
                  <Row label="GPS altitude" value={r.gps.altitude} />
                </>
              )}
            </tbody>
          </table></div>
          {r.skippedTags > 0 && (
            <Notice kind="info">{r.skippedTags} unknown tag(s) were skipped by the parser.</Notice>
          )}
          {r.warnings.map((w) => (
            <Notice key={w} kind="warn">
              {w}
            </Notice>
          ))}
        </>
      )}
    </div>
  );
}

/**
 * QR Code Generator — live encoding with SVG and PNG export.
 *
 * Encoding is the shared, tested encoder in ./qr-encoder (byte mode,
 * versions 1–8, EC levels L/M/Q/H); this file is only UI.
 */
import { useMemo, useState } from "react";
import { Download, Image as ImageIcon, QrCode } from "lucide-react";
import {
  EC_LEVELS,
  MAX_BYTE_LENGTH,
  encodeQr,
  qrToSvg,
  type EcLevel,
  type QrMatrix,
} from "./qr-encoder";
import { qrToPngBlob } from "./qr-export";
import { downloadDataUri, downloadBytes } from "../common/download";
import { Field, Notice, Stat } from "../common/ui";
import { errorMessage, formatBytes } from "../common/format";;

const byteLength = (text: string): number => new TextEncoder().encode(text).length;

export function QrTool() {
  const [text, setText] = useState("https://kaleido.studio");
  const [level, setLevel] = useState<EcLevel>("M");
  const [moduleSize, setModuleSize] = useState(8);
  const [notice, setNotice] = useState<{ kind: "info" | "warn" | "err" | "ok"; msg: string } | null>(
    null,
  );

  const result: { qr?: QrMatrix; error?: string } = useMemo(() => {
    if (text.length === 0) return { error: "Enter some text to encode." };
    try {
      return { qr: encodeQr(text, level) };
    } catch (e) {
      return { error: errorMessage(e) };
    }
  }, [text, level]);

  const svg = useMemo(
    () => (result.qr ? qrToSvg(result.qr, 4, moduleSize) : null),
    [result.qr, moduleSize],
  );

  const bytes = byteLength(text);

  const saveSvg = (): void => {
    if (!svg) return;
    try {
      setNotice(null);
      downloadDataUri(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`, "qr-code.svg");
      setNotice({ kind: "ok", msg: "SVG downloaded — vector, scales to any size." });
    } catch (e) {
      setNotice({ kind: "err", msg: errorMessage(e) });
    }
  };

  const savePng = async (): Promise<void> => {
    if (!result.qr) return;
    setNotice(null);
    try {
      const blob = await qrToPngBlob(result.qr, moduleSize);
      downloadBytes(new Uint8Array(await blob.arrayBuffer()), "qr-code.png", "image/png");
      setNotice({ kind: "ok", msg: `PNG downloaded (${formatBytes(blob.size)}).` });
    } catch (e) {
      setNotice({ kind: "err", msg: errorMessage(e) });
    }
  };

  return (
    <div className="grid grid-2">
      <div className="card" style={{ display: "grid", gap: 12, alignContent: "start" }}>
        <Field
          label="Text or URL"
          hint="UTF-8 text. Wi-Fi configs: WIFI:T:WPA;S:network;P:password;;"
        >
          <textarea
            className="mono"
            rows={5}
            value={text}
            placeholder="https://example.com"
            onChange={(e) => {
              setText(e.target.value);
              setNotice(null);
            }}
            style={{
              resize: "vertical",
              width: "100%",
              background: "var(--bg-sunken)",
              color: "var(--text-primary)",
              border: "1px solid var(--glass-border)",
              borderRadius: "var(--r-sm)",
              padding: "8px 10px",
              font: "inherit",
              fontSize: "var(--fs-sm)",
            }}
          />
        </Field>

        <div className="row wrap" style={{ gap: 12, alignItems: "end" }}>
          <Field label="Error correction" hint="Higher = more redundant, denser code.">
            <select
              className="mono"
              value={level}
              onChange={(e) => setLevel(e.target.value as EcLevel)}
            >
              {EC_LEVELS.map((l) => (
                <option key={l} value={l}>
                  {l} — {l === "L" ? "7%" : l === "M" ? "15%" : l === "Q" ? "25%" : "30%"} recoverable
                </option>
              ))}
            </select>
          </Field>
          <Field label="Module size (px)">
            <select
              className="mono"
              value={moduleSize}
              onChange={(e) => setModuleSize(Number(e.target.value))}
            >
              {[4, 6, 8, 12, 16].map((s) => (
                <option key={s} value={s}>
                  {s} px
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="row wrap" style={{ gap: 8 }}>
          <button className="btn btn-primary" disabled={!result.qr} onClick={saveSvg}>
            <Download size={15} /> Download SVG
          </button>
          <button className="btn" disabled={!result.qr} onClick={savePng}>
            <ImageIcon size={15} /> Download PNG
          </button>
          <div className="spacer" />
          <span className="mono small muted">
            {bytes} / {MAX_BYTE_LENGTH} bytes
          </span>
        </div>

        {result.error && (
          <Notice kind="err">
            <strong>Cannot encode.</strong> {result.error}
          </Notice>
        )}
        {notice && <Notice kind={notice.kind}>{notice.msg}</Notice>}

        <Notice kind="info">
          Encoding runs entirely in this tab — the text never leaves the page. PNG export needs a
          working canvas; SVG does not.
        </Notice>
      </div>

      <div className="card" style={{ display: "grid", gap: 12, alignContent: "start" }}>
        <div className="row" style={{ gap: 8 }}>
          <QrCode size={18} />
          <strong>Preview</strong>
          <div className="spacer" />
          <span className="small muted">{result.qr ? `version ${result.qr.version}` : "—"}</span>
        </div>

        <div
          data-testid="qr-preview"
          style={{
            display: "grid",
            placeItems: "center",
            minHeight: 260,
            background: "#fff",
            borderRadius: 8,
            padding: 12,
            overflow: "auto",
          }}
        >
          {svg ? (
            <div dangerouslySetInnerHTML={{ __html: svg }} style={{ lineHeight: 0 }} />
          ) : (
            <span className="muted small">Nothing to show yet.</span>
          )}
        </div>

        <div className="stat-grid">
          <Stat k="Version" v={result.qr ? String(result.qr.version) : "—"} />
          <Stat k="Modules" v={result.qr ? `${result.qr.size}×${result.qr.size}` : "—"} />
          <Stat k="EC level" v={result.qr ? result.qr.ecLevel : "—"} />
          <Stat k="Mask" v={result.qr ? String(result.qr.mask) : "—"} />
        </div>
      </div>
    </div>
  );
}

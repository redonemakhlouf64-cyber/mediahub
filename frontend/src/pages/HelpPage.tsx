import { Link } from "react-router-dom";
import { TOOLS } from "../registry/tools";
import { isUsable } from "../lib/status";
import { statusKey, useT } from "../i18n";

export function HelpPage() {
  const t = useT();
  const counts = TOOLS.reduce<Record<string, number>>((acc, t) => {
    acc[t.status] = (acc[t.status] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <div>
      <div className="page-head">
        <h1>{t("page.help")}</h1>
        <p>
          Kaleido Studio is an open-source (MIT) creative media platform: video editing,
          image/audio processing, subtitles, design and downloader tools in one interface.
        </p>
      </div>

      <div className="grid grid-2">
        <div className="card">
          <div className="tool-name">Honest capability reporting</div>
          <div className="tool-desc">
            Every tool carries one of seven statuses. Nothing is labelled complete unless a
            real pipeline backs it:
            <div className="row wrap" style={{ gap: 6, marginTop: 10 }}>
              {Object.entries(counts).map(([s, n]) => (
                <span key={s} className="pill pill-muted">
                  {t(statusKey(s as Parameters<typeof statusKey>[0]))}: {n}
                </span>
              ))}
            </div>
            <div style={{ marginTop: 10 }}>
              {TOOLS.filter((t) => isUsable(t.status)).length} of {TOOLS.length} tools are
              usable in this build.
            </div>
          </div>
        </div>

        <div className="card">
          <div className="tool-name">Keyboard shortcuts</div>
          <div className="table-wrap"><table className="table" style={{ marginTop: 8 }}>
            <tbody>
              <tr>
                <td>Global search</td>
                <td>
                  <span className="kbd">Ctrl</span> <span className="kbd">K</span>
                </td>
              </tr>
              <tr>
                <td>Close dialog</td>
                <td>
                  <span className="kbd">Esc</span>
                </td>
              </tr>
              <tr>
                <td>Upload</td>
                <td>
                  Top bar <strong>Upload</strong> button
                </td>
              </tr>
            </tbody>
          </table></div>
        </div>

        <div className="card">
          <div className="tool-name">Architecture at a glance</div>
          <div className="tool-desc">
            <ul style={{ margin: "8px 0 0", paddingLeft: 18 }}>
              <li>
                <strong>Frontend</strong>: React + Vite + TypeScript — static, deployable
                anywhere, no vendor lock-in.
              </li>
              <li>
                <strong>Browser pipelines</strong>: Canvas/WebGL, Web Audio, WebCodecs,
                Web Workers, WASM.
              </li>
              <li>
                <strong>Optional backend</strong>: Python + FastAPI + FFmpeg + queue for
                extractors, transcoding and model inference.
              </li>
              <li>
                <strong>Providers &amp; registry</strong>: download sources and AI models
                are modular and independently disable-able.
              </li>
            </ul>
          </div>
        </div>

        <div className="card">
          <div className="tool-name">Download policy</div>
          <div className="tool-desc">
            Only public content you are entitled to access. The app never bypasses
            authentication, DRM, private accounts or anti-bot protections, and never
            extracts undocumented internal streaming endpoints. A source that stops working
            is marked unavailable instead of pretending to succeed.
          </div>
        </div>

        <div className="card">
          <div className="tool-name">Getting started</div>
          <div className="tool-desc">
            <div className="row wrap" style={{ gap: 8, marginTop: 8 }}>
              <Link className="btn btn-sm" to="/tools">
                Tools catalog
              </Link>
              <Link className="btn btn-sm" to="/dashboard">
                Dashboard
              </Link>
              <Link className="btn btn-sm" to="/settings">
                Settings
              </Link>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="tool-name">Repository research</div>
          <div className="tool-desc">
            100+ open-source repositories were audited for license, security, dependencies
            and fitness before integration. See <code>research/</code> and{" "}
            <code>docs/REPOSITORY_RESEARCH.md</code> in the repository for the full
            directory, license audit and rejected list.
          </div>
        </div>
      </div>
    </div>
  );
}

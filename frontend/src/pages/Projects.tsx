import { getRecents } from "../lib/storage";
import { useT } from "../i18n";
import { Link } from "react-router-dom";

export function Projects() {
  const t = useT();
  const recents = getRecents();
  return (
    <div>
      <div className="page-head">
        <h1>{t("page.projects")}</h1>
        <p>
          Project sessions are stored in your browser (IndexedDB-backed export arrives in
          Phase 3 with the editor autosave).
        </p>
      </div>
      {recents.length === 0 ? (
        <div className="empty">
          No projects yet. Open the <Link to="/video-editor">Video Editor</Link> or{" "}
          <Link to="/design-studio">Design Studio</Link> to create one.
        </div>
      ) : (
        <div className="grid grid-3">
          {recents.map((r) => (
            <div className="card" key={r.id}>
              <div className="row">
                <div style={{ flex: 1 }}>
                  <div className="tool-name">{r.name}</div>
                  <div className="tool-desc">
                    {r.kind} · opened {new Date(r.openedAt).toLocaleString()}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

import { Link } from "react-router-dom";
import { useT } from "../i18n";
import { getHistory } from "../lib/storage";

export function HistoryPage() {
  const t = useT();
  const history = getHistory();
  return (
    <div>
      <div className="page-head">
        <h1>{t("page.history")}</h1>
        <p>Completed, failed and cancelled operations from this browser. Stored locally.</p>
      </div>
      {history.length === 0 ? (
        <div className="empty">
          Nothing yet. Run a tool from the <Link to="/tools">catalog</Link> and its outcome
          will be recorded here.
        </div>
      ) : (
        <div className="card" style={{ padding: 0 }}>
          <div className="table-wrap"><table className="table">
            <thead>
              <tr>
                <th>When</th>
                <th>Tool</th>
                <th>File</th>
                <th>Outcome</th>
              </tr>
            </thead>
            <tbody>
              {history.map((h) => (
                <tr key={h.id}>
                  <td className="muted">{new Date(h.at).toLocaleString()}</td>
                  <td>{h.toolName}</td>
                  <td className="mono">{h.fileName}</td>
                  <td>
                    <span
                      className={`pill ${
                        h.outcome === "completed"
                          ? "pill-ok"
                          : h.outcome === "failed"
                            ? "pill-err"
                            : "pill-warn"
                      }`}
                    >
                      {h.outcome}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
      )}
    </div>
  );
}

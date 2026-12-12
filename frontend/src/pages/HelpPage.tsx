import { Link } from "react-router-dom";
import { TOOLS } from "../registry/tools";
import { isUsable } from "../lib/status";
import { statusKey, useT } from "../i18n";

export function HelpPage() {
  const t = useT();
  const counts = TOOLS.reduce<Record<string, number>>((acc, tool) => {
    acc[tool.status] = (acc[tool.status] ?? 0) + 1;
    return acc;
  }, {});
  const usable = TOOLS.filter((tool) => isUsable(tool.status)).length;

  return (
    <div>
      <div className="page-head">
        <h1>{t("page.help")}</h1>
        <p>{t("help.intro")}</p>
      </div>

      <div className="grid grid-2">
        <div className="card">
          <div className="tool-name">{t("help.honest-t")}</div>
          <div className="tool-desc">
            {t("help.honest-d")}
            <div className="row wrap" style={{ gap: 6, marginTop: 10 }}>
              {Object.entries(counts).map(([s, n]) => (
                <span key={s} className="pill pill-muted">
                  {t(statusKey(s as Parameters<typeof statusKey>[0]))}: {n}
                </span>
              ))}
            </div>
            <div style={{ marginTop: 10 }}>
              {t("help.honest-count", { usable, total: TOOLS.length })}
            </div>
          </div>
        </div>

        <div className="card">
          <div className="tool-name">{t("help.shortcuts-t")}</div>
          <div className="table-wrap">
            <table className="table" style={{ marginTop: 8 }}>
              <tbody>
                <tr>
                  <td>{t("help.sc-search")}</td>
                  <td>
                    <span className="kbd">Ctrl</span> <span className="kbd">K</span>
                  </td>
                </tr>
                <tr>
                  <td>{t("help.sc-close")}</td>
                  <td>
                    <span className="kbd">Esc</span>
                  </td>
                </tr>
                <tr>
                  <td>{t("help.sc-upload")}</td>
                  <td>{t("help.sc-upload-d")}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <div className="tool-name">{t("help.arch-t")}</div>
          <div className="tool-desc">
            <ul style={{ margin: "8px 0 0", paddingInlineStart: 18 }}>
              <li>
                <strong>{t("help.arch-fe-t")}</strong>: {t("help.arch-fe-d")}
              </li>
              <li>
                <strong>{t("help.arch-pipes-t")}</strong>: {t("help.arch-pipes-d")}
              </li>
              <li>
                <strong>{t("help.arch-be-t")}</strong>: {t("help.arch-be-d")}
              </li>
              <li>
                <strong>{t("help.arch-reg-t")}</strong>: {t("help.arch-reg-d")}
              </li>
            </ul>
          </div>
        </div>

        <div className="card">
          <div className="tool-name">{t("help.policy-t")}</div>
          <div className="tool-desc">{t("help.policy-d")}</div>
        </div>

        <div className="card">
          <div className="tool-name">{t("help.start-t")}</div>
          <div className="tool-desc">
            <div className="row wrap" style={{ gap: 8, marginTop: 8 }}>
              <Link className="btn btn-sm" to="/tools">
                {t("help.start-tools")}
              </Link>
              <Link className="btn btn-sm" to="/dashboard">
                {t("help.start-dash")}
              </Link>
              <Link className="btn btn-sm" to="/settings">
                {t("help.start-settings")}
              </Link>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="tool-name">{t("help.research-t")}</div>
          <div className="tool-desc">{t("help.research-d")}</div>
        </div>
      </div>
    </div>
  );
}

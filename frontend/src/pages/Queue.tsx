import { QueuePanel } from "../components/QueuePanel";
import { useT } from "../i18n";

export function Queue() {
  const t = useT();
  return (
    <div>
      <div className="page-head">
        <h1>{t("page.queue")}</h1>
        <p>{t("queue.sub")}</p>
      </div>
      <QueuePanel />
    </div>
  );
}

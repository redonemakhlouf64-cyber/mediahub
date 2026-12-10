import { QueuePanel } from "../components/QueuePanel";

export function Queue() {
  return (
    <div>
      <div className="page-head">
        <h1>Processing queue</h1>
        <p>
          Every job runs with live progress, cancellation, retry and a recorded outcome.
          Failed jobs never disappear silently.
        </p>
      </div>
      <QueuePanel />
    </div>
  );
}

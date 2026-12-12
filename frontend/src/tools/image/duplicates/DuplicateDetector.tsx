import { useEffect, useMemo, useState } from "react";
import { Copy, FileSearch, Trash2 } from "lucide-react";
import {
  computeHashes,
  groupBySimilarity,
  hammingDistance,
  hashOf,
  type HashKind,
  type ImageHashes,
} from "./hash";
import {
  closeSource,
  createCanvas,
  decodeImage,
  readPixels,
} from "../common/canvasio";
import { enqueueImageJob, throwIfAborted } from "../common/jobsBridge";
import {
  ErrorBox,
  FileDrop,
  JobProgress,
  LimitNote,
  Select,
  Slider,
} from "../common/ui";
import { bytes, copyText } from "../common/file";
import { usePickedFiles } from "../common/hooks";;

/** Images are downscaled to this cap before hashing (hashes resample anyway). */
const HASH_INPUT_MAX = 256;

interface GroupView {
  ids: string[];
  /** Worst pairwise Hamming distance inside the group (0 = identical). */
  worst: number;
}

/**
 * Duplicate Media Detector — aHash / dHash / pHash (manual 8×8 DCT-II) over
 * real decoded pixels, Hamming grouping with an adjustable threshold.
 */
export function DuplicateDetector() {
  const { picked, add, remove, clear } = usePickedFiles();
  const [kind, setKind] = useState<HashKind>("pHash");
  const [threshold, setThreshold] = useState(8);
  const [hashes, setHashes] = useState<Record<string, ImageHashes>>({});
  const [busy, setBusy] = useState(false);
  const [total, setTotal] = useState(0);
  const [finished, setFinished] = useState(0);

  // Completion clamp adjusted during render; converges once busy flips false.
  if (busy && total > 0 && finished >= total) setBusy(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [reportUrl, setReportUrl] = useState<string | null>(null);

  // Drop hashes for files the user removed.
  useEffect(() => {
    setHashes((prev) => {
      const keep = new Set(picked.map((p) => p.id));
      const keys = Object.keys(prev);
      if (keys.every((k) => keep.has(k))) return prev;
      const next: Record<string, ImageHashes> = {};
      keys.forEach((k) => {
        if (keep.has(k)) next[k] = prev[k];
      });
      return next;
    });
  }, [picked]);

  /* ------------------------------------------------------------ scanning */

  const run = () => {
    if (picked.length < 2 || busy) return;
    setBusy(true);
    setError(null);
    setFinished(0);
    setTotal(picked.length);
    setHashes({});
    setReportUrl(null);

    const settle = () => setFinished((f) => f + 1);

    picked.forEach((p) => {
      enqueueImageJob(
        "duplicate-detector",
        p.file.name,
        `Perceptual hash · ${bytes(p.file.size)}`,
        async (_job, { signal, onProgress }) => {
          try {
            onProgress(10, "Decoding…");
            const src = await decodeImage(p.file);
            throwIfAborted(signal);
            const scale = Math.min(1, HASH_INPUT_MAX / Math.max(src.width, src.height));
            const w = Math.max(1, Math.round(src.width * scale));
            const h = Math.max(1, Math.round(src.height * scale));
            const handle = createCanvas(w, h);
            handle.ctx.drawImage(src, 0, 0, w, h);
            closeSource(src);
            const rgba = readPixels(handle.ctx, w, h);
            throwIfAborted(signal);
            onProgress(60, "Computing aHash · dHash · pHash…");
            const hs = computeHashes(w, h, rgba);
            setHashes((prev) => ({ ...prev, [p.id]: hs }));
            onProgress(99, "Done");
            return {};
          } finally {
            settle();
          }
        },
      );
    });
  };

  /* ----------------------------------------------------------- grouping */

  const view = useMemo(() => {
    const entries = picked
      .filter((p) => hashes[p.id])
      .map((p) => ({ id: p.id, bits: hashOf(hashes[p.id], kind) }));
    const byId = new Map(picked.map((p) => [p.id, p]));
    const result =
      entries.length >= 2
        ? groupBySimilarity(entries, threshold)
        : { groups: [] as string[][], unique: entries.map((e) => e.id) };
    const groups: GroupView[] = result.groups.map((ids) => {
      let worst = 0;
      for (let i = 0; i < ids.length; i += 1) {
        for (let j = i + 1; j < ids.length; j += 1) {
          const a = entries.find((e) => e.id === ids[i]);
          const b = entries.find((e) => e.id === ids[j]);
          if (a && b) worst = Math.max(worst, hammingDistance(a.bits, b.bits));
        }
      }
      return { ids, worst };
    });
    return { groups, unique: result.unique, byId, scanned: entries.length };
  }, [picked, hashes, kind, threshold]);

  const duplicateCount = view.groups.reduce((n, g) => n + g.ids.length - 1, 0);
  const savedBytes = view.groups.reduce((sum, g) => {
    const sizes = g.ids.map((id) => view.byId.get(id)?.file.size ?? 0).sort((a, b) => b - a);
    return sum + sizes.slice(1).reduce((a, b) => a + b, 0);
  }, 0);

  /* ------------------------------------------------------------- report */

  const report = useMemo(() => {
    if (view.groups.length === 0) return "";
    const lines: string[] = [
      `Kaleido Studio — duplicate report (${kind}, threshold ${threshold})`,
      `${view.groups.length} group(s), ${duplicateCount} redundant file(s), ~${bytes(savedBytes)} removable`,
      "",
    ];
    view.groups.forEach((g, i) => {
      lines.push(`Group ${i + 1} — worst distance ${g.worst}/64`);
      g.ids.forEach((id) => {
        const p = view.byId.get(id);
        if (p) lines.push(`  ${p.file.name} (${bytes(p.file.size)})`);
      });
      lines.push("");
    });
    lines.push(`Unique files: ${view.unique.length}`);
    return lines.join("\n");
  }, [view, kind, threshold, duplicateCount, savedBytes]);

  useEffect(() => {
    if (!report) {
      setReportUrl(null);
      return;
    }
    const url = URL.createObjectURL(new Blob([report], { type: "text/plain" }));
    setReportUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [report]);

  const copyReport = async () => {
    const ok = await copyText(report);
    setCopied(ok);
    setTimeout(() => setCopied(false), 1400);
  };

  /* ------------------------------------------------------------ render */

  return (
    <div>
      <FileDrop
        label={`Drop images to scan (${picked.length} selected)`}
        multiple
        onFiles={add}
        disabled={busy}
      />

      {picked.length > 0 && (
        <div className="grid" style={{ gap: "var(--sp-2)", marginTop: 12 }}>
          {picked.map((p) => (
            <div className="upload-row" key={p.id}>
              <img
                src={p.url}
                alt=""
                width={34}
                height={34}
                style={{ objectFit: "cover", borderRadius: "var(--r-sm)", flex: "none" }}
              />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="ur-name">{p.file.name}</div>
                <div className="ur-sub">
                  {bytes(p.file.size)}
                  {hashes[p.id] ? " · hashed" : ""}
                </div>
              </div>
              <button
                className="btn btn-sm btn-ghost"
                onClick={() => remove(p.id)}
                disabled={busy}
                aria-label={`Remove ${p.file.name}`}
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-2" style={{ marginTop: 14, gap: "var(--sp-3)" }}>
        <div className="card">
          <Select
            label="Hash"
            value={kind}
            onChange={(v) => setKind(v as HashKind)}
            options={[
              { value: "aHash", label: "aHash — average hash (structure, fast)" },
              { value: "dHash", label: "dHash — gradient hash (edges, robust)" },
              { value: "pHash", label: "pHash — DCT perceptual (best for re-encodes)" },
            ]}
          />
          <Slider
            label="Max Hamming distance"
            value={threshold}
            min={0}
            max={32}
            onChange={setThreshold}
            format={(v) => `${v} / 64 bits`}
          />
          <div className="small muted">
            0 = only bit-identical images group. ≤6 = near-identical (re-size, re-compress).
            ≤12 = same photo with small edits. Higher starts merging look-alikes.
          </div>
          <div className="row" style={{ gap: 8, marginTop: 12 }}>
            <button
              className="btn btn-primary"
              onClick={run}
              disabled={busy || picked.length < 2}
            >
              <FileSearch size={15} />
              {busy ? "Scanning…" : `Scan ${picked.length} images`}
            </button>
            <button
              className="btn btn-ghost"
              onClick={() => {
                clear();
                setHashes({});
                setError(null);
              }}
              disabled={busy || picked.length === 0}
            >
              Clear
            </button>
          </div>
          {picked.length < 2 && (
            <div className="small muted" style={{ marginTop: 8 }}>
              Pick at least 2 images to compare.
            </div>
          )}
        </div>

        <div className="card">
          <div className="small muted" style={{ marginBottom: 6 }}>
            Result summary
          </div>
          {view.scanned > 0 ? (
            <>
              <div className="tool-desc">
                <strong>{view.groups.length}</strong> duplicate group
                {view.groups.length === 1 ? "" : "s"} · <strong>{duplicateCount}</strong>{" "}
                redundant file{duplicateCount === 1 ? "" : "s"} ·{" "}
                <strong>{bytes(savedBytes)}</strong> potentially removable ·{" "}
                {view.unique.length} unique
              </div>
              <div className="row" style={{ gap: 8, marginTop: 10, flexWrap: "wrap" }}>
                <button
                  className="btn btn-sm"
                  disabled={view.groups.length === 0}
                  onClick={copyReport}
                >
                  <Copy size={13} /> {copied ? "Copied!" : "Copy report"}
                </button>
                <a
                  className={`btn btn-sm ${reportUrl ? "" : "btn-ghost"}`}
                  href={reportUrl ?? undefined}
                  download="duplicate-report.txt"
                  aria-disabled={!reportUrl}
                  onClick={(e) => {
                    if (!reportUrl) e.preventDefault();
                  }}
                >
                  Report (.txt)
                </a>
              </div>
            </>
          ) : (
            <div className="tool-desc">
              Run a scan to group near-duplicate images by perceptual hash. Groups and the
              threshold update live afterwards — no re-scan needed when you move the slider.
            </div>
          )}
        </div>
      </div>

      {busy && (
        <JobProgress
          value={(finished / Math.max(1, total)) * 100}
          label={`${finished} of ${total} image${total === 1 ? "" : "s"} hashed`}
        />
      )}

      <ErrorBox message={error} />

      {view.groups.map((g, i) => (
        <div className="card" key={g.ids.join("-")} style={{ marginTop: 12 }}>
          <div className="row" style={{ justifyContent: "space-between", gap: 8 }}>
            <strong>
              Group {i + 1} · {g.ids.length} files
            </strong>
            <span className="pill">
              worst distance {g.worst}/64 ·{" "}
              {Math.round((1 - g.worst / 64) * 100)}% similar
            </span>
          </div>
          <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: "var(--sp-2)", marginTop: 10 }}>
            {g.ids.map((id) => {
              const p = view.byId.get(id);
              if (!p) return null;
              return (
                <div className="upload-row" key={id}>
                  <img
                    src={p.url}
                    alt=""
                    width={40}
                    height={40}
                    style={{ objectFit: "cover", borderRadius: "var(--r-sm)", flex: "none" }}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="ur-name">{p.file.name}</div>
                    <div className="ur-sub">{bytes(p.file.size)}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}

      {view.scanned > 0 && view.unique.length > 0 && (
        <div className="empty" style={{ marginTop: 12 }}>
          {view.unique.length} unique image{view.unique.length === 1 ? "" : "s"} matched
          nothing at threshold {threshold}.
        </div>
      )}

      <LimitNote>
        Perceptual hashes catch re-saves, resizes and slight re-encodes — they do not detect
        different crops, heavy edits or different photos of the same subject. Hashing runs
        on a ≤{HASH_INPUT_MAX} px grayscale copy (all three hashes computed per image).
        Videos are out of scope here: video duplicate detection needs file hashes +
        duration from the optional backend. Nothing is deleted automatically — the report
        lists candidates so you choose.
      </LimitNote>
    </div>
  );
}

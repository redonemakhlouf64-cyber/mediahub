/**
 * Left panel: media import (validated + probed), asset list with
 * add-at-playhead actions, text clip creation and re-linking for media
 * restored from a saved project (blob URLs do not survive reloads).
 */

import { useRef, useState } from "react";
import { Film, Image as ImageIcon, Link2, Music, Plus, Type } from "lucide-react";
import type { MediaAsset } from "../model/types";
import { formatTimecode } from "../model/timeline";

export interface MediaBinProps {
  assets: MediaAsset[];
  offlineIds: ReadonlySet<string>;
  importErrors: string[];
  onImport: (files: FileList) => void;
  onAddAssetClip: (asset: MediaAsset) => void;
  onAddText: () => void;
  onRelink: (assetId: string, file: File) => void;
}

function kindIcon(asset: MediaAsset) {
  if (asset.kind === "video") return <Film size={14} />;
  if (asset.kind === "audio") return <Music size={14} />;
  if (asset.mimeType === "text/kaleido") return <Type size={14} />;
  return <ImageIcon size={14} />;
}

export function MediaBin({
  assets,
  offlineIds,
  importErrors,
  onImport,
  onAddAssetClip,
  onAddText,
  onRelink,
}: MediaBinProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const relinkRef = useRef<HTMLInputElement | null>(null);
  const [pendingRelink, setPendingRelink] = useState<string | null>(null);

  const isOffline = (a: MediaAsset) =>
    a.mimeType !== "text/kaleido" && (!a.url || offlineIds.has(a.id));

  const visibleAssets = assets;

  return (
    <div className="ed-bin" data-testid="ed-media-bin">
      <div className="ed-bin-head">
        <h3>Media</h3>
        <span className="small muted">{visibleAssets.length}</span>
      </div>

      <div className="ed-bin-actions">
        <button type="button" className="btn btn-primary btn-sm" onClick={() => fileRef.current?.click()}>
          <Plus size={14} /> Import media
        </button>
        <button type="button" className="btn btn-sm" onClick={onAddText}>
          <Type size={14} /> Text clip
        </button>
        <input
          ref={fileRef}
          type="file"
          multiple
          accept="video/*,audio/*,image/*"
          hidden
          onChange={(e) => {
            if (e.target.files?.length) onImport(e.target.files);
            e.target.value = "";
          }}
        />
        <input
          ref={relinkRef}
          type="file"
          accept="video/*,audio/*,image/*"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file && pendingRelink) onRelink(pendingRelink, file);
            setPendingRelink(null);
            e.target.value = "";
          }}
        />
      </div>

      {importErrors.length > 0 && (
        <div className="notice notice-err ed-bin-errors">
          {importErrors.map((err, i) => (
            <div key={i}>{err}</div>
          ))}
        </div>
      )}

      <div className="ed-bin-list">
        {visibleAssets.length === 0 && (
          <div className="empty">
            <p className="muted">No media yet.</p>
            <p className="small muted">
              Import videos, images or audio — everything stays in your browser.
            </p>
          </div>
        )}
        {visibleAssets.map((asset) => {
          const offline = isOffline(asset);
          const meta =
            asset.mimeType === "text/kaleido"
              ? "text"
              : asset.duration > 0
                ? formatTimecode(asset.duration)
                : asset.width > 0
                  ? `${asset.width}×${asset.height}`
                  : "";
          return (
            <div key={asset.id} className={`ed-asset${offline ? " ed-asset-offline" : ""}`}>
              <span className="ed-asset-icon">{kindIcon(asset)}</span>
              <span className="ed-asset-name" title={asset.name}>
                {asset.name}
              </span>
              <span className="small muted mono">{meta}</span>
              {offline ? (
                <button
                  type="button"
                  className="ed-lane-btn"
                  title="Re-link this media file (files are not stored between sessions)"
                  onClick={() => {
                    setPendingRelink(asset.id);
                    setTimeout(() => relinkRef.current?.click(), 0);
                  }}
                >
                  <Link2 size={13} />
                </button>
              ) : asset.mimeType !== "text/kaleido" ? (
                <button
                  type="button"
                  className="ed-lane-btn"
                  title="Add clip at the playhead"
                  onClick={() => onAddAssetClip(asset)}
                >
                  <Plus size={13} />
                </button>
              ) : null}
            </div>
          );
        })}
      </div>

      <p className="small muted ed-bin-note">
        Files never leave your device. Saved projects keep media <em>references</em> — re-link after
        reloading.
      </p>
    </div>
  );
}

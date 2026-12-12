/**
 * GIF ⇄ Video converter.
 *
 * GIF → WebM: decode GIF frames (omggif), composite them over a persistent
 * canvas and record the canvas with MediaRecorder — a real WebM file comes
 * out of the browser's own encoder.
 *
 * Video → GIF: play the video muted, sample it onto a canvas in real time
 * and encode with the in-house GIF89a encoder.
 *
 * Honest limits are stated in the UI: WebM codec support depends on the
 * browser, video → GIF captures in real time, MP4 needs the backend.
 */

import { useRef, useState } from "react";
import { Film, Repeat } from "lucide-react";
import { decodeGif, type DecodedGif } from "./decode";
import { encodeGif, type GifFrame } from "./gif-encoder";
import { downloadBytes, revokeUrl } from "../common/download";
import { MediaDropzone, Notice } from "../common/ui";
import { formatBytes } from "../common/format";;

interface GifLoaded {
  name: string;
  decoded: DecodedGif;
}

interface VideoLoaded {
  name: string;
  url: string;
  width: number;
  height: number;
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

function pickWebmMime(): string | null {
  if (typeof MediaRecorder === "undefined") return null;
  for (const t of ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"]) {
    if (MediaRecorder.isTypeSupported(t)) return t;
  }
  return null;
}

/** Composite GIF frames (alpha-aware) and record the canvas to WebM. */
async function gifToWebm(decoded: DecodedGif): Promise<Blob> {
  const mime = pickWebmMime();
  if (!mime) {
    throw new Error(
      "This browser cannot record WebM (MediaRecorder unsupported). Try Chrome, Edge or Firefox.",
    );
  }
  const { width, height } = decoded;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D is unavailable.");

  const composite = new Uint8ClampedArray(width * height * 4);
  const imageData = ctx.createImageData(width, height);

  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_000_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };
  const finished = new Promise<void>((resolve, reject) => {
    recorder.onstop = () => resolve();
    recorder.onerror = () => reject(new Error("MediaRecorder failed while writing the WebM."));
  });

  recorder.start();
  for (const frame of decoded.frames) {
    // Alpha-composite this frame over the running canvas state: pixels with
    // alpha 0 are transparent in GIF, so the previous frame shows through.
    const src = frame.rgba;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        if (src[i + 3] !== 0) {
          composite[i] = src[i];
          composite[i + 1] = src[i + 1];
          composite[i + 2] = src[i + 2];
          composite[i + 3] = 255;
        }
      }
    }
    imageData.data.set(composite);
    ctx.putImageData(imageData, 0, 0);
    await sleep(Math.max(frame.delayMs, 20));
  }
  // Hold the last frame briefly so the recorder flushes it.
  await sleep(150);
  recorder.stop();
  await finished;
  stream.getTracks().forEach((t) => t.stop());
  return new Blob(chunks, { type: "video/webm" });
}

/** Sample a playing video onto a canvas in real time → GIF frames. */
async function videoToGifFrames(
  video: HTMLVideoElement,
  opts: { fps: number; maxDim: number; maxFrames: number },
  onProgress?: (n: number) => void,
): Promise<GifFrame[]> {
  const scale = Math.min(1, opts.maxDim / Math.max(video.videoWidth, video.videoHeight));
  const width = Math.max(1, Math.round(video.videoWidth * scale));
  const height = Math.max(1, Math.round(video.videoHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D is unavailable.");

  video.pause();
  video.currentTime = 0;
  video.muted = true;
  await new Promise<void>((resolve, reject) => {
    const onSeek = () => {
      video.removeEventListener("seeked", onSeek);
      resolve();
    };
    video.addEventListener("seeked", onSeek);
    video.onerror = () => reject(new Error("The browser could not decode this video."));
    // Some browsers fire no seeked event when already at 0.
    if (video.readyState >= 2 && video.currentTime === 0) resolve();
  });

  const frames: GifFrame[] = [];
  const delayMs = 1000 / opts.fps;
  await video.play();
  while (!video.ended && frames.length < opts.maxFrames) {
    ctx.drawImage(video, 0, 0, width, height);
    const { data } = ctx.getImageData(0, 0, width, height);
    frames.push({ rgba: data, width, height, delayMs });
    onProgress?.(frames.length);
    await sleep(delayMs);
  }
  video.pause();
  return frames;
}

export function GifVideoConverter() {
  const [gif, setGif] = useState<GifLoaded | null>(null);
  const [video, setVideo] = useState<VideoLoaded | null>(null);
  const [notice, setNotice] = useState<{ kind: "ok" | "warn" | "err"; msg: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [fps, setFps] = useState(10);
  const [maxDim, setMaxDim] = useState(480);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoUrlRef = useRef<string | null>(null);

  const onGifFile = async (file: File) => {
    setNotice(null);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      setGif({ name: file.name, decoded: decodeGif(bytes) });
    } catch (e) {
      setGif(null);
      setNotice({ kind: "err", msg: e instanceof Error ? e.message : "Could not decode that GIF." });
    }
  };

  const onVideoFile = (file: File) => {
    setNotice(null);
    if (videoUrlRef.current) revokeUrl(videoUrlRef.current);
    const url = URL.createObjectURL(file);
    videoUrlRef.current = url;
    setVideo({ name: file.name, url, width: 0, height: 0 });
  };

  const exportWebm = async () => {
    if (!gif) return;
    setBusy("Recording WebM…");
    setNotice(null);
    try {
      const blob = await gifToWebm(gif.decoded);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${gif.name.replace(/\.gif$/i, "") || "animation"}.webm`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setNotice({
        kind: "ok",
        msg: `Wrote ${(blob.size / 1024).toFixed(1)} KiB WebM from ${gif.decoded.frames.length} frames (codec chosen by your browser: ${pickWebmMime() ?? "n/a"}).`,
      });
    } catch (e) {
      setNotice({ kind: "err", msg: e instanceof Error ? e.message : "WebM export failed." });
    } finally {
      setBusy(null);
    }
  };

  const exportGif = async () => {
    const el = videoRef.current;
    if (!video || !el) return;
    if (el.readyState < 2) {
      setNotice({ kind: "warn", msg: "The video has not loaded yet — try again in a moment." });
      return;
    }
    setBusy("Sampling video…");
    setNotice(null);
    try {
      const frames = await videoToGifFrames(el, { fps, maxDim, maxFrames: 300 }, (n) =>
        setBusy(`Sampling video… ${n} frames`),
      );
      if (frames.length === 0) throw new Error("No frames were captured — the video may be empty.");
      setBusy("Encoding GIF…");
      await sleep(0); // let the status text paint before the encode blocks
      const bytes = encodeGif(frames, { loop: 0, maxColors: 256 });
      downloadBytes(bytes, `${video.name.replace(/\.[^.]+$/, "") || "clip"}.gif`, "image/gif");
      setNotice({
        kind: "ok",
        msg: `Captured ${frames.length} frames in real time (${frames[0].width}×${frames[0].height}) → ${formatBytes(bytes.length)} GIF.`,
      });
    } catch (e) {
      setNotice({ kind: "err", msg: e instanceof Error ? e.message : "GIF export failed." });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div data-testid="gif-video-converter" style={{ display: "grid", gap: 16 }}>
      <Notice kind="info">
        Honest scope: GIF → WebM and video → GIF both run in your browser. MP4 output requires the
        optional FFmpeg backend. Video → GIF samples in real time while the video plays (up to 300
        frames).
      </Notice>

      <div className="grid" style={{ gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))" }}>
        {/* GIF → WebM */}
        <section className="card" style={{ padding: 14, display: "grid", gap: 10, alignContent: "start" }}>
          <h3 style={{ margin: 0, display: "flex", gap: 8, alignItems: "center" }}>
            <Repeat size={16} /> GIF → WebM
          </h3>
          <MediaDropzone
            accept=".gif,image/gif"
            title="Open a GIF"
            hint="Decoded frame by frame, then recorded to WebM with MediaRecorder"
            onFiles={(files) => void onGifFile(files[0])}
          />
          {gif && (
            <>
              <div className="small">
                <strong>{gif.name}</strong> — {gif.decoded.width}×{gif.decoded.height},{" "}
                {gif.decoded.frames.length} frames,{" "}
                {gif.decoded.loopCount === 0 ? "loops forever" : gif.decoded.loopCount === null ? "plays once" : `loops ${gif.decoded.loopCount}×`}
              </div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => void exportWebm()}
                disabled={busy !== null}
              >
                <Film size={14} /> Export WebM
              </button>
            </>
          )}
        </section>

        {/* Video → GIF */}
        <section className="card" style={{ padding: 14, display: "grid", gap: 10, alignContent: "start" }}>
          <h3 style={{ margin: 0, display: "flex", gap: 8, alignItems: "center" }}>
            <Film size={16} /> Video → GIF
          </h3>
          <MediaDropzone
            accept="video/*,.mp4,.webm,.mov,.mkv"
            title="Open a video"
            hint="Sampled onto a canvas while it plays, encoded with the in-house GIF89a encoder"
            onFiles={(files) => onVideoFile(files[0])}
          />
          {video && (
            <>
              <video
                ref={videoRef}
                src={video.url}
                controls
                muted
                style={{ width: "100%", maxHeight: 220, borderRadius: 8, background: "#000" }}
                onLoadedMetadata={(e) =>
                  setVideo((v) =>
                    v
                      ? { ...v, width: e.currentTarget.videoWidth, height: e.currentTarget.videoHeight }
                      : v,
                  )
                }
              />
              <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
                <label className="small muted">
                  FPS{" "}
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={fps}
                    style={{ width: 56 }}
                    onChange={(e) => setFps(Math.min(30, Math.max(1, Number(e.target.value) || 10)))}
                  />
                </label>
                <label className="small muted">
                  Max width{" "}
                  <input
                    type="number"
                    min={64}
                    max={1280}
                    step={16}
                    value={maxDim}
                    style={{ width: 72 }}
                    onChange={(e) => setMaxDim(Math.min(1280, Math.max(64, Number(e.target.value) || 480)))}
                  />
                </label>
                {video.width > 0 && (
                  <span className="small muted">
                    source {video.width}×{video.height}
                  </span>
                )}
              </div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => void exportGif()}
                disabled={busy !== null}
              >
                <Film size={14} /> Capture to GIF
              </button>
            </>
          )}
        </section>
      </div>

      {busy && (
        <Notice kind="info" >
          {busy}
        </Notice>
      )}
      {notice && <Notice kind={notice.kind}>{notice.msg}</Notice>}
    </div>
  );
}

/**
 * Background Studio — real in-browser chroma key (green-screen removal).
 *
 * The keying runs on the GPU: a WebGL fragment shader computes YUV chroma
 * distance against a key colour with adjustable similarity/smoothness and
 * spill suppression, then composites over transparent / solid / image
 * backgrounds. Works on images and videos, with click-to-pick key colour,
 * PNG frame export and real-time video recording (MediaRecorder).
 *
 * AI subject matting (SAM 2 / RVM / BiRefNet) is NOT attempted here — it
 * requires the optional backend, and the capability report says so honestly.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Download, Pause, Pipette, Play, RotateCcw, Square, Video } from "lucide-react";
import { Dropzone, ErrorNote, Field, Limitation, Stat } from "./ui";
import { triggerDownload } from "./download";;
import { hexToRgb, mimeToExt, probeChromaExportMime, rgbToHex } from "../chroma";

/** Preview/recording cap so real-time GPU upload stays smooth on phones. */
const MAX_DIM = 1920;

type SrcKind = "image" | "video";
type BgMode = "transparent" | "color" | "image";

interface Source {
  kind: SrcKind;
  url: string;
  name: string;
}

interface GlState {
  gl: WebGLRenderingContext;
  prog: WebGLProgram;
  loc: Record<string, WebGLUniformLocation | null>;
  texSrc: WebGLTexture;
  texBg: WebGLTexture;
}

const VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uSrc;
uniform sampler2D uBg;
uniform int uBgMode;      // 0 transparent · 1 solid · 2 image
uniform vec3 uKey;
uniform float uSim;
uniform float uSmooth;
uniform float uSpill;
uniform vec3 uBgColor;

vec3 toYuv(vec3 c) {
  float y = 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
  return vec3(y, (c.b - y) * 0.565, (c.r - y) * 0.713);
}

void main() {
  vec4 src = texture2D(uSrc, vUv);
  vec3 yuv = toYuv(src.rgb);
  vec3 key = toYuv(uKey);
  float d = distance(yuv.yz, key.yz);
  float alpha = smoothstep(uSim, uSim + max(uSmooth, 0.0001), d);

  // Spill suppression: desaturate edge pixels toward luma so the green
  // fringe disappears while fully-opaque foreground stays untouched.
  float luma = dot(src.rgb, vec3(0.299, 0.587, 0.114));
  float k = clamp((1.0 - alpha) * uSpill, 0.0, 1.0);
  vec3 fg = mix(src.rgb, vec3(luma), k);

  if (uBgMode == 0) {
    gl_FragColor = vec4(fg, alpha * src.a);
  } else if (uBgMode == 1) {
    gl_FragColor = vec4(mix(uBgColor, fg, alpha * src.a), 1.0);
  } else {
    vec3 bg = texture2D(uBg, vUv).rgb;
    gl_FragColor = vec4(mix(bg, fg, alpha * src.a), 1.0);
  }
}`;

function compile(gl: WebGLRenderingContext, type: number, source: string): WebGLShader {
  const sh = gl.createShader(type);
  if (!sh) throw new Error("createShader failed");
  gl.shaderSource(sh, source);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error(log || "shader compilation failed");
  }
  return sh;
}

function makeTexture(gl: WebGLRenderingContext): WebGLTexture {
  const tex = gl.createTexture();
  if (!tex) throw new Error("createTexture failed");
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  //1×1 transparent pixel so sampling is defined before the first upload.
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
  return tex;
}

export function ChromaKeyStudio() {
  const [src, setSrc] = useState<Source | null>(null);
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null);
  const [keyColor, setKeyColor] = useState("#00b140");
  const [similarity, setSimilarity] = useState(0.2);
  const [smoothness, setSmoothness] = useState(0.12);
  const [spill, setSpill] = useState(0.6);
  const [bgMode, setBgMode] = useState<BgMode>("color");
  const [bgColor, setBgColor] = useState("#101828");
  const [bgUrl, setBgUrl] = useState<string | null>(null);
  const [bgName, setBgName] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recNote, setRecNote] = useState<string | null>(null);
  const [webglOk, setWebglOk] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const bgImgRef = useRef<HTMLImageElement>(null);
  const glRef = useRef<GlState | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const srcDirtyRef = useRef(true);
  const bgDirtyRef = useRef(true);
  const playingRef = useRef(false);

  const keyRgb = hexToRgb(keyColor) ?? [0, 177, 64];
  const bgRgb = hexToRgb(bgColor) ?? [16, 24, 40];

  // Live params for the render loop without restarting it.
  const paramsRef = useRef({
    kind: "image" as SrcKind,
    keyRgb,
    sim: similarity,
    smooth: smoothness,
    spill,
    bgMode,
    bgRgb,
  });
  useEffect(() => {
    paramsRef.current = {
      kind: src?.kind ?? "image",
      keyRgb,
      sim: similarity,
      smooth: smoothness,
      spill,
      bgMode,
      bgRgb,
    };
    playingRef.current = playing;
  });

  /* ------------------------------- source ------------------------------- */

  const acceptSource = (files: File[]) => {
    const f = files[0];
    if (!f) return;
    const kind: SrcKind | null = f.type.startsWith("video/")
      ? "video"
      : f.type.startsWith("image/")
        ? "image"
        : null;
    if (!kind) {
      setError(`“${f.name}” is not a video or image file.`);
      return;
    }
    setError(null);
    setPicking(false);
    setPlaying(false);
    setDims(null);
    srcDirtyRef.current = true;
    const url = URL.createObjectURL(f);
    setSrc((prev) => {
      if (prev) URL.revokeObjectURL?.(prev.url);
      return { kind, url, name: f.name };
    });
  };

  const clearSource = () => {
    setPlaying(false);
    setDims(null);
    setSrc((prev) => {
      if (prev) URL.revokeObjectURL?.(prev.url);
      return null;
    });
  };

  const pickBackground = (files: File[]) => {
    const f = files[0];
    if (!f) return;
    if (!f.type.startsWith("image/")) {
      setError("Background must be an image file.");
      return;
    }
    setError(null);
    const url = URL.createObjectURL(f);
    setBgUrl((prev) => {
      if (prev) URL.revokeObjectURL?.(prev);
      return url;
    });
    setBgName(f.name);
    bgDirtyRef.current = true;
    setBgMode("image");
  };

  /* ------------------------------- WebGL -------------------------------- */

  useEffect(() => {
    if (!src) {
      glRef.current = null;
      return;
    }
    if (glRef.current) {
      srcDirtyRef.current = true;
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    let gl: WebGLRenderingContext | null;
    try {
      gl = canvas.getContext("webgl", {
        alpha: true,
        premultipliedAlpha: false, // shader outputs straight (non-premultiplied) alpha
        preserveDrawingBuffer: true, // needed for PNG export of the last frame
      });
      if (!gl) throw new Error("WebGL context unavailable");
      const vs = compile(gl, gl.VERTEX_SHADER, VERT);
      const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
      const prog = gl.createProgram();
      if (!prog) throw new Error("createProgram failed");
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(prog) || "program link failed");
      }
      gl.deleteShader(vs);
      gl.deleteShader(fs);

      const quad = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, quad);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
        gl.STATIC_DRAW,
      );
      const aPos = gl.getAttribLocation(prog, "aPos");
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

      const texSrc = makeTexture(gl);
      const texBg = makeTexture(gl);
      const loc: Record<string, WebGLUniformLocation | null> = {};
      for (const n of ["uSrc", "uBg", "uBgMode", "uKey", "uSim", "uSmooth", "uSpill", "uBgColor"]) {
        loc[n] = gl.getUniformLocation(prog, n);
      }
      glRef.current = { gl, prog, loc, texSrc, texBg };
      srcDirtyRef.current = true;
      setWebglOk(true);
      return () => {
        const st = glRef.current;
        if (st) {
          st.gl.deleteProgram(st.prog);
          st.gl.deleteTexture(st.texSrc);
          st.gl.deleteTexture(st.texBg);
        }
        glRef.current = null;
      };
    } catch (err) {
      glRef.current = null;
      setWebglOk(false);
      setError(
        `WebGL is unavailable in this browser — chroma keying cannot run here (${err instanceof Error ? err.message : "no WebGL"}).`,
      );
    }
  }, [src]);

  const drawFrame = useCallback(() => {
    const st = glRef.current;
    const canvas = canvasRef.current;
    if (!st || !canvas || canvas.width === 0 || canvas.height === 0) return;
    const p = paramsRef.current;
    const { gl, loc, texSrc, texBg } = st;

    const srcEl: HTMLImageElement | HTMLVideoElement | null =
      p.kind === "video" ? videoRef.current : imgRef.current;
    if (!srcEl) return;

    if (p.kind === "video") {
      const v = srcEl as HTMLVideoElement;
      if (v.readyState >= 2 && (playingRef.current || srcDirtyRef.current)) {
        gl.bindTexture(gl.TEXTURE_2D, texSrc);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, v);
        srcDirtyRef.current = false;
      }
    } else if (srcDirtyRef.current && (srcEl as HTMLImageElement).complete) {
      gl.bindTexture(gl.TEXTURE_2D, texSrc);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, srcEl);
      srcDirtyRef.current = false;
    }

    const bgImg = bgImgRef.current;
    if (p.bgMode === "image" && bgDirtyRef.current && bgImg && bgImg.complete && bgImg.naturalWidth > 0) {
      gl.bindTexture(gl.TEXTURE_2D, texBg);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bgImg);
      bgDirtyRef.current = false;
    }

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(st.prog);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texSrc);
    gl.uniform1i(loc.uSrc, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, texBg);
    gl.uniform1i(loc.uBg, 1);

    gl.uniform1i(loc.uBgMode, p.bgMode === "transparent" ? 0 : p.bgMode === "color" ? 1 : 2);
    gl.uniform3f(loc.uKey, p.keyRgb[0] / 255, p.keyRgb[1] / 255, p.keyRgb[2] / 255);
    gl.uniform1f(loc.uSim, p.sim);
    gl.uniform1f(loc.uSmooth, p.smooth);
    gl.uniform1f(loc.uSpill, p.spill);
    gl.uniform3f(loc.uBgColor, p.bgRgb[0] / 255, p.bgRgb[1] / 255, p.bgRgb[2] / 255);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }, []);

  useEffect(() => {
    if (!src || webglOk !== true) return;
    let raf = 0;
    const tick = () => {
      drawFrame();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [src, webglOk, drawFrame]);

  /* ------------------------------ sizing ------------------------------- */

  const applySize = (w: number, h: number) => {
    const canvas = canvasRef.current;
    if (!canvas || !w || !h) return;
    const scale = Math.min(1, MAX_DIM / Math.max(w, h));
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    setDims({ w: canvas.width, h: canvas.height });
    srcDirtyRef.current = true;
  };

  /* ---------------------------- interactions ---------------------------- */

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (playing) {
      v.pause();
      setPlaying(false);
    } else {
      void v
        .play()
        .then(() => setPlaying(true))
        .catch(() => setError("The browser blocked video playback — tap Play again."));
    }
  };

  const restart = () => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = 0;
    srcDirtyRef.current = true;
    void v.play().then(() => setPlaying(true)).catch(() => undefined);
  };

  const pickAt = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!picking || !src) return;
    const canvas = canvasRef.current;
    const el: HTMLImageElement | HTMLVideoElement | null =
      src.kind === "video" ? videoRef.current : imgRef.current;
    if (!canvas || !el) return;
    const rect = canvas.getBoundingClientRect();
    const x = Math.max(
      0,
      Math.min(canvas.width - 1, Math.floor(((e.clientX - rect.left) / rect.width) * canvas.width)),
    );
    const y = Math.max(
      0,
      Math.min(canvas.height - 1, Math.floor(((e.clientY - rect.top) / rect.height) * canvas.height)),
    );
    const off = document.createElement("canvas");
    off.width = canvas.width;
    off.height = canvas.height;
    const c2 = off.getContext("2d", { willReadFrequently: true });
    if (!c2) {
      setError("2D canvas unavailable — click-to-pick is not supported in this browser.");
      return;
    }
    try {
      c2.drawImage(el, 0, 0, off.width, off.height);
      const d = c2.getImageData(x, y, 1, 1).data;
      setKeyColor(rgbToHex(d[0], d[1], d[2]));
      setPicking(false);
      setError(null);
    } catch {
      setError("Could not sample that pixel — the frame may not be decoded yet.");
    }
  };

  const baseName = (src?.name ?? "frame").replace(/\.[^.]+$/, "");

  const saveFrame = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setError("PNG encoding failed in this browser.");
          return;
        }
        triggerDownload(URL.createObjectURL(blob), `${baseName}_chroma.png`);
      },
      "image/png",
    );
  };

  const startRecording = async () => {
    const canvas = canvasRef.current;
    const v = videoRef.current;
    if (!canvas || !src || src.kind !== "video") return;
    const mime = probeChromaExportMime();
    if (!mime) {
      setError("This browser cannot record video (MediaRecorder unsupported) — use “Save frame” for PNGs.");
      return;
    }
    setError(null);
    let stream: MediaStream;
    try {
      stream = canvas.captureStream(30);
    } catch {
      setError("Canvas recording is unavailable in this browser.");
      return;
    }
    let audioNote = "video only — source audio is not recorded";
    try {
      const anyV = v as HTMLVideoElement & { captureStream?: () => MediaStream };
      if (v && typeof anyV.captureStream === "function") {
        const tracks = anyV.captureStream().getAudioTracks();
        if (tracks.length > 0) {
          stream.addTrack(tracks[0]);
          audioNote = "with source audio";
        }
      }
    } catch {
      /* keep video-only */
    }

    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8_000_000 });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    rec.onstop = () => {
      const blob = new Blob(chunks, { type: mime });
      triggerDownload(URL.createObjectURL(blob), `${baseName}_chroma.${mimeToExt(mime)}`);
      recRef.current = null;
      setRecording(false);
      setRecNote(null);
      setPlaying(false);
      if (v) v.loop = true;
    };
    recRef.current = rec;
    setRecording(true);
    setRecNote(`Recording in real time (${audioNote}) — keep this tab visible until it finishes.`);
    try {
      rec.start(250);
    } catch {
      recRef.current = null;
      setRecording(false);
      setRecNote(null);
      setError("Recording could not start in this browser.");
      return;
    }
    if (v) {
      v.loop = false;
      v.currentTime = 0;
      v.onended = () => {
        if (recRef.current === rec && rec.state !== "inactive") rec.stop();
      };
      try {
        await v.play();
        setPlaying(true);
      } catch {
        setError("Playback was blocked — press Play, then stop the recording manually.");
      }
    }
  };

  const stopRecording = () => {
    const rec = recRef.current;
    if (rec && rec.state !== "inactive") rec.stop();
  };

  // Revoke URLs on unmount / replacement.
  useEffect(() => {
    return () => {
      if (src) URL.revokeObjectURL?.(src.url);
    };
  }, [src]);
  useEffect(() => {
    return () => {
      if (bgUrl) URL.revokeObjectURL?.(bgUrl);
    };
  }, [bgUrl]);

  /* -------------------------------- UI --------------------------------- */

  return (
    <div>
      {!src ? (
        <Dropzone
          accept="video/*,image/*"
          title="Drop a green-screen video or image"
          hint="Files stay on this device — keying runs on your GPU. MP4/WebM/MOV videos and PNG/JPG/WebP images."
          onFiles={acceptSource}
        />
      ) : (
        <div className="chroma-layout">
          <div>
            <div className={`chroma-stage${picking ? " picking" : ""}`}>
              <canvas
                ref={canvasRef}
                data-testid="chroma-canvas"
                onClick={pickAt}
                style={{ display: webglOk === false ? "none" : undefined }}
              />
              {webglOk === false && (
                <p className="muted small" style={{ margin: 0 }}>
                  Preview unavailable — see the note below.
                </p>
              )}
            </div>

            {/* Hidden render sources */}
            {src.kind === "video" ? (
              <video
                ref={videoRef}
                src={src.url}
                playsInline
                preload="auto"
                onLoadedMetadata={(e) => applySize(e.currentTarget.videoWidth, e.currentTarget.videoHeight)}
                onLoadedData={() => {
                  srcDirtyRef.current = true;
                }}
                style={{ display: "none" }}
              />
            ) : (
              <img
                ref={imgRef}
                src={src.url}
                alt=""
                onLoad={(e) => applySize(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight)}
                style={{ display: "none" }}
              />
            )}
            {bgUrl && (
              <img
                ref={bgImgRef}
                src={bgUrl}
                alt=""
                onLoad={() => {
                  bgDirtyRef.current = true;
                }}
                style={{ display: "none" }}
              />
            )}

            <div className="row wrap" style={{ gap: 8, marginTop: 10 }}>
              <button type="button" className="btn btn-sm" onClick={clearSource}>
                <RotateCcw size={14} /> Replace source
              </button>
              {src.kind === "video" && (
                <>
                  <button type="button" className="btn btn-sm" onClick={togglePlay} disabled={webglOk === false}>
                    {playing ? <Pause size={14} /> : <Play size={14} />} {playing ? "Pause" : "Play"}
                  </button>
                  <button type="button" className="btn btn-sm" onClick={restart} disabled={webglOk === false}>
                    <RotateCcw size={14} /> Restart
                  </button>
                </>
              )}
              <button
                type="button"
                className={`btn btn-sm ${picking ? "btn-primary" : ""}`}
                aria-pressed={picking}
                onClick={() => setPicking((p) => !p)}
                disabled={webglOk === false}
                title="Sample the key colour from the frame"
              >
                <Pipette size={14} /> {picking ? "Click the preview…" : "Pick from frame"}
              </button>
              <span className="spacer" />
              <button
                type="button"
                className="btn btn-sm"
                onClick={saveFrame}
                disabled={webglOk === false}
                title="Download the current keyed frame as PNG (keeps transparency)"
              >
                <Download size={14} /> Save frame PNG
              </button>
              {src.kind === "video" &&
                (recording ? (
                  <button type="button" className="btn btn-sm btn-danger" onClick={stopRecording}>
                    <Square size={14} /> Stop &amp; download
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => void startRecording()}
                    disabled={webglOk === false}
                    title="Record the composited preview in real time"
                  >
                    <Video size={14} /> Record video
                  </button>
                ))}
            </div>

            {recNote && (
              <div className="notice notice-info" style={{ marginTop: 10 }}>
                {recNote}
              </div>
            )}
            {dims && (
              <div className="row wrap" style={{ gap: 8, marginTop: 10 }}>
                <Stat k="Source" v={`${src.name.length > 22 ? src.name.slice(0, 21) + "…" : src.name}`} />
                <Stat k="Keyed size" v={`${dims.w}×${dims.h}`} />
                <Stat k="Mode" v={bgMode === "transparent" ? "Transparent" : bgMode === "color" ? "Solid bg" : "Image bg"} />
              </div>
            )}
          </div>

          <div className="chroma-controls">
            <Field label="Key colour" hint="The green (or blue) to remove — or sample it from the frame.">
              <div className="row" style={{ gap: 8 }}>
                <input
                  type="color"
                  value={keyColor}
                  onChange={(e) => setKeyColor(e.target.value)}
                  aria-label="Key colour"
                  style={{ width: 46, height: 34, padding: 2, border: "1px solid var(--glass-border)", background: "var(--bg-sunken)", borderRadius: 8 }}
                />
                <span className="mono">{keyColor}</span>
              </div>
            </Field>

            <Field label={`Similarity — ${Math.round(similarity * 100)}%`} hint="How close a colour must be to the key to be removed.">
              <input
                type="range"
                min={0}
                max={0.6}
                step={0.01}
                value={similarity}
                onChange={(e) => setSimilarity(Number(e.target.value))}
                aria-label="Similarity"
              />
            </Field>

            <Field label={`Edge softness — ${Math.round(smoothness * 100)}%`} hint="Feathering of the cut-out edge.">
              <input
                type="range"
                min={0.005}
                max={0.4}
                step={0.005}
                value={smoothness}
                onChange={(e) => setSmoothness(Number(e.target.value))}
                aria-label="Edge softness"
              />
            </Field>

            <Field label={`Spill suppression — ${Math.round(spill * 100)}%`} hint="Removes green colour bleeding onto the subject.">
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={spill}
                onChange={(e) => setSpill(Number(e.target.value))}
                aria-label="Spill suppression"
              />
            </Field>

            <Field label="Background" hint="What shows through where the key was removed.">
              <div className="row wrap" style={{ gap: 6 }}>
                {(
                  [
                    ["transparent", "Transparent"],
                    ["color", "Solid"],
                    ["image", "Image"],
                  ] as [BgMode, string][]
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    className={`btn btn-sm ${bgMode === mode ? "btn-primary" : ""}`}
                    aria-pressed={bgMode === mode}
                    onClick={() => setBgMode(mode)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </Field>

            {bgMode === "color" && (
              <Field label="Background colour">
                <div className="row" style={{ gap: 8 }}>
                  <input
                    type="color"
                    value={bgColor}
                    onChange={(e) => setBgColor(e.target.value)}
                    aria-label="Background colour"
                    style={{ width: 46, height: 34, padding: 2, border: "1px solid var(--glass-border)", background: "var(--bg-sunken)", borderRadius: 8 }}
                  />
                  <span className="mono">{bgColor}</span>
                </div>
              </Field>
            )}

            {bgMode === "image" && (
              <Field label="Background image" hint={bgName ?? "Pick any image to composite behind the subject."}>
                <label className="btn btn-sm" style={{ cursor: "pointer" }}>
                  Choose image
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) pickBackground([f]);
                      e.target.value = "";
                    }}
                  />
                </label>
              </Field>
            )}
          </div>
        </div>
      )}

      {error && <ErrorNote>{error}</ErrorNote>}

      {bgMode === "transparent" && src?.kind === "video" && (
        <Limitation>
          Transparent <strong>video</strong> recording: browsers usually flatten alpha to black when
          recording — pick a solid or image background for video export. “Save frame PNG” keeps real
          transparency.
        </Limitation>
      )}
      <Limitation>
        This is a classical chroma-key shader (YUV colour distance + spill suppression) running
        locally at up to {MAX_DIM} px — not an AI matting model. Subject segmentation without a green
        screen (SAM 2, RVM, BiRefNet) requires the optional backend.
      </Limitation>
    </div>
  );
}

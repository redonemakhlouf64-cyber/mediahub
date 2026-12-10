/**
 * GIF decoding wrapper around the third-party `omggif` reader.
 *
 * Encoding is ours (see gif-encoder.ts); decoding is delegated to a
 * battle-tested library so round-trip tests and the GIF⇄video tool share
 * one well-defined reader.
 */
import { GifReader } from "omggif";

export interface DecodedGifFrame {
  /** Full logical-screen-sized RGBA buffer; untouched pixels have alpha 0. */
  rgba: Uint8ClampedArray;
  /** Frame rect inside the logical screen. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Frame delay in milliseconds. */
  delayMs: number;
}

export interface DecodedGif {
  width: number;
  height: number;
  /** Netscape loop count: 0 = forever, null = no loop extension (play once). */
  loopCount: number | null;
  frames: DecodedGifFrame[];
}

/** Decode a GIF into raw RGBA frames. Throws on non-GIF/corrupt input. */
export function decodeGif(bytes: Uint8Array): DecodedGif {
  if (bytes.length < 13 || String.fromCharCode(...bytes.subarray(0, 3)) !== "GIF") {
    throw new Error("Not a GIF file (missing GIF87a/GIF89a header).");
  }
  const reader = new GifReader(bytes);
  const frames: DecodedGifFrame[] = [];
  for (let i = 0; i < reader.numFrames(); i++) {
    const info = reader.frameInfo(i);
    const rgba = new Uint8ClampedArray(reader.width * reader.height * 4);
    reader.decodeAndBlitFrameRGBA(i, rgba);
    frames.push({
      rgba,
      x: info.x,
      y: info.y,
      width: info.width,
      height: info.height,
      delayMs: info.delay * 10,
    });
  }
  return {
    width: reader.width,
    height: reader.height,
    loopCount: reader.loopCount(),
    frames,
  };
}

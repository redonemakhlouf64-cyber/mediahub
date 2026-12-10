/**
 * Minimal RIFF/WAVE encoder + header parser written from scratch.
 *
 * Supports uncompressed linear PCM at 16 and 24 bits per sample with
 * interleaved channels. No dependencies — byte layout is asserted in tests.
 */

export type BitDepth = 16 | 24;

export interface WavMeta {
  sampleRate: number;
  channels: number;
  bitDepth: BitDepth;
  frames: number;
  bytes: number;
}

function bytesPerSample(depth: BitDepth): number {
  return depth === 16 ? 2 : 3;
}

/** Encode float channels (−1..1) into an interleaved PCM WAV file. */
export function encodeWav(channels: Float32Array[], sampleRate: number, bitDepth: BitDepth): Uint8Array {
  if (channels.length === 0) throw new Error("encodeWav: at least one channel is required.");
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) throw new Error("encodeWav: invalid sample rate.");
  const frames = channels[0].length;
  for (const ch of channels) {
    if (ch.length !== frames) throw new Error("encodeWav: channels must all have the same length.");
  }

  const bps = bytesPerSample(bitDepth);
  const blockAlign = channels.length * bps;
  const dataSize = frames * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  const writeAscii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) bytes[offset + i] = text.charCodeAt(i) & 0xff;
  };

  writeAscii(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true); // chunk size = 36 + data
  writeAscii(8, "WAVE");
  writeAscii(12, "fmt ");
  view.setUint32(16, 16, true); // PCM fmt chunk size
  view.setUint16(20, 1, true); // format = PCM
  view.setUint16(22, channels.length, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true); // byte rate
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitDepth, true);
  writeAscii(36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < channels.length; c++) {
      const raw = channels[c][i];
      const v = Number.isFinite(raw) ? Math.max(-1, Math.min(1, raw)) : 0;
      if (bitDepth === 16) {
        const s = v < 0 ? Math.round(v * 32768) : Math.round(v * 32767);
        view.setInt16(offset, Math.max(-32768, Math.min(32767, s)), true);
        offset += 2;
      } else {
        const s = v < 0 ? Math.round(v * 8388608) : Math.round(v * 8388607);
        const i24 = Math.max(-8388608, Math.min(8388607, s));
        bytes[offset] = i24 & 0xff;
        bytes[offset + 1] = (i24 >> 8) & 0xff;
        bytes[offset + 2] = (i24 >> 16) & 0xff;
        offset += 3;
      }
    }
  }
  return bytes;
}

export interface WavHeader {
  sampleRate: number;
  channels: number;
  bitDepth: number;
  audioFormat: number;
  frames: number;
  dataBytes: number;
}

/** Parse the canonical 44-byte WAV header produced by `encodeWav`. */
export function parseWavHeader(bytes: Uint8Array): WavHeader {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ascii = (start: number, end: number) =>
    String.fromCharCode(...bytes.subarray(start, end));
  if (ascii(0, 4) !== "RIFF" || ascii(8, 12) !== "WAVE") {
    throw new Error("parseWavHeader: not a RIFF/WAVE file.");
  }
  if (ascii(12, 16) !== "fmt " || ascii(36, 40) !== "data") {
    throw new Error("parseWavHeader: unexpected chunk layout.");
  }
  const audioFormat = view.getUint16(20, true);
  const channels = view.getUint16(22, true);
  const sampleRate = view.getUint32(24, true);
  const bitDepth = view.getUint16(34, true);
  const dataBytes = view.getUint32(40, true);
  const frameBytes = channels * (bitDepth / 8);
  return {
    audioFormat,
    channels,
    sampleRate,
    bitDepth,
    dataBytes,
    frames: frameBytes > 0 ? Math.floor(dataBytes / frameBytes) : 0,
  };
}

/** Measured output description shown after a conversion. */
export function describeWav(bytes: Uint8Array): WavMeta {
  const h = parseWavHeader(bytes);
  if (h.audioFormat !== 1) throw new Error("describeWav: only uncompressed PCM is supported.");
  return {
    sampleRate: h.sampleRate,
    channels: h.channels,
    bitDepth: h.bitDepth === 24 ? 24 : 16,
    frames: h.frames,
    bytes: bytes.byteLength,
  };
}

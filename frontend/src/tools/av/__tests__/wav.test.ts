import { describe, it, expect } from "vitest";
import { encodeWav, parseWavHeader, describeWav } from "../wav";

const ascii = (bytes: Uint8Array, start: number, end: number) =>
  String.fromCharCode(...bytes.subarray(start, end));

describe("WAV encoder", () => {
  it("writes a canonical 44-byte RIFF/WAVE header", () => {
    const ch = new Float32Array(10).fill(0);
    const bytes = encodeWav([ch], 44100, 16);
    expect(ascii(bytes, 0, 4)).toBe("RIFF");
    expect(ascii(bytes, 8, 12)).toBe("WAVE");
    expect(ascii(bytes, 12, 16)).toBe("fmt ");
    expect(ascii(bytes, 36, 40)).toBe("data");
    const view = new DataView(bytes.buffer);
    // chunk size = 36 + data
    expect(view.getUint32(4, true)).toBe(36 + 10 * 2);
    expect(view.getUint32(40, true)).toBe(20); // 10 frames × 1ch × 2 bytes
    expect(view.getUint16(20, true)).toBe(1); // PCM
    expect(view.getUint16(22, true)).toBe(1); // channels
    expect(view.getUint32(24, true)).toBe(44100);
    expect(view.getUint32(28, true)).toBe(44100 * 2); // byte rate
    expect(view.getUint16(32, true)).toBe(2); // block align
    expect(view.getUint16(34, true)).toBe(16);
    expect(bytes.byteLength).toBe(44 + 20);
  });

  it("encodes 16-bit samples with correct scaling and clamping", () => {
    const ch = new Float32Array([0, 1, -1, 0.5, -0.5, 2, -2]);
    const bytes = encodeWav([ch], 8000, 16);
    const view = new DataView(bytes.buffer);
    const at = (i: number) => view.getInt16(44 + i * 2, true);
    expect(at(0)).toBe(0);
    expect(at(1)).toBe(32767);
    expect(at(2)).toBe(-32768);
    expect(at(3)).toBe(Math.round(0.5 * 32767));
    expect(at(4)).toBe(Math.round(-0.5 * 32768));
    expect(at(5)).toBe(32767); // clamped, not wrapped
    expect(at(6)).toBe(-32768);
  });

  it("interleaves stereo channels", () => {
    const left = new Float32Array([1, -1]);
    const right = new Float32Array([0.5, -0.5]);
    const bytes = encodeWav([left, right], 48000, 16);
    const view = new DataView(bytes.buffer);
    expect(view.getUint16(22, true)).toBe(2);
    expect(view.getUint16(32, true)).toBe(4); // 2ch × 2 bytes
    expect(view.getInt16(44, true)).toBe(32767); // L0
    expect(view.getInt16(46, true)).toBe(Math.round(0.5 * 32767)); // R0
    expect(view.getInt16(48, true)).toBe(-32768); // L1
    expect(view.getInt16(50, true)).toBe(Math.round(-0.5 * 32768)); // R1
    expect(view.getUint32(40, true)).toBe(2 * 2 * 2); // frames × ch × bytes
  });

  it("encodes 24-bit samples little-endian with sign extension", () => {
    const ch = new Float32Array([0, 1, -1, -1 / 8388608]);
    const bytes = encodeWav([ch], 48000, 24);
    expect(bytes.byteLength).toBe(44 + 4 * 3);
    const b = (i: number) => bytes[44 + i];
    const sample = (i: number) => {
      const lo = b(i * 3);
      const mid = b(i * 3 + 1);
      const hi = b(i * 3 + 2);
      let v = lo | (mid << 8) | (hi << 16);
      if (v & 0x800000) v |= ~0xffffff; // sign-extend 24 → 32 bit
      return v;
    };
    expect(sample(0)).toBe(0);
    expect(sample(1)).toBe(8388607);
    expect(sample(2)).toBe(-8388608);
    expect(sample(3)).toBe(-1);
    expect(new DataView(bytes.buffer).getUint16(34, true)).toBe(24);
  });

  it("round-trips through the header parser", () => {
    const left = new Float32Array(100).fill(0.25);
    const right = new Float32Array(100).fill(-0.25);
    const bytes = encodeWav([left, right], 44100, 16);
    const header = parseWavHeader(bytes);
    expect(header.audioFormat).toBe(1);
    expect(header.channels).toBe(2);
    expect(header.sampleRate).toBe(44100);
    expect(header.bitDepth).toBe(16);
    expect(header.frames).toBe(100);
    const meta = describeWav(bytes);
    expect(meta).toEqual({ sampleRate: 44100, channels: 2, bitDepth: 16, frames: 100, bytes: 44 + 400 });
  });

  it("rejects invalid input", () => {
    expect(() => encodeWav([], 44100, 16)).toThrow();
    expect(() => encodeWav([new Float32Array(4)], 0, 16)).toThrow();
    expect(() => encodeWav([new Float32Array(4), new Float32Array(5)], 44100, 16)).toThrow();
    expect(() => parseWavHeader(new Uint8Array(44))).toThrow();
  });

  it("replaces non-finite samples with silence", () => {
    const ch = new Float32Array([Number.NaN, Number.POSITIVE_INFINITY]);
    const bytes = encodeWav([ch], 8000, 16);
    const view = new DataView(bytes.buffer);
    expect(view.getInt16(44, true)).toBe(0);
    expect(view.getInt16(46, true)).toBe(0);
  });
});

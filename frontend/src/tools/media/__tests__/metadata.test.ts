/**
 * Metadata parser tests with hand-built byte fixtures: every container is
 * constructed in the test file, parsed, and asserted field by field.
 * Garbage and truncated inputs must fail gracefully (clear errors or
 * partial results with notes — never RangeErrors).
 */
import { describe, it, expect } from "vitest";
import {
  detectFormat,
  inspectMedia,
  parseMp4,
  parsePng,
  parseJpeg,
  parseWav,
  parseWebm,
} from "../metadata";

// ---------------------------------------------------------------------------
// Fixture builders
// ---------------------------------------------------------------------------

type Bytes = Uint8Array;

function concat(...parts: Bytes[]): Bytes {
  let len = 0;
  for (const p of parts) len += p.length;
  const out = new Uint8Array(len);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

function ascii(s: string): Bytes {
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

function u8(...v: number[]): Bytes {
  return new Uint8Array(v);
}

function u16be(v: number): Bytes {
  return new Uint8Array([(v >> 8) & 0xff, v & 0xff]);
}

function u32be(v: number): Bytes {
  return new Uint8Array([
    (v >>> 24) & 0xff,
    (v >>> 16) & 0xff,
    (v >>> 8) & 0xff,
    v & 0xff,
  ]);
}

function u16le(v: number): Bytes {
  return new Uint8Array([v & 0xff, (v >> 8) & 0xff]);
}

function u32le(v: number): Bytes {
  return new Uint8Array([
    v & 0xff,
    (v >>> 8) & 0xff,
    (v >>> 16) & 0xff,
    (v >>> 24) & 0xff,
  ]);
}

// --- MP4 ------------------------------------------------------------------

function box(type: string, ...payloads: Bytes[]): Bytes {
  const body = concat(...payloads);
  return concat(u32be(body.length + 8), ascii(type), body);
}

const IDENTITY_MATRIX = concat(
  u32be(0x00010000), u32be(0), u32be(0),
  u32be(0), u32be(0x00010000), u32be(0),
  u32be(0), u32be(0), u32be(0x40000000),
);

function tkhd(trackId: number, width: number, height: number, duration: number): Bytes {
  return box(
    "tkhd",
    u8(0, 0, 0, 7), // version 0 + flags (enabled|in movie|in preview)
    u32be(0), // creation
    u32be(0), // modification
    u32be(trackId),
    u32be(0), // reserved
    u32be(duration),
    u32be(0), u32be(0), // reserved
    u16be(0), // layer
    u16be(0), // alternate group
    u16be(0x0100), // volume
    u16be(0), // reserved
    IDENTITY_MATRIX,
    u32be(width * 65536),
    u32be(height * 65536),
  );
}

function mdhd(timescale: number, duration: number): Bytes {
  return box(
    "mdhd",
    u8(0, 0, 0, 0),
    u32be(0),
    u32be(0),
    u32be(timescale),
    u32be(duration),
    u16be(0x55c4), // language "und"
    u16be(0),
  );
}

function hdlr(handler: string, name: string): Bytes {
  return box(
    "hdlr",
    u8(0, 0, 0, 0),
    u32be(0),
    ascii(handler),
    u32be(0), u32be(0), u32be(0),
    ascii(`${name}\0`),
  );
}

function videoSampleEntry(fourcc: string, w: number, h: number): Bytes {
  return box(
    fourcc,
    new Uint8Array(6), // reserved
    u16be(1), // data reference index
    u16be(0), // pre_defined
    u16be(0), // reserved
    new Uint8Array(12), // pre_defined
    u16be(w),
    u16be(h),
    u32be(0x00480000), // 72 dpi horizontal
    u32be(0x00480000),
    u32be(0), // reserved
    u16be(1), // frame count
    new Uint8Array(32), // compressor name
    u16be(0x0018), // depth 24
    u16be(0xffff), // pre_defined (-1)
  );
}

function audioSampleEntry(fourcc: string, channels: number, rate: number): Bytes {
  return box(
    fourcc,
    new Uint8Array(6),
    u16be(1),
    u16be(0), // version
    u16be(0), // revision
    u32be(0), // vendor
    u16be(channels),
    u16be(16), // sample size
    u16be(0), // compression id
    u16be(0), // packet size
    u32be(rate * 65536), // 16.16 fixed sample rate
  );
}

function stsd(...entries: Bytes[]): Bytes {
  return box("stsd", u8(0, 0, 0, 1), u32be(entries.length), ...entries);
}

function trak(handler: string, mdhdPayload: Bytes, tkhdPayload: Bytes, stsdPayload: Bytes): Bytes {
  return box(
    "trak",
    tkhdPayload,
    box("mdia", mdhdPayload, hdlr(handler, handler === "vide" ? "VideoHandler" : "SoundHandler"), box("minf", box("stbl", stsdPayload))),
  );
}

/** Complete MP4: ftyp + moov(mvhd + video trak + audio trak). */
function buildMp4(): Bytes {
  const ftyp = box(
    "ftyp",
    ascii("isom"),
    u32be(512),
    ascii("isom"),
    ascii("iso2"),
    ascii("avc1"),
    ascii("mp41"),
  );
  const mvhd = box(
    "mvhd",
    u8(0, 0, 0, 0),
    u32be(2082844800 + 1500000000), // 2017-07-14T02:40:00Z (1904 epoch)
    u32be(0), // modification
    u32be(1000), // timescale
    u32be(5000), // duration → 5 s
    u32be(0x00010000), // rate 1.0
    u16be(0x0100), // volume 1.0
    new Uint8Array(10), // reserved
    IDENTITY_MATRIX,
    new Uint8Array(24), // pre_defined
    u32be(3), // next track id
  );
  const video = trak(
    "vide",
    mdhd(1000, 5000),
    tkhd(1, 1920, 1080, 5000),
    stsd(videoSampleEntry("avc1", 1920, 1080)),
  );
  const audio = trak(
    "soun",
    mdhd(44100, 220500),
    tkhd(2, 0, 0, 5000),
    stsd(audioSampleEntry("mp4a", 2, 44100)),
  );
  return concat(ftyp, box("moov", mvhd, video, audio), box("mdat", new Uint8Array(16)));
}

// --- PNG ------------------------------------------------------------------

function pngChunk(type: string, data: Bytes): Bytes {
  // CRCs are zeros: the inspector does not validate them.
  return concat(u32be(data.length), ascii(type), data, u32be(0));
}

function buildPng(): Bytes {
  const ihdr = concat(
    u32be(320),
    u32be(240),
    u8(8), // bit depth
    u8(6), // colour type: truecolour + alpha
    u8(0), // compression
    u8(0), // filter
    u8(0), // interlace: none
  );
  const text = concat(ascii("Comment\0"), ascii("Hand-built PNG fixture"));
  const itxt = concat(
    ascii("Author\0"),
    u8(0), // not compressed
    u8(0), // compression method
    ascii("en\0"),
    ascii("\0"),
    ascii("Kaleido Tester"),
  );
  const phys = concat(u32be(11811), u32be(11811), u8(1)); // metres
  return concat(
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("tEXt", text),
    pngChunk("iTXt", itxt),
    pngChunk("pHYs", phys),
    pngChunk("IEND", new Uint8Array(0)),
  );
}

// --- JPEG -----------------------------------------------------------------

function jpegSeg(marker: number, payload: Bytes): Bytes {
  return concat(u8(0xff, marker), u16be(payload.length + 2), payload);
}

function buildJpeg(): Bytes {
  const app0 = jpegSeg(
    0xe0,
    concat(ascii("JFIF\0"), u8(1, 2), u8(1), u16be(96), u16be(96), u8(0, 0)),
  );
  const app1 = jpegSeg(0xe1, concat(ascii("Exif\0\0"), new Uint8Array([0x49, 0x49, 0x2a, 0x00, 8, 0, 0, 0, 0, 0])));
  const com = jpegSeg(0xfe, ascii("Hand-built JPEG"));
  const dqt = jpegSeg(0xdb, concat(u8(0), new Uint8Array(64)));
  const sof0 = jpegSeg(0xc0, concat(u8(8), u16be(480), u16be(640), u8(3), u8(1, 0x11, 2, 0x11, 3, 0x11)));
  const dht = jpegSeg(0xc4, concat(u8(0), new Uint8Array(16)));
  const sos = jpegSeg(0xda, concat(u8(3), u8(1, 0), u8(2, 0x11), u8(3, 0x11), u8(0, 63, 0)));
  const entropy = new Uint8Array([0x12, 0x34, 0xff, 0x00, 0x56]);
  return concat(u8(0xff, 0xd8), app0, app1, com, dqt, sof0, dht, sos, entropy, u8(0xff, 0xd9));
}

// --- WAV ------------------------------------------------------------------

function riffChunk(id: string, payload: Bytes): Bytes {
  const pad = payload.length % 2 === 1 ? u8(0) : new Uint8Array(0);
  return concat(ascii(id), u32le(payload.length), payload, pad);
}

function buildWav(): Bytes {
  const fmt = riffChunk(
    "fmt ",
    concat(u16le(1), u16le(2), u32le(44100), u32le(176400), u16le(4), u16le(16)),
  );
  const info = riffChunk(
    "LIST",
    concat(
      ascii("INFO"),
      riffChunk("INAM", ascii("Test Song\0")),
      riffChunk("IART", ascii("Kaleido\0")),
    ),
  );
  const data = riffChunk("data", new Uint8Array(4096));
  const body = concat(ascii("WAVE"), fmt, info, data);
  return concat(ascii("RIFF"), u32le(body.length), body);
}

// --- WebM -----------------------------------------------------------------

function ebmlId(id: number): Bytes {
  // EBML IDs carry their length marker: 1 byte < 0x100, 2 < 0x8000,
  // 3 < 0x400000, 4 < 0x20000000.
  const upper = [0x100, 0x8000, 0x400000, 0x20000000];
  const len = upper.findIndex((u) => id < u) + 1;
  if (len < 1 || len > 4) throw new Error("id too large");
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) out[i] = (id >>> (8 * (len - 1 - i))) & 0xff;
  return out;
}

function ebmlSize(size: number): Bytes {
  if (size < 0x7f) return u8(0x80 | size);
  if (size < 0x3fff) return u8(0x40 | (size >> 8), size & 0xff);
  if (size < 0x1fffff) return u8(0x20 | (size >> 16), (size >> 8) & 0xff, size & 0xff);
  throw new Error("fixture too large");
}

function el(id: number, ...payloads: Bytes[]): Bytes {
  const body = concat(...payloads);
  return concat(ebmlId(id), ebmlSize(body.length), body);
}

function uintEl(id: number, value: number): Bytes {
  const bytes: number[] = [];
  let v = value;
  do {
    bytes.unshift(v & 0xff);
    v = Math.floor(v / 256);
  } while (v > 0);
  return el(id, new Uint8Array(bytes));
}

function stringEl(id: number, s: string): Bytes {
  return el(id, ascii(s));
}

function float64El(id: number, value: number): Bytes {
  const buf = new Uint8Array(8);
  new DataView(buf.buffer).setFloat64(0, value, false);
  return el(id, buf);
}

function float32El(id: number, value: number): Bytes {
  const buf = new Uint8Array(4);
  new DataView(buf.buffer).setFloat32(0, value, false);
  return el(id, buf);
}

function ebmlHeader(doctype: string, dtVersion: number): Bytes {
  return el(
    0x1a45dfa3,
    uintEl(0x4286, 1), // EBMLVersion
    uintEl(0x42f7, 1), // EBMLReadVersion
    stringEl(0x4282, doctype),
    uintEl(0x4287, dtVersion),
    uintEl(0x4285, 2), // DocTypeReadVersion
  );
}

function webmSegment(): Bytes {
  const info = el(
    0x1549a966,
    uintEl(0x2ad7b1, 1_000_000), // TimecodeScale: 1 ms
    float64El(0x4489, 12500), // Duration: 12500 ms
  );
  const videoTrack = el(
    0xae,
    uintEl(0x83, 1), // TrackType: video
    stringEl(0x86, "V_VP9"),
    el(0xe0, uintEl(0xb0, 1280), uintEl(0xba, 720)),
  );
  const audioTrack = el(
    0xae,
    uintEl(0x83, 2),
    stringEl(0x86, "A_OPUS"),
    el(0xe1, float32El(0xb5, 48000), uintEl(0x9f, 2)),
  );
  const tracks = el(0x1654ae6b, videoTrack, audioTrack);
  return concat(ebmlHeader("webm", 4), el(0x18538067, info, tracks));
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("format detection", () => {
  it("sniffs each supported container by magic bytes", () => {
    expect(detectFormat(buildMp4())).toBe("mp4");
    expect(detectFormat(buildPng())).toBe("png");
    expect(detectFormat(buildJpeg())).toBe("jpeg");
    expect(detectFormat(buildWav())).toBe("wav");
    expect(detectFormat(webmSegment())).toBe("webm");
    expect(detectFormat(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]))).toBeNull();
  });

  it("rejects unknown formats with a clear error", () => {
    const garbage = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(() => inspectMedia(garbage, "mystery.bin")).toThrow(
      /unrecognised or unsupported container/i,
    );
    expect(() => inspectMedia(garbage, "mystery.bin")).toThrow(/mystery\.bin/);
  });
});

describe("MP4 parser", () => {
  it("extracts brands, duration, creation date and track details", () => {
    const meta = parseMp4(buildMp4());
    expect(meta.format).toBe("MP4");
    expect(meta.majorBrand).toBe("isom");
    expect(meta.compatibleBrands).toContain("avc1");
    expect(meta.durationSec).toBe(5);
    expect(meta.timescale).toBe(1000);
    expect(meta.creationDate).toBe("2017-07-14T02:40:00.000Z");
    expect(meta.topLevel).toEqual(["ftyp", "moov", "mdat"]);
    expect(meta.notes).toEqual([]);

    expect(meta.tracks).toHaveLength(2);
    const [video, audio] = meta.tracks;
    expect(video.kind).toBe("video");
    expect(video.codec).toBe("avc1");
    expect(video.codecName).toBe("H.264 / AVC");
    expect(video.width).toBe(1920);
    expect(video.height).toBe(1080);
    expect(video.id).toBe(1);
    expect(video.durationSec).toBe(5);

    expect(audio.kind).toBe("audio");
    expect(audio.codecName).toBe("MPEG-4 audio (AAC/ALAC/…)");
    expect(audio.sampleRate).toBe(44100);
    expect(audio.channels).toBe(2);
    expect(audio.durationSec).toBe(5);
  });

  it("survives a truncated file with notes instead of throwing", () => {
    const full = buildMp4();
    const cut = full.slice(0, 60); // right after ftyp + part of moov
    const meta = parseMp4(cut);
    expect(meta.topLevel).toContain("ftyp");
    expect(meta.notes.length).toBeGreaterThan(0);
    expect(meta.tracks).toHaveLength(0);
  });

  it("throws a clear error on non-MP4 garbage", () => {
    expect(() => parseMp4(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]))).toThrow(
      /not an mp4/i,
    );
    expect(() => parseMp4(new Uint8Array(0))).toThrow(/not an mp4/i);
  });

  it("inspects an MP4 into display rows", () => {
    const inspection = inspectMedia(buildMp4(), "clip.mp4");
    expect(inspection.format).toBe("MP4 (ISO BMFF)");
    expect(inspection.kind).toBe("video");
    const labels = inspection.rows.map((r) => r.label);
    expect(labels).toContain("Duration");
    expect(labels).toContain("Video track 1");
    expect(labels).toContain("Audio track 2");
    const videoRow = inspection.rows.find((r) => r.label === "Video track 1");
    expect(videoRow?.value).toContain("H.264 / AVC");
    expect(videoRow?.value).toContain("1920×1080");
  });
});

describe("PNG parser", () => {
  it("reads IHDR, text chunks and pHYs", () => {
    const meta = parsePng(buildPng());
    expect(meta.width).toBe(320);
    expect(meta.height).toBe(240);
    expect(meta.bitDepth).toBe(8);
    expect(meta.colorType).toBe(6);
    expect(meta.colorTypeName).toBe("truecolour + alpha");
    expect(meta.interlaced).toBe(false);
    expect(meta.pixelsPerUnitX).toBe(11811);
    expect(meta.unit).toBe("m");
    expect(meta.chunks.map((c) => c.type)).toEqual(["IHDR", "tEXt", "iTXt", "pHYs", "IEND"]);
    expect(meta.text).toContainEqual({ keyword: "Comment", value: "Hand-built PNG fixture" });
    expect(meta.text).toContainEqual({
      keyword: "Author",
      language: "en",
      value: "Kaleido Tester",
    });
    expect(meta.notes).toEqual([]);
  });

  it("flags a truncated PNG (missing IEND) without throwing", () => {
    const full = buildPng();
    const cut = full.slice(0, full.length - 12); // drop IEND
    const meta = parsePng(cut);
    expect(meta.width).toBe(320);
    expect(meta.notes.join(" ")).toMatch(/IEND chunk missing/i);
  });

  it("throws on a non-PNG signature", () => {
    expect(() => parsePng(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]))).toThrow(/png signature/i);
  });

  it("survives a PNG cut inside IHDR", () => {
    const cut = buildPng().slice(0, 20); // signature + partial IHDR
    const meta = parsePng(cut);
    expect(meta.notes.length).toBeGreaterThan(0);
  });
});

describe("JPEG parser", () => {
  it("reads dimensions, JFIF, Exif presence, comment and segment list", () => {
    const meta = parseJpeg(buildJpeg());
    expect(meta.width).toBe(640);
    expect(meta.height).toBe(480);
    expect(meta.precision).toBe(8);
    expect(meta.components).toBe(3);
    expect(meta.progressive).toBe(false);
    expect(meta.jfif).toEqual({ version: "1.2", densityUnit: 1, xDensity: 96, yDensity: 96 });
    expect(meta.exifPresent).toBe(true);
    expect(meta.xmpPresent).toBe(false);
    expect(meta.comment).toBe("Hand-built JPEG");
    const markers = meta.segments.map((s) => s.marker);
    expect(markers).toContain("APP0");
    expect(markers).toContain("APP1");
    expect(markers).toContain("COM");
    expect(markers).toContain("SOF0");
    expect(markers).toContain("SOS");
    expect(markers).toContain("EOI");
    expect(meta.truncated).toBe(false);
    expect(meta.notes).toEqual([]);
  });

  it("marks a JPEG without EOI as truncated", () => {
    const full = buildJpeg();
    const meta = parseJpeg(full.slice(0, full.length - 2));
    expect(meta.width).toBe(640);
    expect(meta.truncated).toBe(true);
    expect(meta.notes.join(" ")).toMatch(/EOI/i);
  });

  it("handles a JPEG cut mid-segment", () => {
    const full = buildJpeg();
    const meta = parseJpeg(full.slice(0, 60)); // inside APP1/COM territory
    expect(meta.notes.length).toBeGreaterThan(0);
    expect(meta.truncated).toBe(true);
  });

  it("throws on garbage", () => {
    expect(() => parseJpeg(new Uint8Array([1, 2, 3, 4]))).toThrow(/SOI/i);
  });
});

describe("WAV parser", () => {
  it("reads fmt, data size, duration and LIST/INFO tags", () => {
    const meta = parseWav(buildWav());
    expect(meta.audioFormat).toBe(1);
    expect(meta.audioFormatName).toBe("PCM (uncompressed)");
    expect(meta.channels).toBe(2);
    expect(meta.sampleRate).toBe(44100);
    expect(meta.bitsPerSample).toBe(16);
    expect(meta.byteRate).toBe(176400);
    expect(meta.blockAlign).toBe(4);
    expect(meta.dataSize).toBe(4096);
    expect(meta.durationSec).toBeCloseTo(4096 / 176400, 6);
    expect(meta.info["Title"]).toBe("Test Song");
    expect(meta.info["Artist"]).toBe("Kaleido");
    expect(meta.chunks).toEqual(["fmt ", "LIST", "data"]);
    expect(meta.notes).toEqual([]);
  });

  it("throws on non-RIFF garbage", () => {
    expect(() => parseWav(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]))).toThrow(
      /riff/i,
    );
    // RIFF but not WAVE
    const avi = concat(ascii("RIFF"), u32le(100), ascii("AVI "), new Uint8Array(100));
    expect(() => parseWav(avi)).toThrow(/wav file/i);
  });

  it("clamps a truncated data chunk with a note", () => {
    const full = buildWav();
    const cut = full.slice(0, full.length - 3000); // data chunk cut short
    const meta = parseWav(cut);
    expect(meta.sampleRate).toBe(44100);
    expect(meta.notes.join(" ")).toMatch(/clamped/i);
    expect(meta.info["Title"]).toBe("Test Song");
  });
});

describe("WebM/Matroska parser", () => {
  it("reads doctype, versions, duration, timecode scale and tracks", () => {
    const meta = parseWebm(webmSegment());
    expect(meta.format).toBe("WebM");
    expect(meta.doctype).toBe("webm");
    expect(meta.ebmlVersion).toBe(1);
    expect(meta.docTypeVersion).toBe(4);
    expect(meta.docTypeReadVersion).toBe(2);
    expect(meta.timecodeScaleNs).toBe(1_000_000);
    expect(meta.durationSec).toBe(12.5);
    expect(meta.partial).toBe(false);

    expect(meta.tracks).toHaveLength(2);
    expect(meta.tracks[0]).toMatchObject({
      type: 1,
      typeName: "video",
      codecId: "V_VP9",
      width: 1280,
      height: 720,
    });
    expect(meta.tracks[1]).toMatchObject({
      type: 2,
      typeName: "audio",
      codecId: "A_OPUS",
      sampleRate: 48000,
      channels: 2,
    });
  });

  it("labels matroska doctype as Matroska and unknown-size segments as partial", () => {
    // Same content, matroska doctype.
    const matroska = concat(
      ebmlHeader("matroska", 4),
      el(0x18538067, el(0x1549a966, float64El(0x4489, 2000))),
    );
    const meta = parseWebm(matroska);
    expect(meta.format).toBe("Matroska");
    expect(meta.durationSec).toBe(2); // 2000 × 1 ms
    expect(meta.partial).toBe(false);

    // Segment with an unknown (all-ones) size → partial, walked to EOF.
    const info = el(0x1549a966, float64El(0x4489, 3000));
    const unknownSize = concat(
      ebmlHeader("webm", 4),
      ebmlId(0x18538067),
      new Uint8Array([0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff]),
      info,
    );
    const partial = parseWebm(unknownSize);
    expect(partial.partial).toBe(true);
    expect(partial.durationSec).toBe(3);
    expect(partial.notes.join(" ")).toMatch(/unknown size/i);
  });

  it("throws a clear error on garbage and truncated EBML", () => {
    expect(() => parseWebm(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]))).toThrow(/ebml header/i);
    const cut = webmSegment().slice(0, 6); // magic present, header cut off
    expect(() => parseWebm(cut)).toThrow(/ebml header/i);
  });
});

describe("inspectMedia end-to-end", () => {
  it("produces rows for every supported format", () => {
    const cases: Array<[Bytes, string]> = [
      [buildMp4(), "MP4"],
      [buildPng(), "PNG"],
      [buildJpeg(), "JPEG"],
      [buildWav(), "WAV"],
      [webmSegment(), "WebM"],
    ];
    for (const [bytes, label] of cases) {
      const result = inspectMedia(bytes, `${label}.bin`);
      expect(result.format, label).toContain(label);
      expect(result.rows.length, label).toBeGreaterThan(2);
      expect(result.notes, label).toBeDefined();
    }
  });

  it("inspects a truncated MP4 into partial rows without throwing", () => {
    const cut = buildMp4().slice(0, 60);
    const result = inspectMedia(cut, "cut.mp4");
    expect(result.format).toContain("MP4");
    expect(result.notes.length).toBeGreaterThan(0);
  });
});

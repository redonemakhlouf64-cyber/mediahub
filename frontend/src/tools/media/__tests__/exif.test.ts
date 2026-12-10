/**
 * EXIF parser tests: hand-built APP1/TIFF fixtures in both byte orders,
 * GPS coordinate math, malformed-offset safety (never read outside the
 * buffer) and graceful degradation on garbage/truncated input.
 */
import { describe, it, expect } from "vitest";
import { parseExif, parseExifTiff } from "../exif/exif";

// ---------------------------------------------------------------------------
// Fixture builders
// ---------------------------------------------------------------------------

interface ExifEntry {
  tag: number;
  type: 2 | 3 | 4 | 5 | 10;
  text?: string;
  values?: number[];
  rationals?: Array<[number, number]>;
  /** Explicit element count — used with `badOffset`. */
  count?: number;
  /** Write a corrupt out-of-range value pointer instead of real data. */
  badOffset?: number;
}

function entryValueBytes(e: ExifEntry, little: boolean): number[] {
  const out: number[] = [];
  const w16 = (v: number): void => {
    if (little) out.push(v & 0xff, (v >> 8) & 0xff);
    else out.push((v >> 8) & 0xff, v & 0xff);
  };
  const w32 = (v: number): void => {
    if (little) out.push(v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff);
    else out.push((v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff);
  };
  if (e.type === 2) {
    for (const ch of e.text ?? "") out.push(ch.charCodeAt(0));
    out.push(0); // NUL terminator counted in the element count
  } else if (e.type === 3) {
    for (const v of e.values ?? []) w16(v);
  } else if (e.type === 4) {
    for (const v of e.values ?? []) w32(v);
  } else {
    for (const [n, d] of e.rationals ?? []) {
      w32(n);
      w32(d);
    }
  }
  return out;
}

function entryCount(e: ExifEntry): number {
  if (e.count !== undefined) return e.count;
  if (e.type === 2) return (e.text ?? "").length + 1;
  if (e.type === 3 || e.type === 4) return (e.values ?? []).length;
  return (e.rationals ?? []).length;
}

function typeSize(type: ExifEntry["type"]): number {
  if (type === 3) return 2;
  if (type === 4) return 4;
  if (type === 5 || type === 10) return 8;
  return 1; // ASCII
}

interface TiffSpec {
  endian: "II" | "MM";
  ifd0: ExifEntry[];
  exif?: ExifEntry[];
  gps?: ExifEntry[];
  /** Override the IFD0 pointer in the header (corrupt-offset tests). */
  ifd0Offset?: number;
}

/** Build a TIFF blob with IFD0 (+ optional Exif/GPS IFDs). */
function buildTiff(spec: TiffSpec): Uint8Array {
  const little = spec.endian === "II";

  const ifd0 = [...spec.ifd0];
  if (spec.exif) ifd0.push({ tag: 0x8769, type: 4, values: [0] }); // patched later
  if (spec.gps) ifd0.push({ tag: 0x8825, type: 4, values: [0] });

  const sizeOf = (entries: ExifEntry[]): number =>
    entries.reduce(
      (sum, e) => sum + (typeSize(e.type) * entryCount(e) > 4 ? 0 : 0),
      2 + 12 * entries.length + 4,
    );
  const valuesSize = (entries: ExifEntry[]): number =>
    entries.reduce((sum, e) => {
      if (e.badOffset !== undefined) return sum;
      return sum + (typeSize(e.type) * entryCount(e) > 4 ? typeSize(e.type) * entryCount(e) : 0);
    }, 0);

  const ifd0Size = sizeOf(ifd0);
  const ifd0Values = valuesSize(ifd0);
  const exifOff = 8 + ifd0Size + ifd0Values;
  const exifSize = spec.exif ? sizeOf(spec.exif) : 0;
  const exifValues = spec.exif ? valuesSize(spec.exif) : 0;
  const gpsOff = exifOff + exifSize + exifValues;
  const gpsSize = spec.gps ? sizeOf(spec.gps) : 0;
  // Patch the IFD0 pointer entries now that offsets are known.
  if (spec.exif) {
    const p = ifd0.find((e) => e.tag === 0x8769);
    if (p) p.values = [exifOff];
  }
  if (spec.gps) {
    const p = ifd0.find((e) => e.tag === 0x8825);
    if (p) p.values = [gpsOff];
  }

  const out: number[] = [];
  const w8 = (v: number): void => {
    out.push(v & 0xff);
  };
  const w16 = (v: number): void => {
    if (little) out.push(v & 0xff, (v >> 8) & 0xff);
    else out.push((v >> 8) & 0xff, v & 0xff);
  };
  const w32 = (v: number): void => {
    if (little) out.push(v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff);
    else out.push((v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff);
  };

  const writeIfd = (entries: ExifEntry[], valueBase: number): void => {
    w16(entries.length);
    let valueCursor = valueBase;
    for (const e of entries) {
      const bytes = e.badOffset !== undefined ? [] : entryValueBytes(e, little);
      const inline = bytes.length <= 4 && e.badOffset === undefined;
      w16(e.tag);
      w16(e.type);
      w32(entryCount(e));
      if (e.badOffset !== undefined) {
        w32(e.badOffset);
      } else if (inline) {
        for (const b of bytes) w8(b);
        for (let i = bytes.length; i < 4; i++) w8(0);
      } else {
        w32(valueCursor);
        valueCursor += bytes.length;
      }
    }
    w32(0); // next IFD: none
    // value payloads
    for (const e of entries) {
      if (e.badOffset !== undefined) continue;
      const bytes = entryValueBytes(e, little);
      if (bytes.length > 4) for (const b of bytes) w8(b);
    }
  };

  // Header
  w8(spec.endian.charCodeAt(0));
  w8(spec.endian.charCodeAt(1));
  w16(42);
  w32(spec.ifd0Offset ?? 8);
  // IFD0 (+ values)
  writeIfd(ifd0, 8 + ifd0Size);
  if (spec.exif) writeIfd(spec.exif, exifOff + exifSize);
  if (spec.gps) writeIfd(spec.gps, gpsOff + gpsSize);

  return new Uint8Array(out);
}

function ascii(s: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < s.length; i++) out.push(s.charCodeAt(i));
  return out;
}

function concatBytes(...parts: number[][]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

function buildJpegWithExif(tiff: Uint8Array): Uint8Array {
  const app1 = concatBytes(
    [0xff, 0xe1],
    [(tiff.length + 8) >> 8, (tiff.length + 8) & 0xff],
    ascii("Exif\0\0"),
    Array.from(tiff),
  );
  // APP0 JFIF: 14-byte payload (version, density, thumbnail counts).
  const app0 = [0xff, 0xe0, 0x00, 0x10, ...ascii("JFIF\0"), 1, 2, 1, 0, 0x60, 0, 0x60, 0, 0];
  const sos = [0xff, 0xda, 0x00, 0x08, 1, 1, 0, 0, 63, 0];
  return concatBytes([0xff, 0xd8], app0, Array.from(app1), sos, [0x12, 0x34, 0xff, 0xd9]);
}

function buildJpegWithoutExif(): Uint8Array {
  const app0 = [0xff, 0xe0, 0x00, 0x10, ...ascii("JFIF\0"), 1, 2, 1, 0, 0x60, 0, 0x60, 0, 0];
  const sos = [0xff, 0xda, 0x00, 0x08, 1, 1, 0, 0, 63, 0];
  return concatBytes([0xff, 0xd8], app0, sos, [0xff, 0xd9]);
}

// ---------------------------------------------------------------------------
// The canonical fixture
// ---------------------------------------------------------------------------

const IFD0: ExifEntry[] = [
  { tag: 0x010f, type: 2, text: "Kaleido" },
  { tag: 0x0110, type: 2, text: "TestCam X100" },
  { tag: 0x0131, type: 2, text: "Kaleido Studio" },
  { tag: 0x0132, type: 2, text: "2026:12:10 12:00:00" },
  { tag: 0x0112, type: 3, values: [6] },
  { tag: 0x011a, type: 5, rationals: [[300, 1]] },
  { tag: 0x011b, type: 5, rationals: [[300, 1]] },
  { tag: 0x0128, type: 3, values: [2] },
];

const EXIF_IFD: ExifEntry[] = [
  { tag: 0x829a, type: 5, rationals: [[1, 500]] },
  { tag: 0x829d, type: 5, rationals: [[28, 10]] },
  { tag: 0x8827, type: 3, values: [400] },
  { tag: 0x920a, type: 5, rationals: [[35, 1]] },
  { tag: 0x9003, type: 2, text: "2026:12:10 11:59:59" },
  { tag: 0x9999, type: 3, values: [7] }, // unknown → skipped
];

const GPS_IFD: ExifEntry[] = [
  { tag: 0x0001, type: 2, text: "N" },
  { tag: 0x0002, type: 5, rationals: [[48, 1], [51, 1], [30, 1]] },
  { tag: 0x0003, type: 2, text: "E" },
  { tag: 0x0004, type: 5, rationals: [[2, 1], [17, 1], [40, 1]] },
  { tag: 0x0006, type: 5, rationals: [[35, 1]] },
];

function fullSpec(endian: "II" | "MM"): TiffSpec {
  return { endian, ifd0: IFD0, exif: EXIF_IFD, gps: GPS_IFD };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe.each(["II", "MM"] as const)("EXIF parsing (%s byte order)", (endian) => {
  const tiff = () => buildTiff(fullSpec(endian));

  it("reads IFD0 tags", () => {
    const r = parseExifTiff(tiff());
    expect(r.present).toBe(true);
    expect(r.endian).toBe(endian);
    expect(r.make).toBe("Kaleido");
    expect(r.model).toBe("TestCam X100");
    expect(r.software).toBe("Kaleido Studio");
    expect(r.dateTime).toBe("2026:12:10 12:00:00");
    expect(r.orientation).toBe(6);
    expect(r.orientationLabel).toBe("Rotate 90° CW");
    expect(r.xResolution).toBe(300);
    expect(r.yResolution).toBe(300);
    expect(r.resolutionUnit).toBe("inch");
    expect(r.warnings).toEqual([]);
  });

  it("reads the Exif IFD tags", () => {
    const r = parseExifTiff(tiff());
    expect(r.exposureTime).toBe("1/500 s");
    expect(r.fNumber).toBe("f/2.8");
    expect(r.iso).toBe(400);
    expect(r.focalLength).toBe("35.0 mm");
    expect(r.dateTimeOriginal).toBe("2026:12:10 11:59:59");
    expect(r.skippedTags).toBeGreaterThanOrEqual(1); // 0x9999 unknown
  });

  it("lists GPS tags and dumps decimal lat/lng", () => {
    const r = parseExifTiff(tiff());
    expect(r.gps).toBeDefined();
    expect(r.gps!.tags).toEqual([
      "GPSLatitudeRef",
      "GPSLatitude",
      "GPSLongitudeRef",
      "GPSLongitude",
      "GPSAltitude",
    ]);
    expect(r.gps!.latitude).toBeCloseTo(48.858333, 5);
    expect(r.gps!.longitude).toBeCloseTo(2.294444, 5);
    expect(r.gps!.altitude).toBe(35);
  });
});

describe("EXIF safety and degradation", () => {
  it("produces identical results for both byte orders", () => {
    const a = parseExifTiff(buildTiff(fullSpec("II")));
    const b = parseExifTiff(buildTiff(fullSpec("MM")));
    // Only the endian marker itself differs between the two encodings.
    expect({ ...b, endian: null }).toEqual({ ...a, endian: null });
    expect(a.endian).toBe("II");
    expect(b.endian).toBe("MM");
  });

  it("skips a tag whose value offset points outside the buffer", () => {
    const spec: TiffSpec = {
      endian: "II",
      ifd0: IFD0,
      exif: [
        { tag: 0x829a, type: 5, count: 3, badOffset: 0xffffff00 },
        { tag: 0x8827, type: 3, values: [200] },
      ],
    };
    const r = parseExifTiff(buildTiff(spec));
    expect(r.present).toBe(true);
    expect(r.warnings.join(" ")).toMatch(/out-of-range/i);
    expect(r.exposureTime).toBeUndefined();
    expect(r.iso).toBe(200); // healthy tags still parse
    expect(r.make).toBe("Kaleido");
  });

  it("refuses an IFD0 pointer beyond the buffer without throwing", () => {
    const r = parseExifTiff(buildTiff({ endian: "II", ifd0: IFD0, ifd0Offset: 0xffff }));
    expect(r.present).toBe(false);
    expect(r.warnings.join(" ")).toMatch(/outside the buffer/i);
  });

  it("returns a partial result for a truncated TIFF", () => {
    const full = buildTiff(fullSpec("II"));
    // Cut inside the IFD0 value section: header + 10-entry IFD0 (ends at
    // 134) + the Make value (134–142); everything after is gone.
    const r = parseExifTiff(full.slice(0, 144));
    expect(r.present).toBe(true);
    expect(r.warnings.length).toBeGreaterThan(0);
    expect(r.make).toBe("Kaleido"); // first value still lands in range
    expect(r.model).toBeUndefined(); // the rest were cut off
    expect(r.orientation).toBe(6); // inline value survives
    expect(r.exposureTime).toBeUndefined(); // Exif IFD was cut off
  });

  it("rejects garbage TIFF headers", () => {
    const r = parseExifTiff(new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0, 0]));
    expect(r.present).toBe(false);
    expect(r.warnings.join(" ")).toMatch(/byte-order/i);

    const badMagic = new Uint8Array([0x49, 0x49, 0x99, 0x00, 8, 0, 0, 0]);
    const r2 = parseExifTiff(badMagic);
    expect(r2.present).toBe(false);
    expect(r2.warnings.join(" ")).toMatch(/magic/i);

    expect(parseExifTiff(new Uint8Array(3)).present).toBe(false);
  });

  it("reports GPS coordinates without references as incomplete", () => {
    const r = parseExifTiff(
      buildTiff({ endian: "II", ifd0: IFD0, gps: [GPS_IFD[1], GPS_IFD[3]] }),
    );
    expect(r.gps!.latitude).toBeUndefined();
    expect(r.gps!.longitude).toBeUndefined();
    expect(r.warnings.join(" ")).toMatch(/reference/i);
  });

  it("labels unknown orientation values honestly", () => {
    const r = parseExifTiff(
      buildTiff({ endian: "MM", ifd0: [{ tag: 0x0112, type: 3, values: [99] }] }),
    );
    expect(r.orientation).toBe(99);
    expect(r.orientationLabel).toBe("unknown (99)");
  });
});

describe("parseExif (JPEG level)", () => {
  it("finds APP1 Exif in a JPEG and parses it", () => {
    const jpeg = buildJpegWithExif(buildTiff(fullSpec("MM")));
    const r = parseExif(jpeg);
    expect(r.present).toBe(true);
    expect(r.endian).toBe("MM");
    expect(r.make).toBe("Kaleido");
    expect(r.iso).toBe(400);
    expect(r.gps!.latitude).toBeCloseTo(48.858333, 5);
  });

  it("reports absent Exif without throwing", () => {
    const r = parseExif(buildJpegWithoutExif());
    expect(r.present).toBe(false);
    expect(r.warnings.join(" ")).toMatch(/no exif app1/i);
  });

  it("reports non-JPEG input without throwing", () => {
    const r = parseExif(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    expect(r.present).toBe(false);
    expect(r.warnings.join(" ")).toMatch(/not a jpeg/i);
    expect(() => parseExif(new Uint8Array(0))).not.toThrow();
  });

  it("survives a JPEG with a truncated APP1", () => {
    const jpeg = buildJpegWithExif(buildTiff(fullSpec("II")));
    const r = parseExif(jpeg.slice(0, 40)); // APP1 cut short
    expect(r.present).toBe(false);
    expect(r.warnings.length).toBeGreaterThan(0);
  });
});

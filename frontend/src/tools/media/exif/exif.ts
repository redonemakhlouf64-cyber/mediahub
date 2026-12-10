/**
 * EXIF (JPEG APP1 / TIFF IFD) parser.
 *
 * Reads the TIFF header (both endiannesses), walks IFD0, the Exif IFD and
 * the GPS IFD, and surfaces the common tags. Every read is bounds-checked
 * against the buffer: bad offsets and truncated IFDs become warnings in
 * the result instead of exceptions, and unknown tags are skipped.
 */

export interface ExifGpsInfo {
  /** Names of the GPS tags that were present. */
  tags: string[];
  latitude?: number;
  longitude?: number;
  altitude?: number;
}

export interface ExifResult {
  /** True when a well-formed TIFF header with an IFD0 was found. */
  present: boolean;
  endian?: "II" | "MM";
  // IFD0
  make?: string;
  model?: string;
  software?: string;
  dateTime?: string;
  orientation?: number;
  orientationLabel?: string;
  xResolution?: number;
  yResolution?: number;
  resolutionUnit?: string;
  // Exif IFD
  exposureTime?: string;
  fNumber?: string;
  iso?: number;
  focalLength?: string;
  dateTimeOriginal?: string;
  exposureBias?: string;
  maxAperture?: string;
  meteringMode?: string;
  flash?: string;
  colorSpace?: string;
  // GPS
  gps?: ExifGpsInfo;
  /** Count of tags with unknown types/ids that were skipped. */
  skippedTags: number;
  warnings: string[];
}

const TYPE_SIZES: Record<number, number> = {
  1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8,
};

const ORIENTATION_LABELS: Record<number, string> = {
  1: "Horizontal (normal)",
  2: "Mirror horizontal",
  3: "Rotate 180°",
  4: "Mirror vertical",
  5: "Mirror horizontal + rotate 270° CW",
  6: "Rotate 90° CW",
  7: "Mirror horizontal + rotate 90° CW",
  8: "Rotate 270° CW",
};

const METERING_MODES: Record<number, string> = {
  0: "Unknown",
  1: "Average",
  2: "Center-weighted average",
  3: "Spot",
  4: "Multi-spot",
  5: "Pattern",
  6: "Partial",
};

const GPS_TAG_NAMES: Record<number, string> = {
  0x0000: "GPSVersionID",
  0x0001: "GPSLatitudeRef",
  0x0002: "GPSLatitude",
  0x0003: "GPSLongitudeRef",
  0x0004: "GPSLongitude",
  0x0005: "GPSAltitudeRef",
  0x0006: "GPSAltitude",
  0x0007: "GPSTimeStamp",
  0x0008: "GPSSatellites",
  0x0009: "GPSStatus",
  0x000c: "GPSProcessingMethod",
  0x0011: "GPSAreaInformation",
  0x0012: "GPSMapDatum",
  0x001d: "GPSDateStamp",
};

interface TagValue {
  type: number;
  count: number;
  /** Numeric values; rationals are flattened as [num, den, num, den, …]. */
  numbers?: number[];
  text?: string;
}

class Reader {
  constructor(
    readonly b: Uint8Array,
    readonly little: boolean,
  ) {}

  u16(off: number): number | undefined {
    if (off < 0 || off + 2 > this.b.length) return undefined;
    return this.little
      ? this.b[off] | (this.b[off + 1] << 8)
      : (this.b[off] << 8) | this.b[off + 1];
  }

  u32(off: number): number | undefined {
    if (off < 0 || off + 4 > this.b.length) return undefined;
    const [a, b, c, d] = [this.b[off], this.b[off + 1], this.b[off + 2], this.b[off + 3]];
    return this.little
      ? a + (b << 8) + (c << 16) + ((d << 24) >>> 0)
      : ((a << 24) | (b << 16) | (c << 8) | d) >>> 0;
  }
}

/** Rational helper: value at pair index `i`, undefined for a zero denominator. */
function rational(numbers: number[] | undefined, i: number): number | undefined {
  if (!numbers || i * 2 + 1 >= numbers.length) return undefined;
  const den = numbers[i * 2 + 1];
  if (den === 0) return undefined;
  return numbers[i * 2] / den;
}

function signedRational(numbers: number[] | undefined, i: number): number | undefined {
  if (!numbers || i * 2 + 1 >= numbers.length) return undefined;
  const num = numbers[i * 2] | 0;
  const den = numbers[i * 2 + 1] | 0;
  if (den === 0) return undefined;
  return num / den;
}

function readValue(
  r: Reader,
  type: number,
  count: number,
  off: number,
  warnings: string[],
  tag: number,
): TagValue | undefined {
  const size = TYPE_SIZES[type];
  if (size === undefined) return undefined; // unknown type → caller counts it
  if (count > 0 && size * count > r.b.length * 2) {
    warnings.push(`Tag 0x${tag.toString(16)} declares an implausible size — skipped.`);
    return undefined;
  }

  if (type === 2) {
    // ASCII
    if (off + count > r.b.length) {
      warnings.push(`Tag 0x${tag.toString(16)} text extends past the buffer — skipped.`);
      return undefined;
    }
    let text = "";
    for (let i = 0; i < count; i++) {
      const c = r.b[off + i];
      if (c === 0) break;
      text += String.fromCharCode(c);
    }
    return { type, count, text };
  }

  const numbers: number[] = [];
  for (let i = 0; i < count; i++) {
    const io = off + i * size;
    if (io + size > r.b.length) {
      warnings.push(`Tag 0x${tag.toString(16)} value extends past the buffer — truncated.`);
      break;
    }
    if (type === 3) numbers.push(r.u16(io)!);
    else if (type === 4) numbers.push(r.u32(io)!);
    else if (type === 8) {
      const v = r.u16(io)!;
      numbers.push(v > 0x7fff ? v - 0x10000 : v);
    } else if (type === 9) {
      const v = r.u32(io)!;
      numbers.push(v > 0x7fffffff ? v - 0x100000000 : v);
    } else if (type === 1 || type === 6 || type === 7) {
      numbers.push(r.b[io]);
    } else if (type === 5 || type === 10) {
      const n = r.u32(io)!;
      const d = r.u32(io + 4)!;
      numbers.push(type === 10 ? n | 0 : n, d);
    } else if (type === 11) {
      const view = new DataView(r.b.buffer, r.b.byteOffset + io, 4);
      numbers.push(view.getFloat32(0, r.little));
    } else if (type === 12) {
      const view = new DataView(r.b.buffer, r.b.byteOffset + io, 8);
      numbers.push(view.getFloat64(0, r.little));
    }
  }
  return { type, count, numbers };
}

/** Read one IFD (count + 12-byte entries) into a tag map. */
function readIfd(
  r: Reader,
  off: number,
  warnings: string[],
): { entries: Map<number, TagValue>; next: number | undefined } | undefined {
  const count = r.u16(off);
  if (count === undefined) {
    warnings.push(`IFD at offset ${off} is outside the buffer — skipped.`);
    return undefined;
  }
  const entries = new Map<number, TagValue>();
  for (let i = 0; i < count; i++) {
    const e = off + 2 + i * 12;
    const tag = r.u16(e);
    const type = r.u16(e + 2);
    const cnt = r.u32(e + 4);
    if (tag === undefined || type === undefined || cnt === undefined) {
      warnings.push(`IFD at offset ${off} is truncated after ${i} entries.`);
      return { entries, next: undefined };
    }
    const size = TYPE_SIZES[type];
    if (size === undefined) continue; // unknown type → skip silently-ish
    const byteLen = size * cnt;
    let valueOff = e + 8;
    if (byteLen > 4) {
      const ptr = r.u32(e + 8);
      if (ptr === undefined || ptr + byteLen > r.b.length) {
        warnings.push(`Tag 0x${tag.toString(16)} has an out-of-range offset — skipped.`);
        continue;
      }
      valueOff = ptr;
    } else if (valueOff + byteLen > r.b.length) {
      warnings.push(`Tag 0x${tag.toString(16)} value extends past the buffer — skipped.`);
      continue;
    }
    const value = readValue(r, type, cnt, valueOff, warnings, tag);
    if (value) entries.set(tag, value);
  }
  const next = r.u32(off + 2 + count * 12);
  return { entries, next };
}

function formatExposureTime(v: number | undefined): string | undefined {
  if (v === undefined || !Number.isFinite(v) || v <= 0) return undefined;
  if (v < 1) {
    const denom = Math.round(1 / v);
    return denom >= 1 ? `1/${denom} s` : `${v.toFixed(3)} s`;
  }
  return `${v >= 10 ? v.toFixed(1) : v.toFixed(2)} s`;
}

function computeDms(dms: number[] | undefined, ref: string | undefined): number | undefined {
  if (!ref || !dms || dms.length < 3 || dms.some((n) => !Number.isFinite(n))) return undefined;
  const value = dms[0] + dms[1] / 60 + dms[2] / 3600;
  if (!Number.isFinite(value)) return undefined;
  const negative = ref.toUpperCase() === "S" || ref.toUpperCase() === "W";
  return Math.round((negative ? -value : value) * 1e6) / 1e6;
}

function describeFlash(v: number): string {
  const parts: string[] = [(v & 0x01) === 0x01 ? "flash fired" : "no flash"];
  if (v & 0x02) parts.push("return detected");
  if (v & 0x10) parts.push("auto mode");
  if (v & 0x20) parts.push("red-eye reduction");
  return parts.join(", ");
}

/** Parse a raw TIFF blob (starting at the II/MM byte-order marker). */
export function parseExifTiff(tiff: Uint8Array): ExifResult {
  const result: ExifResult = { present: false, skippedTags: 0, warnings: [] };
  const warnings = result.warnings;

  if (tiff.length < 8) {
    warnings.push("TIFF header is truncated.");
    return result;
  }
  const order = String.fromCharCode(tiff[0], tiff[1]);
  if (order !== "II" && order !== "MM") {
    warnings.push(`Bad byte-order marker "${order}" (expected II or MM).`);
    return result;
  }
  const r = new Reader(tiff, order === "II");
  const magic = r.u16(2);
  if (magic !== 42) {
    warnings.push(`Unexpected TIFF magic ${magic} (expected 42).`);
    return result;
  }
  const ifd0Off = r.u32(4);
  if (ifd0Off === undefined || ifd0Off >= tiff.length) {
    warnings.push("IFD0 offset points outside the buffer.");
    return result;
  }

  result.present = true;
  result.endian = order === "II" ? "II" : "MM";

  const visited = new Set<number>();
  const ifd0 = readIfd(r, ifd0Off, warnings);
  if (!ifd0) return result;
  visited.add(ifd0Off);

  // --- IFD0 --------------------------------------------------------------
  for (const [tag, value] of ifd0.entries) {
    switch (tag) {
      case 0x010f: result.make = value.text; break;
      case 0x0110: result.model = value.text; break;
      case 0x0131: result.software = value.text; break;
      case 0x0132: result.dateTime = value.text; break;
      case 0x0112: {
        const v = value.numbers?.[0];
        if (v !== undefined) {
          result.orientation = v;
          result.orientationLabel = ORIENTATION_LABELS[v] ?? `unknown (${v})`;
        }
        break;
      }
      case 0x011a: result.xResolution = rational(value.numbers, 0); break;
      case 0x011b: result.yResolution = rational(value.numbers, 0); break;
      case 0x0128: {
        const v = value.numbers?.[0];
        if (v === 2) result.resolutionUnit = "inch";
        else if (v === 3) result.resolutionUnit = "cm";
        else if (v !== undefined) result.resolutionUnit = `unit ${v}`;
        break;
      }
      case 0x8769: {
        // Exif IFD pointer
        const ptr = value.numbers?.[0];
        if (ptr !== undefined && !visited.has(ptr)) {
          visited.add(ptr);
          const exif = readIfd(r, ptr, warnings);
          if (exif) applyExifIfd(exif.entries, result);
        }
        break;
      }
      case 0x8825: {
        // GPS IFD pointer
        const ptr = value.numbers?.[0];
        if (ptr !== undefined && !visited.has(ptr)) {
          visited.add(ptr);
          const gpsIfd = readIfd(r, ptr, warnings);
          if (gpsIfd) applyGpsIfd(gpsIfd.entries, result, warnings);
        }
        break;
      }
      default:
        if (!isKnownIfd0Tag(tag)) result.skippedTags++;
        break;
    }
  }

  if (ifd0.next) {
    warnings.push("Additional IFD chain (next-IFD pointer) is not parsed.");
  }
  return result;
}

function isKnownIfd0Tag(tag: number): boolean {
  return (
    tag === 0x010e || // ImageDescription
    tag === 0x010f ||
    tag === 0x0110 ||
    tag === 0x0112 ||
    tag === 0x011a ||
    tag === 0x011b ||
    tag === 0x0128 ||
    tag === 0x0131 ||
    tag === 0x0132 ||
    tag === 0x0137 ||
    tag === 0x013b ||
    tag === 0x0211 ||
    tag === 0x0212 ||
    tag === 0x0213 ||
    tag === 0x0214 ||
    tag === 0x8298 || // Copyright
    tag === 0x8769 ||
    tag === 0x8825 ||
    tag === 0x920c || // Interoperability IFD
    tag === 0xa005
  );
}

function applyExifIfd(
  entries: Map<number, TagValue>,
  result: ExifResult,
): void {
  for (const [tag, value] of entries) {
    switch (tag) {
      case 0x829a: {
        const v = rational(value.numbers, 0);
        const text = formatExposureTime(v);
        if (text) result.exposureTime = text;
        break;
      }
      case 0x829d: {
        const v = rational(value.numbers, 0);
        if (v !== undefined && Number.isFinite(v)) result.fNumber = `f/${v.toFixed(1)}`;
        break;
      }
      case 0x8827: {
        const v = value.numbers?.[0];
        if (v !== undefined) result.iso = v;
        break;
      }
      case 0x920a: {
        const v = rational(value.numbers, 0);
        if (v !== undefined && Number.isFinite(v)) result.focalLength = `${v.toFixed(1)} mm`;
        break;
      }
      case 0x9003: result.dateTimeOriginal = value.text; break;
      case 0x9204: {
        const v = signedRational(value.numbers, 0);
        if (v !== undefined && Number.isFinite(v)) {
          result.exposureBias = `${v.toFixed(2)} EV`;
        }
        break;
      }
      case 0x9205: {
        // MaxAperture is an APEX value: f = 2^(APEX/2)
        const apex = rational(value.numbers, 0);
        if (apex !== undefined && Number.isFinite(apex)) {
          result.maxAperture = `f/${Math.pow(2, apex / 2).toFixed(1)}`;
        }
        break;
      }
      case 0x9207: {
        const v = value.numbers?.[0];
        if (v !== undefined) result.meteringMode = METERING_MODES[v] ?? `mode ${v}`;
        break;
      }
      case 0x9209: {
        const v = value.numbers?.[0];
        if (v !== undefined) result.flash = describeFlash(v);
        break;
      }
      case 0xa001: {
        const v = value.numbers?.[0];
        if (v === 1) result.colorSpace = "sRGB";
        else if (v === 0xffff) result.colorSpace = "Uncalibrated";
        else if (v !== undefined) result.colorSpace = `space ${v}`;
        break;
      }
      default:
        result.skippedTags++;
        break;
    }
  }
}

function applyGpsIfd(
  entries: Map<number, TagValue>,
  result: ExifResult,
  warnings: string[],
): void {
  const gps: ExifGpsInfo = { tags: [] };
  let latRef: string | undefined;
  let lngRef: string | undefined;
  let lat: number[] | undefined;
  let lng: number[] | undefined;

  for (const [tag, value] of entries) {
    const name = GPS_TAG_NAMES[tag];
    if (name) gps.tags.push(name);
    switch (tag) {
      case 0x0001: latRef = value.text?.trim(); break;
      case 0x0002:
        lat = value.numbers?.length
          ? [rational(value.numbers, 0) ?? NaN, rational(value.numbers, 1) ?? NaN, rational(value.numbers, 2) ?? NaN]
          : undefined;
        break;
      case 0x0003: lngRef = value.text?.trim(); break;
      case 0x0004:
        lng = value.numbers?.length
          ? [rational(value.numbers, 0) ?? NaN, rational(value.numbers, 1) ?? NaN, rational(value.numbers, 2) ?? NaN]
          : undefined;
        break;
      case 0x0006: {
        const v = rational(value.numbers, 0);
        if (v !== undefined) gps.altitude = v;
        break;
      }
      default:
        if (!name) result.skippedTags++;
        break;
    }
  }

  // Decimal coordinates need the reference + all three DMS components.
  const latitude = computeDms(lat, latRef);
  const longitude = computeDms(lng, lngRef);
  if (latitude !== undefined) gps.latitude = latitude;
  if (longitude !== undefined) gps.longitude = longitude;
  if ((lat || lng) && (latitude === undefined || longitude === undefined)) {
    warnings.push(
      "GPS has coordinate data but a reference or DMS component is missing — lat/lng not computed.",
    );
  }

  result.gps = gps;
}

/**
 * Parse EXIF from a full JPEG file. Returns `present: false` (plus a note)
 * when the file is not a JPEG or carries no Exif APP1 segment — it never
 * throws for missing EXIF.
 */
export function parseExif(bytes: Uint8Array): ExifResult {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return {
      present: false,
      skippedTags: 0,
      warnings: ["Not a JPEG file — EXIF lives in the JPEG APP1 segment."],
    };
  }

  let pos = 2;
  while (pos + 4 <= bytes.length) {
    if (bytes[pos] !== 0xff) {
      return { present: false, skippedTags: 0, warnings: ["Malformed JPEG marker stream."] };
    }
    // Skip fill bytes (0xFF padding) before the marker id.
    let m = pos + 1;
    while (m < bytes.length && bytes[m] === 0xff) m++;
    if (m >= bytes.length) break;
    const marker = bytes[m];
    if (marker === 0xd8) {
      pos = m + 1;
      continue;
    }
    if (marker === 0xd9 || marker === 0xda) break; // EOI / image data
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      pos = m + 1;
      continue;
    }
    if (m + 3 > bytes.length) break;
    const segLen = ((bytes[m + 1] << 8) | bytes[m + 2]) >>> 0;
    if (segLen < 2) break;
    const payloadStart = m + 3;
    const payloadEnd = m + 1 + segLen;
    if (payloadEnd > bytes.length) break;

    if (marker === 0xe1 && payloadStart + 6 <= payloadEnd) {
      const header = String.fromCharCode(
        bytes[payloadStart],
        bytes[payloadStart + 1],
        bytes[payloadStart + 2],
        bytes[payloadStart + 3],
        bytes[payloadStart + 4],
        bytes[payloadStart + 5],
      );
      if (header === "Exif\0\0") {
        return parseExifTiff(bytes.subarray(payloadStart + 6, payloadEnd));
      }
    }
    pos = payloadEnd;
  }

  return { present: false, skippedTags: 0, warnings: ["No Exif APP1 segment found in this JPEG."] };
}

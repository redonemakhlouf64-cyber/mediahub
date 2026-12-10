/**
 * Shared binary container fixtures for the media tool tests:
 * a minimal JPEG (SOI → APP0/APP1 → SOF → SOS → scan → EOI) and a minimal
 * PNG (IHDR → optional eXIf → tEXt → IEND) with correct chunk CRCs.
 */

/** Build an unaligned APP1-style TIFF payload (little endian) with one tag. */
export function makeExifBytes(): Uint8Array {
  const make = [..."KaleidoCam"].map((c) => c.charCodeAt(0));
  const bytes = new Uint8Array(8 + 2 + 12 + 4 + make.length);
  const view = new DataView(bytes.buffer);
  view.setUint8(0, 0x49);
  view.setUint8(1, 0x49);
  view.setUint16(2, 42, true);
  view.setUint32(4, 8, true);
  view.setUint16(8, 1, true); // IFD0 entry count
  view.setUint16(10, 0x010f, true); // Make
  view.setUint16(12, 2, true); // ASCII
  view.setUint32(14, make.length, true);
  view.setUint32(18, 26, true); // value offset
  view.setUint32(22, 0, true); // next IFD
  bytes.set(make, 26);
  return bytes;
}

export function ascii(text: string): number[] {
  return [...text].map((c) => c.charCodeAt(0));
}

export function makeJpeg(parts: {
  app0?: boolean;
  exif?: boolean;
  xmp?: boolean;
  scan?: number[];
}): Uint8Array {
  const out: number[] = [0xff, 0xd8];
  if (parts.app0) {
    const payload = [...ascii("JFIF\0"), 1, 1, 0, 0, 1, 0, 1, 0, 0];
    out.push(0xff, 0xe0, (payload.length + 2) >> 8, (payload.length + 2) & 0xff, ...payload);
  }
  if (parts.exif) {
    const payload = [...ascii("Exif\0\0"), ...makeExifBytes()];
    out.push(0xff, 0xe1, (payload.length + 2) >> 8, (payload.length + 2) & 0xff, ...payload);
  }
  if (parts.xmp) {
    const payload = [...ascii("http://ns.adobe.com/xap/1.0/\0"), ...ascii("<x:xmpmeta/>")];
    out.push(0xff, 0xe1, (payload.length + 2) >> 8, (payload.length + 2) & 0xff, ...payload);
  }
  const sof = [8, 0, 16, 0, 16, 1, 1, 17, 0]; // SOF0 16×16 grayscale
  out.push(0xff, 0xc0, (sof.length + 2) >> 8, (sof.length + 2) & 0xff, ...sof);
  const sos = [1, 1, 0, 0, 63, 0];
  out.push(0xff, 0xda, (sos.length + 2) >> 8, (sos.length + 2) & 0xff, ...sos);
  out.push(...(parts.scan ?? [0x12, 0x34, 0xff, 0x00, 0x56, 0x78]));
  out.push(0xff, 0xd9);
  return new Uint8Array(out);
}

export function crc32(bytes: number[]): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function chunk(type: string, data: number[]): number[] {
  const typeBytes = ascii(type);
  const len = data.length;
  const body = [...typeBytes, ...data];
  const crc = crc32(body);
  return [
    (len >>> 24) & 0xff,
    (len >>> 16) & 0xff,
    (len >>> 8) & 0xff,
    len & 0xff,
    ...body,
    (crc >>> 24) & 0xff,
    (crc >>> 16) & 0xff,
    (crc >>> 8) & 0xff,
    crc & 0xff,
  ];
}

export function makePng(withExif: boolean): Uint8Array {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const ihdr = [0, 0, 0, 1, 0, 0, 0, 1, 8, 0, 0, 0, 0]; // 1×1, 8-bit
  const parts = [...sig, ...chunk("IHDR", ihdr)];
  if (withExif) parts.push(...chunk("eXIf", [...makeExifBytes()]));
  parts.push(...chunk("tEXt", [...ascii("Comment\0hello")]));
  parts.push(...chunk("IEND", []));
  return new Uint8Array(parts);
}

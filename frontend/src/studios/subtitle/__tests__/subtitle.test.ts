import { describe, it, expect } from "vitest";
import {
  parseSubtitles,
  serializeSRT,
  serializeVTT,
  formatTimestamp,
  parseTimestamp,
  shift,
  rescale,
  sortByTime,
  validateCues,
  cueAt,
  mergeCues,
  splitCue,
  renumber,
  scaledFontSize,
  detectDirection,
  DEFAULT_STYLE,
  type Cue,
} from "../subtitle";

const SRT = `1
00:00:01,000 --> 00:00:03,500
Hello world

2
00:00:04,250 --> 00:00:06,000
Second line
continued
`;

const VTT = `WEBVTT
Kind: captions

00:00:01.000 --> 00:00:03.500 align:start position:20%
Hello world

2
00:00:04.250 --> 00:00:06.000
Second cue
`;

describe("formatTimestamp / parseTimestamp", () => {
  it("round-trips", () => {
    expect(formatTimestamp(3661.5)).toBe("01:01:01,500");
    expect(parseTimestamp("01:01:01,500")).toBeCloseTo(3661.5, 3);
    expect(parseTimestamp("00:00:04.25")).toBeCloseTo(4.25, 3);
  });
  it("clamps negatives", () => {
    expect(formatTimestamp(-3)).toBe("00:00:00,000");
  });
});

describe("parseSubtitles (SRT)", () => {
  it("parses cues with ids and multiline text", () => {
    const { cues, format } = parseSubtitles(SRT);
    expect(format).toBe("srt");
    expect(cues).toHaveLength(2);
    expect(cues[0].start).toBeCloseTo(1);
    expect(cues[0].end).toBeCloseTo(3.5);
    expect(cues[1].text).toBe("Second line\ncontinued");
  });

  it("tolerates CRLF and BOM", () => {
    const { cues } = parseSubtitles("\uFEFF" + SRT.replace(/\n/g, "\r\n"));
    expect(cues).toHaveLength(2);
  });

  it("tolerates decimal-point timestamps", () => {
    const { cues } = parseSubtitles(
      "1\n00:00:01.000 --> 00:00:02.000\nHi\n",
    );
    expect(cues[0].end).toBeCloseTo(2);
  });
});

describe("parseSubtitles (VTT)", () => {
  it("detects VTT, skips header, keeps settings", () => {
    const { cues, format } = parseSubtitles(VTT);
    expect(format).toBe("vtt");
    expect(cues).toHaveLength(2);
    expect(cues[0].settings).toContain("align:start");
    expect(cues[1].id).toBe(2); // numeric id line tolerated
  });
});

describe("serialisation", () => {
  it("SRT round-trip preserves times and text", () => {
    const { cues } = parseSubtitles(SRT);
    const again = parseSubtitles(serializeSRT(cues), "srt");
    expect(again.cues.map((c) => [c.start, c.end, c.text])).toEqual(
      cues.map((c) => [c.start, c.end, c.text]),
    );
  });

  it("VTT round-trip preserves settings", () => {
    const { cues } = parseSubtitles(VTT);
    const out = serializeVTT(cues);
    expect(out.startsWith("WEBVTT\n")).toBe(true);
    const again = parseSubtitles(out, "vtt");
    expect(again.cues[0].settings).toContain("align:start");
    expect(again.cues[1].text).toBe("Second cue");
  });
});

describe("timing tools", () => {
  const cues: Cue[] = [
    { id: 1, start: 1, end: 2, text: "a" },
    { id: 2, start: 3, end: 4, text: "b" },
  ];

  it("shift clamps at zero", () => {
    const out = shift(cues, -5);
    expect(out[0].start).toBe(0);
    expect(out[1].start).toBe(0);
  });

  it("rescale scales both ends", () => {
    const out = rescale(cues, 2);
    expect(out[0]).toMatchObject({ start: 2, end: 4 });
  });

  it("sortByTime orders by start", () => {
    const out = sortByTime([cues[1], cues[0]]);
    expect(out[0].id).toBe(1);
  });

  it("cueAt finds active cue", () => {
    expect(cueAt(cues, 1.5)?.id).toBe(1);
    expect(cueAt(cues, 2.5)).toBeNull();
    expect(cueAt(cues, 3.9)?.id).toBe(2);
  });
});

describe("validateCues", () => {
  it("flags overlap, zero-length, too-long", () => {
    const bad: Cue[] = [
      { id: 1, start: 1, end: 5, text: "a" },
      { id: 2, start: 4, end: 4, text: "b" },
      { id: 3, start: 6, end: 20, text: "c" },
    ];
    const issues = validateCues(bad);
    const kinds = issues.map((i) => i.kind);
    expect(kinds).toContain("overlap");
    expect(kinds).toContain("zero-length");
    expect(kinds).toContain("too-long");
  });

  it("accepts clean cues", () => {
    expect(
      validateCues([
        { id: 1, start: 1, end: 2, text: "a" },
        { id: 2, start: 3, end: 4, text: "b" },
      ]),
    ).toHaveLength(0);
  });
});

describe("editing ops", () => {
  it("mergeCues joins tiny gaps and renumbers", () => {
    const out = mergeCues([
      { id: 7, start: 1, end: 2, text: "one" },
      { id: 9, start: 2.05, end: 3, text: "two" },
      { id: 12, start: 8, end: 9, text: "three" },
    ]);
    expect(out).toHaveLength(2);
    expect(out[0].text).toBe("one two");
    expect(out.map((c) => c.id)).toEqual([1, 2]);
  });

  it("splitCue splits text proportionally and renumbers", () => {
    const out = splitCue(
      [{ id: 1, start: 0, end: 4, text: "one two three four" }],
      1,
      2,
    );
    expect(out).toHaveLength(2);
    expect(out[0].end).toBe(2);
    expect(out[1].start).toBe(2);
    expect(out[0].text + " " + out[1].text).toBe("one two three four");
    expect(out.map((c) => c.id)).toEqual([1, 2]);
  });

  it("renumber assigns sequential ids in time order", () => {
    const out = renumber([
      { id: 30, start: 5, end: 6, text: "b" },
      { id: 10, start: 1, end: 2, text: "a" },
    ]);
    expect(out.map((c) => c.id)).toEqual([1, 2]);
  });
});

describe("style", () => {
  it("scales font size from 1080p reference", () => {
    expect(scaledFontSize(DEFAULT_STYLE, 1080)).toBe(DEFAULT_STYLE.fontSize);
    expect(scaledFontSize(DEFAULT_STYLE, 2160)).toBe(DEFAULT_STYLE.fontSize * 2);
    expect(scaledFontSize(DEFAULT_STYLE, 100)).toBeGreaterThanOrEqual(10);
  });
});

describe("detectDirection (bidi P2/P3)", () => {
  it("resolves Arabic and Hebrew to RTL", () => {
    expect(detectDirection("مرحباً بكم")).toBe("rtl");
    expect(detectDirection("שלום עולם")).toBe("rtl");
    expect(detectDirection("أهلاً وسهلاً")).toBe("rtl");
  });

  it("keeps Latin/CJK as LTR", () => {
    expect(detectDirection("Hello world")).toBe("ltr");
    expect(detectDirection("你好，世界")).toBe("ltr");
    expect(detectDirection("Привет")).toBe("ltr");
  });

  it("ignores weak characters when deciding (digits, punctuation, tashkeel)", () => {
    // Arabic-Indic and ASCII digits never decide direction
    expect(detectDirection("123 مرحبا")).toBe("rtl");
    expect(detectDirection("١٢٣ مرحبا")).toBe("rtl");
    expect(detectDirection("«مرحبا!»")).toBe("rtl");
    // tashkeel (combining marks) are skipped
    expect(detectDirection("مَرْحَبا")).toBe("rtl");
  });

  it("first strong character wins in mixed text", () => {
    expect(detectDirection("hello مرحبا")).toBe("ltr");
    expect(detectDirection("مرحبا hello")).toBe("rtl");
  });

  it("defaults to LTR for empty/neutral-only text", () => {
    expect(detectDirection("")).toBe("ltr");
    expect(detectDirection("123 ... ")).toBe("ltr");
  });
});

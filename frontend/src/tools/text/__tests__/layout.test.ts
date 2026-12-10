import { describe, expect, it } from "vitest";
import { layoutLines } from "../canvasRenderer";

/** Deterministic fake metrics: every character is 10px wide. */
const measure = (s: string) => s.length * 10;

const opts = { maxWidth: 1000, lineHeightPx: 40, paddingX: 12, paddingY: 8 };

describe("canvas text layout (pure)", () => {
  it("keeps fitting words on one line with cumulative x offsets", () => {
    const { lines, boxWidth, boxHeight } = layoutLines(["hello", "world"], measure, opts);
    expect(lines).toHaveLength(1);
    expect(lines[0].width).toBe(110); // 50 + 10 space + 50
    expect(lines[0].words[0].x).toBe(0);
    expect(lines[0].words[1].x).toBe(60);
    expect(boxWidth).toBe(110 + 24);
    expect(boxHeight).toBe(40 + 16);
  });

  it("wraps at the max width and starts the next line at x=0", () => {
    const narrow = { ...opts, maxWidth: 120 };
    const { lines } = layoutLines(["hello", "world", "again"], measure, narrow);
    expect(lines).toHaveLength(2);
    expect(lines[0].words.map((w) => w.text)).toEqual(["hello", "world"]);
    expect(lines[1].words.map((w) => w.text)).toEqual(["again"]);
    expect(lines[1].words[0].x).toBe(0);
  });

  it("assigns y positions from padding and line height", () => {
    const { lines } = layoutLines(["a", "b", "c"], measure, { ...opts, maxWidth: 25 });
    expect(lines).toHaveLength(3);
    expect(lines.map((l) => l.y)).toEqual([8 + 20, 8 + 60, 8 + 100]);
  });

  it("maps words back to their index in the original text", () => {
    const { lines } = layoutLines(["one", "two", "three"], measure, {
      ...opts,
      maxWidth: 100,
    });
    const indices = lines.flatMap((l) => l.words.map((w) => w.wordIndex));
    expect(indices).toEqual([0, 1, 2]);
  });

  it("handles an empty word list", () => {
    const { lines, boxWidth, boxHeight } = layoutLines([], measure, opts);
    expect(lines).toHaveLength(0);
    expect(boxWidth).toBe(24);
    expect(boxHeight).toBe(16);
  });

  it("sizes the box to the widest line, not the wrap width", () => {
    const { boxWidth } = layoutLines(["short", "a much longer line"], measure, opts);
    const widest = "short".length * 10 + 10 + "a much longer line".length * 10;
    expect(boxWidth).toBe(widest + 24);
    expect(boxWidth).toBeLessThan(opts.maxWidth);
  });
});

import { describe, it, expect } from "vitest";
import { computeGrid } from "../grid";

describe("computeGrid", () => {
  it("lays out columns and grows rows to fit the count", () => {
    const g = computeGrid(5, { columns: 3, cellWidth: 200, aspect: 16 / 9, padding: 8, labelHeight: 20 });
    expect(g.columns).toBe(3);
    expect(g.rows).toBe(2);
    expect(g.cells).toHaveLength(5);
    expect(g.cellWidth).toBe(200);
    expect(g.cellHeight).toBe(Math.round(200 / (16 / 9)));
    const ch = g.cellHeight;
    // width = padding + columns × (cell + padding)
    expect(g.width).toBe(8 + 3 * (200 + 8));
    expect(g.height).toBe(8 + 2 * (ch + 20 + 8));
    expect(g.cells[0]).toEqual({ x: 8, y: 8 });
    expect(g.cells[1]).toEqual({ x: 8 + 208, y: 8 });
    expect(g.cells[3]).toEqual({ x: 8, y: 8 + ch + 20 + 8 });
    expect(g.cells[4]).toEqual({ x: 8 + 208, y: 8 + ch + 20 + 8 });
  });

  it("derives columns from rows when only rows are given", () => {
    const g = computeGrid(7, { rows: 3, cellWidth: 100, padding: 0, labelHeight: 0 });
    expect(g.rows).toBe(3);
    expect(g.columns).toBe(3); // ceil(7/3)
    expect(g.cells).toHaveLength(7);
    expect(g.width).toBe(3 * 100);
  });

  it("grows an explicitly requested row count that cannot hold the frames", () => {
    const g = computeGrid(10, { columns: 4, rows: 2, cellWidth: 50, padding: 0, labelHeight: 0 });
    expect(g.columns).toBe(4);
    expect(g.rows).toBe(3); // 4×2 = 8 < 10 → grow
    expect(g.cells).toHaveLength(10);
  });

  it("picks a near-square grid when neither option is given", () => {
    const g = computeGrid(9, { cellWidth: 40, padding: 0, labelHeight: 0 });
    expect(g.columns).toBe(3);
    expect(g.rows).toBe(3);
    const g10 = computeGrid(10, { cellWidth: 40, padding: 0, labelHeight: 0 });
    expect(g10.columns).toBe(4); // ceil(sqrt(10))
    expect(g10.rows).toBe(3);
  });

  it("handles a single frame", () => {
    const g = computeGrid(1, { cellWidth: 320, padding: 4, labelHeight: 16, aspect: 1 });
    expect(g.columns).toBe(1);
    expect(g.rows).toBe(1);
    expect(g.width).toBe(4 + 320 + 4);
    expect(g.height).toBe(4 + 320 + 16 + 4);
    expect(g.cells[0]).toEqual({ x: 4, y: 4 });
  });

  it("rejects invalid input", () => {
    expect(() => computeGrid(0, { cellWidth: 10 })).toThrow();
    expect(() => computeGrid(-3, { cellWidth: 10 })).toThrow();
    expect(() => computeGrid(3, { cellWidth: 0 })).toThrow();
  });
});

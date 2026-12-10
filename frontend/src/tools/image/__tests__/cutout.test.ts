import { describe, it, expect } from "vitest";
import {
  createHistory,
  canUndo,
  canRedo,
  pushPatch,
  undoPatch,
  redoPatch,
  diffPatch,
  applyPatch,
  stampEraser,
  clearRectArea,
  clearEllipseArea,
  floodClear,
  interpolateLine,
  type Patch,
} from "../sticker/cutout";

/* ------------------------------------------------------------- test images */

/** RGBA buffer of a single opaque colour. */
function flat(w: number, h: number, r = 0, g = 0, b = 0, a = 255): Uint8ClampedArray {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < d.length; i += 4) {
    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = b;
    d[i + 3] = a;
  }
  return d;
}

function alphaAt(d: Uint8ClampedArray, w: number, x: number, y: number): number {
  return d[(y * w + x) * 4 + 3];
}

/* ------------------------------------------------------------------ patches */

describe("diffPatch / applyPatch", () => {
  it("stores only the bounding box of changes", () => {
    const before = flat(6, 6, 10, 10, 10);
    const after = before.slice();
    after[(2 * 6 + 3) * 4 + 3] = 0; // clear (3,2)
    after[(4 * 6 + 1) * 4] = 200; // recolour (1,4)
    const p = diffPatch(before, after, 6, 6)!;
    expect(p).not.toBeNull();
    expect(p.x).toBe(1);
    expect(p.y).toBe(2);
    expect(p.width).toBe(3); // x 1..3
    expect(p.height).toBe(3); // y 2..4
    expect(p.before.length).toBe(3 * 3 * 4);
  });

  it("returns null when nothing changed and rejects bad sizes", () => {
    const a = flat(4, 4, 5, 5, 5);
    expect(diffPatch(a, a.slice(), 4, 4)).toBeNull();
    expect(() => diffPatch(a, flat(3, 3), 4, 4)).toThrow(/width × height/);
  });

  it("round-trips: apply after, then undo with before", () => {
    const before = flat(4, 4, 30, 30, 30);
    const after = before.slice();
    after[(1 * 4 + 1) * 4 + 3] = 0;
    const p = diffPatch(before, after, 4, 4)!;
    const data = before.slice();
    applyPatch(data, 4, p, "after");
    expect(alphaAt(data, 4, 1, 1)).toBe(0);
    applyPatch(data, 4, p, "before");
    expect([...data]).toEqual([...before]);
    expect(() => applyPatch(data, 4, { ...p, before: new Uint8ClampedArray(3) }, "before")).toThrow(
      /payload/,
    );
  });
});

describe("history", () => {
  const makeEdit = (d: Uint8ClampedArray, x: number, y: number): Patch => {
    const before = d.slice();
    d[(y * 4 + x) * 4 + 3] = 0;
    return diffPatch(before, d, 4, 4)!;
  };

  it("undoes and redoes edits in order", () => {
    const data = flat(4, 4, 1, 2, 3);
    let h = createHistory();
    expect(canUndo(h)).toBe(false);
    expect(canRedo(h)).toBe(false);

    h = pushPatch(h, makeEdit(data, 0, 0));
    h = pushPatch(h, makeEdit(data, 1, 0));
    expect(canUndo(h)).toBe(true);

    const u1 = undoPatch(data, 4, h);
    expect(u1.changed).toBe(true);
    expect(alphaAt(data, 4, 1, 0)).toBe(255); // last edit reverted
    expect(alphaAt(data, 4, 0, 0)).toBe(0); // earlier edit still applied

    const r1 = redoPatch(data, 4, u1.history);
    expect(r1.changed).toBe(true);
    expect(alphaAt(data, 4, 1, 0)).toBe(0);
    expect(canRedo(r1.history)).toBe(false);
  });

  it("is a no-op on empty stacks", () => {
    const data = flat(4, 4);
    const h = createHistory();
    expect(undoPatch(data, 4, h).changed).toBe(false);
    expect(redoPatch(data, 4, h).changed).toBe(false);
    expect(undoPatch(data, 4, h).history).toBe(h);
  });

  it("clears the redo stack on a new edit and honours the limit", () => {
    const data = flat(4, 4);
    let h = createHistory(2);
    h = pushPatch(h, makeEdit(data, 0, 0));
    const undone = undoPatch(data, 4, h);
    expect(canRedo(undone.history)).toBe(true);

    // new edit after an undo → redo is discarded
    const afterNew = pushPatch(undone.history, makeEdit(data, 2, 2));
    expect(canRedo(afterNew)).toBe(false);

    // limit trims the oldest patch
    h = pushPatch(createHistory(2), makeEdit(data, 0, 0));
    h = pushPatch(h, makeEdit(data, 1, 0));
    h = pushPatch(h, makeEdit(data, 2, 0));
    expect(h.undo).toHaveLength(2);
    // null patches are ignored
    expect(pushPatch(h, null)).toBe(h);
  });
});

/* ----------------------------------------------------------------- erasing */

describe("stampEraser", () => {
  it("hard brush (hardness 1) clears a crisp circle", () => {
    const d = flat(5, 5, 9, 9, 9);
    stampEraser(d, 5, 5, 2, 2, 2, 1);
    expect(alphaAt(d, 5, 2, 2)).toBe(0); // centre
    expect(alphaAt(d, 5, 0, 2)).toBe(0); // rim (d = r)
    expect(alphaAt(d, 5, 4, 4)).toBe(255); // d = 2.83 > r → untouched
  });

  it("feathered brush fades alpha with distance", () => {
    const d = flat(5, 5, 9, 9, 9);
    stampEraser(d, 5, 5, 2, 2, 2, 0.5);
    expect(alphaAt(d, 5, 2, 2)).toBe(0); // inside solid core (d=0 ≤ 1)
    expect(alphaAt(d, 5, 3, 2)).toBe(0); // d=1 = core edge → still solid
    const diagonal = alphaAt(d, 5, 1, 1); // d=√2 ≈ 1.41 → partial
    expect(diagonal).toBeGreaterThan(0);
    expect(diagonal).toBeLessThan(255);
    expect(alphaAt(d, 5, 0, 0)).toBe(255); // outside radius → untouched
    expect(alphaAt(d, 5, 2, 4)).toBe(255); // on the rim → feather factor 0
  });

  it("radius 0 and out-of-image stamps are safe no-ops", () => {
    const d = flat(3, 3, 1, 1, 1);
    stampEraser(d, 3, 3, 1, 1, 0, 1);
    expect(alphaAt(d, 3, 1, 1)).toBe(255);
    stampEraser(d, 3, 3, 99, 99, 2, 1); // fully outside
    expect(alphaAt(d, 3, 1, 1)).toBe(255);
  });
});

describe("clearRectArea / clearEllipseArea", () => {
  it("clears only pixels inside the rectangle", () => {
    const d = flat(4, 4, 7, 7, 7);
    const n = clearRectArea(d, 4, 4, 1, 1, 2, 2);
    expect(n).toBe(4);
    expect(alphaAt(d, 4, 1, 1)).toBe(0);
    expect(alphaAt(d, 4, 2, 2)).toBe(0);
    expect(alphaAt(d, 4, 0, 0)).toBe(255);
    expect(alphaAt(d, 4, 3, 3)).toBe(255);
    // clipping: partially off-canvas rect
    const d2 = flat(4, 4, 7, 7, 7);
    clearRectArea(d2, 4, 4, -2, -2, 4, 4);
    expect(alphaAt(d2, 4, 0, 0)).toBe(0);
    expect(alphaAt(d2, 4, 2, 2)).toBe(255);
  });

  it("clears pixels inside the ellipse but not the corners", () => {
    const d = flat(5, 5, 7, 7, 7);
    const n = clearEllipseArea(d, 5, 5, 2, 2, 2, 2);
    expect(n).toBe(13); // (x-2)² + (y-2)² ≤ 4 → 13 of 25 pixels
    expect(alphaAt(d, 5, 2, 2)).toBe(0);
    expect(alphaAt(d, 5, 0, 2)).toBe(0); // on the rim
    expect(alphaAt(d, 5, 0, 0)).toBe(255); // corner outside
    expect(clearEllipseArea(d, 5, 5, 2, 2, 0, 5)).toBe(0); // degenerate
  });
});

describe("floodClear", () => {
  it("clears only the connected region matching the seed colour", () => {
    // left half red, right half blue
    const d = flat(4, 4);
    for (let y = 0; y < 4; y += 1) {
      for (let x = 0; x < 4; x += 1) {
        const i = (y * 4 + x) * 4;
        const red = x < 2;
        d[i] = red ? 255 : 0;
        d[i + 1] = 0;
        d[i + 2] = red ? 0 : 255;
      }
    }
    const n = floodClear(d, 4, 4, 0, 0, 5);
    expect(n).toBe(8); // left two columns
    expect(alphaAt(d, 4, 0, 0)).toBe(0);
    expect(alphaAt(d, 4, 1, 3)).toBe(0);
    expect(alphaAt(d, 4, 2, 0)).toBe(255); // blue side untouched
    expect(alphaAt(d, 4, 3, 3)).toBe(255);
  });

  it("respects tolerance against the seed colour", () => {
    const d = new Uint8ClampedArray(4 * 4 * 4); // full 4×4 RGBA, all transparent
    const colors = [255, 254, 250, 200];
    for (let x = 0; x < 4; x += 1) {
      const i = x * 4;
      d[i] = colors[x];
      d[i + 3] = 255;
    }
    // tolerance 10 → threshold ≈ 44 → Δ5 passes, Δ55 fails
    expect(floodClear(d, 4, 4, 0, 0, 10)).toBe(3);
    expect(alphaAt(d, 4, 0, 0)).toBe(0);
    expect(alphaAt(d, 4, 2, 0)).toBe(0);
    expect(alphaAt(d, 4, 3, 0)).toBe(255);
  });

  it("tolerance 0 removes exact matches only; out-of-bounds is a no-op", () => {
    const d = flat(2, 2, 100, 100, 100);
    d[(0 * 2 + 1) * 4] = 101; // one different pixel blocks the fill
    // (0,0), (0,1), (1,1) match exactly; (1,0) differs by 1 → blocked
    expect(floodClear(d, 2, 2, 0, 0, 0)).toBe(3);
    expect(alphaAt(d, 2, 1, 0)).toBe(255);
    expect(floodClear(d, 2, 2, 9, 9, 50)).toBe(0);
    // already-transparent seed → nothing to do
    const t = flat(2, 2, 5, 5, 5, 0);
    expect(floodClear(t, 2, 2, 0, 0, 100)).toBe(0);
  });
});

describe("interpolateLine", () => {
  it("walks a segment with inclusive endpoints", () => {
    expect(interpolateLine(0, 0, 10, 0, 5)).toEqual([
      { x: 0, y: 0 },
      { x: 5, y: 0 },
      { x: 10, y: 0 },
    ]);
    expect(interpolateLine(3, 3, 3, 3, 2)).toEqual([{ x: 3, y: 3 }]);
    expect(interpolateLine(0, 0, 3, 4, 10)).toHaveLength(2);
    expect(() => interpolateLine(0, 0, 1, 1, 0)).toThrow(/positive/);
  });
});

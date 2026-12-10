import { describe, it, expect } from "vitest";
import {
  splitName,
  expandPattern,
  sanitizeRenamePart,
  resolveConflicts,
  planRenames,
  type RenameMeta,
} from "../renamer";

const meta = (over: Partial<RenameMeta> = {}): RenameMeta => ({
  name: "holiday photo.JPG",
  lastModified: new Date(2026, 5, 14).getTime(), // 14 Jun 2026 local time
  size: 1536,
  ...over,
});

describe("splitName", () => {
  it("splits base and extension", () => {
    expect(splitName("a.mp4")).toEqual({ base: "a", ext: "mp4" });
    expect(splitName("archive.tar.gz")).toEqual({ base: "archive.tar", ext: "gz" });
    expect(splitName("noext")).toEqual({ base: "noext", ext: "" });
    expect(splitName(".hidden")).toEqual({ base: ".hidden", ext: "" });
    expect(splitName("dir/name.webm")).toEqual({ base: "name", ext: "webm" });
  });
});

describe("expandPattern", () => {
  it("expands the documented tokens", () => {
    const m = meta({ width: 1920, height: 1080, durationSec: 12.34 });
    expect(expandPattern("{name}_{index:000}", m, 7)).toBe("holiday photo_007");
    expect(expandPattern("{name}", m, 1)).toBe("holiday photo");
    expect(expandPattern("{date}", m, 1)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(expandPattern("{width}x{height}", m, 1)).toBe("1920x1080");
    expect(expandPattern("{duration}s", m, 1)).toBe("12.34s");
    expect(expandPattern("{type}", m, 1)).toBe("jpg");
    expect(expandPattern("{size}", m, 1)).toBe("1.5KB");
  });

  it("pads {index} to the width of the zero-run", () => {
    const m = meta();
    expect(expandPattern("{index}", m, 9)).toBe("9");
    expect(expandPattern("{index:0}", m, 9)).toBe("9");
    expect(expandPattern("{index:00}", m, 9)).toBe("09");
    expect(expandPattern("{index:0000}", m, 9)).toBe("0009");
    expect(expandPattern("{index:000}", m, 1234)).toBe("1234");
  });

  it("resolves unknown metadata honestly", () => {
    const m = meta();
    expect(expandPattern("{width}", m, 1)).toBe("0");
    expect(expandPattern("{duration}s", m, 1)).toBe("0s");
    expect(expandPattern("{nope}", m, 1)).toBe("{nope}"); // stays visible
  });

  it("does not mistake the format braces for tokens", () => {
    const m = meta();
    expect(expandPattern("pre_{name}_post", m, 1)).toBe("pre_holiday photo_post");
  });
});

describe("sanitizeRenamePart", () => {
  it("strips illegal characters and trims", () => {
    expect(sanitizeRenamePart('a<b>c:"d"|e?f*g')).toBe("a_b_c__d__e_f_g");
    expect(sanitizeRenamePart("  spaced   name  ")).toBe("spaced name");
    expect(sanitizeRenamePart("..dot")).toBe("dot");
    expect(sanitizeRenamePart("trail.")).toBe("trail");
    expect(sanitizeRenamePart("")).toBe("");
  });
});

describe("resolveConflicts", () => {
  it("appends a numeric suffix before the extension", () => {
    expect(resolveConflicts(["a.jpg", "b.jpg"])).toEqual(["a.jpg", "b.jpg"]);
    expect(resolveConflicts(["a.jpg", "a.jpg", "a.jpg"])).toEqual([
      "a.jpg",
      "a (1).jpg",
      "a (2).jpg",
    ]);
  });

  it("treats names case-insensitively", () => {
    expect(resolveConflicts(["Photo.jpg", "photo.jpg"])).toEqual([
      "Photo.jpg",
      "photo (1).jpg",
    ]);
  });

  it("keeps suffixes unique even when they already exist", () => {
    expect(resolveConflicts(["a.jpg", "a.jpg", "a (1).jpg"])).toEqual([
      "a.jpg",
      "a (1).jpg",
      "a (1) (1).jpg",
    ]);
  });

  it("handles names without extensions", () => {
    expect(resolveConflicts(["README", "README"])).toEqual(["README", "README (1)"]);
  });
});

describe("planRenames", () => {
  it("produces an old→new plan with the extension preserved", () => {
    const metas = [
      meta({ name: "IMG_001.JPG" }),
      meta({ name: "IMG_002.JPG" }),
      meta({ name: "clip.mp4", size: 5 * 1024 * 1024, durationSec: 3, width: 640, height: 360 }),
    ];
    const plan = planRenames(metas, "{name}_{index:000}", 1);
    expect(plan.map((p) => p.old)).toEqual(["IMG_001.JPG", "IMG_002.JPG", "clip.mp4"]);
    expect(plan[0].new).toBe("IMG_001_001.JPG");
    expect(plan[1].new).toBe("IMG_002_002.JPG");
    expect(plan[2].new).toBe("clip_003.mp4");
  });

  it("keeps the original extension when the pattern already ends with it", () => {
    const plan = planRenames([meta({ name: "song.mp3" })], "{name}.{type}", 1);
    expect(plan[0].new).toBe("song.mp3");
  });

  it("de-duplicates colliding results", () => {
    const metas = [meta({ name: "a.jpg" }), meta({ name: "b.jpg" })];
    const plan = planRenames(metas, "same", 1);
    expect(plan[0].new).toBe("same.jpg");
    expect(plan[1].new).toBe("same (1).jpg");
  });

  it("sanitises pattern output", () => {
    const plan = planRenames([meta({ name: "x.jpg" })], 'bad/{name}:<>?', 1);
    expect(plan[0].new).toBe("bad_x____.jpg");
  });
});

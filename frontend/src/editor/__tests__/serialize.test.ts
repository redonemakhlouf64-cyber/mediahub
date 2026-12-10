import { describe, expect, it } from "vitest";
import { addClip } from "../model/ops";
import { createClip, createProject } from "../model/defaults";
import { parseProjectFile, stringifyProjectFile } from "../model/serialize";
import type { MediaAsset } from "../model/types";

const ASSET: MediaAsset = {
  id: "a",
  name: "clip.mp4",
  kind: "video",
  mimeType: "video/mp4",
  duration: 4,
  width: 1280,
  height: 720,
  size: 1024,
  url: "",
};

describe("project file round-trip", () => {
  it("preserves crop masks through save + load", () => {
    let p = createProject();
    const clip = createClip({
      assetId: "a",
      crop: { x: 0.1, y: 0.2, w: 0.5, h: 0.4 },
    });
    p = addClip(p, p.tracks[0].id, clip);
    const { project } = parseProjectFile(stringifyProjectFile(p, [ASSET]));
    const round = project.tracks.flatMap((t) => t.clips).find((c) => c.id === clip.id);
    expect(round?.crop).toEqual({ x: 0.1, y: 0.2, w: 0.5, h: 0.4 });
  });

  it("rejects malformed crop values instead of trusting them", () => {
    let p = createProject();
    const clip = createClip({ assetId: "a" });
    p = addClip(p, p.tracks[0].id, clip);
    const raw = JSON.parse(stringifyProjectFile(p, [ASSET])) as {
      project: { tracks: { clips: { id: string; crop?: unknown }[] }[] };
    };
    const target = raw.project.tracks.flatMap((t) => t.clips).find((c) => c.id === clip.id)!;
    target.crop = { x: "bad", y: 0, w: 1, h: 1 };
    expect(() => parseProjectFile(JSON.stringify(raw))).toThrow(/crop\.x/);
  });
});

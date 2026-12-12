/**
 * Provider registry tests: detection for every source in the brief, the
 * truthful six-status vocabulary, and a lockstep check that the frontend
 * modules agree with the backend's provider modules (same ids, same
 * statuses) — so the two registries can never silently drift apart.
 */
import { describe, expect, it } from "vitest";
import { PROVIDERS, detectProvider, mergeRemoteStatuses } from "../providers";
import { PROVIDER_STATUSES } from "../types";

/**
 * Read the backend provider modules as raw text (Vite glob import — no node
 * builtins, keeps the browser-only tsconfig happy).
 */
const backendFiles = import.meta.glob(
  "../../../../backend/app/providers/*.py",
  { query: "?raw", import: "default", eager: true },
) as Record<string, string>;

function pySource(name: string): string {
  const hit = Object.entries(backendFiles).find(([path]) =>
    path.endsWith(`/${name}`),
  );
  if (!hit) throw new Error(`backend file not found: ${name}`);
  return hit[1];
}

/** Parse backend provider modules → (id, status) without importing Python. */
function parseBackendProviders(): Map<string, string> {
  const base = pySource("base.py");
  const constMap = new Map<string, string>();
  for (const m of base.matchAll(/STATUS_(\w+)\s*=\s*"(\w+)"/g)) {
    constMap.set(`STATUS_${m[1]}`, m[2]);
  }
  const skip = new Set(["base.py", "registry.py", "__init__.py"]);
  const statuses = new Map<string, string>();
  for (const [path, src] of Object.entries(backendFiles)) {
    const f = path.split("/").pop() ?? path;
    if (skip.has(f)) continue;
    const id = /^\s*id = "(\w+)"/m.exec(src)?.[1];
    const st = /^\s*status = (STATUS_\w+)/m.exec(src)?.[1];
    if (id && st) statuses.set(id, constMap.get(st) ?? "???");
  }
  return statuses;
}

describe("provider detection", () => {
  const cases: Array<[url: string, id: string]> = [
    ["https://www.youtube.com/watch?v=abc", "youtube"],
    ["https://youtu.be/abc", "youtube"],
    ["https://www.tiktok.com/@u/video/1", "tiktok"],
    ["https://vm.tiktok.com/xyz/", "tiktok"],
    ["https://www.instagram.com/reel/x/", "instagram"],
    ["https://fb.watch/xyz/", "facebook"],
    ["https://www.facebook.com/watch/?v=1", "facebook"],
    ["https://www.reddit.com/r/x/comments/1/y/", "reddit"],
    ["https://redd.it/abc", "reddit"],
    ["https://x.com/u/status/1", "x"],
    ["https://twitter.com/u/status/1", "x"],
    ["https://pin.it/abc", "pinterest"],
    ["https://www.pinterest.com/pin/1/", "pinterest"],
    ["https://vimeo.com/123", "vimeo"],
    ["https://www.dailymotion.com/video/x", "dailymotion"],
    ["https://dai.ly/x", "dailymotion"],
    ["https://www.twitch.tv/clip/x", "twitch"],
    ["https://soundcloud.com/u/track", "soundcloud"],
    ["https://www.tumblr.com/blog/post/1", "tumblr"],
    ["https://www.threads.net/@u/post/Cx", "threads"],
    ["https://www.linkedin.com/posts/x", "linkedin"],
    ["https://lnkd.in/abc", "linkedin"],
    ["https://archive.org/details/movies_sample", "archive"],
    ["https://archive.org/download/id/file.mp4", "archive"],
    ["https://cdn.example.com/media/clip.mp4", "direct"],
    ["https://cdn.example.com/song.mp3", "direct"],
  ];

  for (const [url, id] of cases) {
    it(`detects ${id} from ${url}`, () => {
      expect(detectProvider(url)?.id).toBe(id);
    });
  }

  it("rejects unknown, invalid and non-http URLs", () => {
    expect(detectProvider("https://example.com/page")).toBeNull();
    expect(detectProvider("not a url")).toBeNull();
    expect(detectProvider("ftp://files.example.com/a.mp4")).toBeNull();
    expect(detectProvider("")).toBeNull();
  });
});

describe("truthful statuses", () => {
  it("uses only the shared six-status vocabulary", () => {
    expect(PROVIDER_STATUSES).toHaveLength(6);
    for (const p of PROVIDERS) {
      expect(PROVIDER_STATUSES).toContain(p.status);
    }
  });

  it("covers all 16 brief sources with the honest static status", () => {
    expect(PROVIDERS).toHaveLength(16);
    expect(new Set(PROVIDERS.map((p) => p.id)).size).toBe(16);
    const byId = Object.fromEntries(PROVIDERS.map((p) => [p.id, p]));
    // conditional browser transfer (CORS) vs. genuinely working end-to-end
    expect(byId.direct.status).toBe("limited");
    expect(byId.archive.status).toBe("available");
    // never bypasses authentication / no permitted extractor exists
    expect(byId.linkedin.status).toBe("auth_required");
    expect(byId.threads.status).toBe("unsupported");
    // platform extractors honestly need the optional backend in this build
    for (const id of [
      "youtube",
      "tiktok",
      "instagram",
      "facebook",
      "reddit",
      "x",
      "pinterest",
      "vimeo",
      "dailymotion",
      "twitch",
      "soundcloud",
      "tumblr",
    ]) {
      expect(byId[id].status, id).toBe("backend_required");
    }
  });

  it("every provider carries a translated note key", () => {
    for (const p of PROVIDERS) {
      expect(p.noteKey).toBe(`dl.note.${p.id}`);
    }
  });
});

describe("backend lockstep", () => {
  it("frontend and backend provider modules agree on ids and statuses", () => {
    const backend = parseBackendProviders();
    expect(backend.size).toBe(16);
    for (const p of PROVIDERS) {
      expect(backend.get(p.id), `status mismatch for ${p.id}`).toBe(p.status);
    }
  });

  it("status vocabulary matches backend base.py exactly", () => {
    const base = pySource("base.py");
    const backendStatuses = new Set(
      [...base.matchAll(/STATUS_\w+\s*=\s*"(\w+)"/g)].map((m) => m[1]),
    );
    expect(backendStatuses).toEqual(new Set(PROVIDER_STATUSES));
  });
});

describe("backend status merge", () => {
  it("overrides static statuses with runtime truth and ignores unknown ids", () => {
    const merged = mergeRemoteStatuses(PROVIDERS, [
      { id: "youtube", status: "available" },
      { id: "nope", status: "limited" },
    ]);
    expect(merged.find((p) => p.id === "youtube")?.status).toBe("available");
    expect(merged.find((p) => p.id === "archive")?.status).toBe("available");
    expect(merged.find((p) => p.id === "linkedin")?.status).toBe(
      "auth_required",
    );
    // untouched providers keep their object identity (cheap re-render)
    const original = PROVIDERS.find((p) => p.id === "threads");
    expect(merged.find((p) => p.id === "threads")).toBe(original);
  });
});

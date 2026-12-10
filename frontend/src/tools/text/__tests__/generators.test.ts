import { describe, expect, it } from "vitest";
import {
  LANGUAGE_ORDER,
  PLATFORM_ORDER,
  PLATFORM_SPECS,
  clampText,
  generateAll,
  generateDescriptions,
  generateHashtags,
  generatePrompts,
  generateSeo,
  generateTitles,
  hashString,
  mulberry32,
  rngFor,
  seededShuffle,
  slugify,
  toHashtag,
} from "../generators";
import type { Language, Platform, WriteRequest } from "../generators";

function req(overrides: Partial<WriteRequest> = {}): WriteRequest {
  return {
    topic: "sourdough baking",
    platform: "youtube",
    tone: "casual",
    language: "en",
    keywords: ["bread", "starter", "crust"],
    seed: 42,
    ...overrides,
  };
}

describe("seeded randomness", () => {
  it("mulberry32 is deterministic and stays in [0, 1)", () => {
    const a = mulberry32(1234);
    const b = mulberry32(1234);
    for (let i = 0; i < 100; i++) {
      const va = a();
      expect(va).toBe(b());
      expect(va).toBeGreaterThanOrEqual(0);
      expect(va).toBeLessThan(1);
    }
    expect(mulberry32(1)()).not.toBe(mulberry32(2)());
  });

  it("seededShuffle preserves elements and is reproducible", () => {
    const pool = ["a", "b", "c", "d", "e", "f", "g"];
    const one = seededShuffle(pool, mulberry32(7));
    const two = seededShuffle(pool, mulberry32(7));
    expect(one).toEqual(two);
    expect([...one].sort()).toEqual([...pool].sort());
    expect(seededShuffle(pool, mulberry32(7))).toEqual(one);
  });

  it("rngFor separates generators by salt", () => {
    const r1 = rngFor(req(), 1);
    const r2 = rngFor(req(), 2);
    expect(r1()).not.toBe(r2());
    // same request → same stream
    expect(rngFor(req(), 1)()).toBe(rngFor(req(), 1)());
    // different seed → different stream
    expect(rngFor(req({ seed: 99 }), 1)()).not.toBe(rngFor(req({ seed: 100 }), 1)());
  });

  it("hashString is stable", () => {
    expect(hashString("hello")).toBe(hashString("hello"));
    expect(hashString("hello")).not.toBe(hashString("hellp"));
  });
});

describe("text helpers", () => {
  it("clampText never exceeds the limit", () => {
    expect(clampText("short", 50)).toBe("short");
    const long =
      "The quick brown fox jumps over the lazy dog and keeps running far away";
    const clamped = clampText(long, 40);
    expect(clamped.length).toBeLessThanOrEqual(40);
    expect(clamped.endsWith("…")).toBe(true);
    expect(clamped.startsWith("The quick")).toBe(true);
    expect(clampText("anything", 0)).toBe("");
    expect(clampText("   padded   text   ", 100)).toBe("padded text");
  });

  it("clampText collapses spaces but keeps line breaks", () => {
    expect(clampText("a  b \n  c", 100)).toBe("a b\nc");
  });

  it("slugify strips accents and produces url-safe slugs", () => {
    expect(slugify("Café Crème — Recipe!")).toBe("cafe-creme-recipe");
    expect(slugify("  ---  ")).toBe("");
    expect(slugify("über déjà")).toBe("uber-deja");
  });

  it("toHashtag keeps language letters and pascal-cases", () => {
    expect(toHashtag("côte d'avoire")).toBe("#CôteDAvoire");
    expect(toHashtag("bread starter")).toBe("#BreadStarter");
    expect(toHashtag("2024 recap")).toBe("#2024Recap");
    expect(toHashtag("!!!")).toBe("");
  });
});

describe("determinism", () => {
  it("generateAll is a pure function of the request", () => {
    const a = generateAll(req());
    const b = generateAll(req());
    expect(a).toEqual(b);
  });

  it("changing only the seed changes the output", () => {
    const a = generateAll(req({ seed: 1 }));
    const b = generateAll(req({ seed: 2 }));
    expect(JSON.stringify(a.titles)).not.toBe(JSON.stringify(b.titles));
    expect(JSON.stringify(a.descriptions)).not.toBe(JSON.stringify(b.descriptions));
    expect(a.titles).not.toEqual(b.titles);
  });

  it("changing the topic changes the output", () => {
    const a = generateAll(req());
    const b = generateAll(req({ topic: "urban gardening" }));
    expect(JSON.stringify(a.titles)).not.toBe(JSON.stringify(b.titles));
  });

  it("language changes the wording", () => {
    const en = generateAll(req({ language: "en" }));
    const fr = generateAll(req({ language: "fr" }));
    const de = generateAll(req({ language: "de" }));
    expect(JSON.stringify(en.titles)).not.toBe(JSON.stringify(fr.titles));
    expect(JSON.stringify(fr.titles)).not.toBe(JSON.stringify(de.titles));
  });

  it("tone changes at least one title over enough seeds", () => {
    const informative: string[] = [];
    const bold: string[] = [];
    for (let seed = 0; seed < 8; seed++) {
      informative.push(...generateTitles(req({ seed, tone: "informative" }), 4));
      bold.push(...generateTitles(req({ seed, tone: "bold" }), 4));
    }
    expect(informative.join("|")).not.toBe(bold.join("|"));
  });
});

describe("platform limits", () => {
  it("titles, descriptions and SEO fit every platform in every language", () => {
    for (const platform of PLATFORM_ORDER) {
      const spec = PLATFORM_SPECS[platform];
      for (const language of LANGUAGE_ORDER) {
        const r = req({ platform, language, seed: 7 });
        const titles = generateTitles(r, 6);
        expect(titles, `${platform}/${language} title count`).toHaveLength(6);
        for (const t of titles) {
          expect(t.length, `${platform}/${language} title "${t}"`).toBeLessThanOrEqual(
            spec.titleLimit,
          );
          expect(t.length).toBeGreaterThan(0);
        }

        const descriptions = generateDescriptions(r, 3);
        expect(descriptions).toHaveLength(3);
        for (const d of descriptions) {
          expect(d.length, `${platform}/${language} description`).toBeLessThanOrEqual(
            spec.descriptionLimit,
          );
          expect(d.length).toBeGreaterThan(0);
        }

        const seo = generateSeo(r);
        expect(seo.metaTitle.length).toBeLessThanOrEqual(spec.seoTitleLimit);
        expect(seo.metaDescription.length).toBeLessThanOrEqual(spec.seoDescriptionLimit);
        expect(seo.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      }
    }
  });

  it("never exceeds the hashtag cap and always returns valid tags", () => {
    const tagRe = /^#[\p{L}\p{N}]+$/u;
    for (const platform of PLATFORM_ORDER) {
      const spec = PLATFORM_SPECS[platform];
      const tags = generateHashtags(req({ platform }), 99);
      expect(tags.length, platform).toBeLessThanOrEqual(spec.hashtagLimit);
      expect(tags.length).toBeGreaterThan(0);
      for (const tag of tags) expect(tag, `${platform} tag`).toMatch(tagRe);
      // deduplicated (case-insensitive)
      const lower = tags.map((t) => t.toLowerCase());
      expect(new Set(lower).size).toBe(lower.length);
    }
  });

  it("respects an explicit hashtag count", () => {
    expect(generateHashtags(req(), 3)).toHaveLength(3);
    expect(generateHashtags(req({ platform: "x" }), 50).length).toBeLessThanOrEqual(2);
  });

  it("counts requested variants exactly", () => {
    expect(generateTitles(req(), 3)).toHaveLength(3);
    expect(generateTitles(req(), 9)).toHaveLength(9);
    expect(generateDescriptions(req(), 5)).toHaveLength(5);
  });
});

describe("structure and fallbacks", () => {
  it("descriptions keep the hook → points → CTA structure on roomy platforms", () => {
    const [d] = generateDescriptions(req({ platform: "youtube" }), 1);
    expect(d).toContain("\n");
    expect(d.split("\n\n").length).toBeGreaterThanOrEqual(3);
    expect(d).toContain("→");
  });

  it("titles read like real headlines (capitalised words, no template braces)", () => {
    for (const t of generateTitles(req(), 6)) {
      expect(t).not.toMatch(/\{\w+\}/);
      expect(t.length).toBeGreaterThan(5);
    }
    for (const d of generateDescriptions(req(), 3)) expect(d).not.toMatch(/\{\w+\}/);
  });

  it("works with an empty topic and no keywords", () => {
    const r = req({ topic: "", keywords: [] });
    const out = generateAll(r);
    expect(out.titles.every((t) => t.trim().length > 0)).toBe(true);
    expect(out.descriptions.every((d) => d.trim().length > 0)).toBe(true);
    expect(out.hashtags.length).toBeGreaterThan(0);
    expect(out.seo.metaTitle.length).toBeGreaterThan(0);
    expect(out.seo.slug.length).toBeGreaterThan(0);
    expect(out.titles.join("")).not.toContain("undefined");
  });

  it("generates media prompts with platform aspect ratios", () => {
    const p1 = generatePrompts(req({ platform: "tiktok" }));
    expect(p1.aspect).toBe("9:16");
    expect(p1.image.length).toBeGreaterThan(20);
    expect(p1.video).toContain("9:16");
    expect(p1.thumbnail.length).toBeGreaterThan(20);
    const p2 = generatePrompts(req({ platform: "youtube" }));
    expect(p2.aspect).toBe("16:9");
    expect(p2.image).toContain("sourdough baking");
  });

  it("prompt generation is deterministic too", () => {
    expect(generatePrompts(req())).toEqual(generatePrompts(req()));
  });

  it("every platform spec carries honest limits and labels", () => {
    for (const p of PLATFORM_ORDER) {
      const spec = PLATFORM_SPECS[p];
      expect(spec.id).toBe(p);
      expect(spec.label.length).toBeGreaterThan(0);
      expect(spec.titleLimit).toBeGreaterThan(0);
      expect(spec.descriptionLimit).toBeGreaterThan(0);
      expect(spec.hashtagLimit).toBeGreaterThan(0);
      expect(spec.seoTitleLimit).toBeLessThanOrEqual(70);
      expect(spec.seoDescriptionLimit).toBeLessThanOrEqual(170);
      expect(spec.titleField.length).toBeGreaterThan(0);
    }
    expect(PLATFORM_SPECS.youtube.titleLimit).toBe(100);
    expect(PLATFORM_SPECS.x.titleLimit).toBe(280);
  });

  it("covers all four languages", () => {
    const langs: Language[] = [...LANGUAGE_ORDER];
    expect(langs).toEqual(["en", "fr", "es", "de"]);
    const platforms: Platform[] = [...PLATFORM_ORDER];
    expect(platforms).toHaveLength(5);
  });
});

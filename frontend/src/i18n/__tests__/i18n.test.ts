/**
 * i18n contract tests — the dictionaries must stay in lockstep, translation
 * must be honest (no silent blanks), and switching to Arabic must flip the
 * document to RTL.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyDocumentLang,
  dictionaries,
  dirFor,
  getLang,
  setLang,
  subscribeLang,
  t,
  categoryKey,
  statusKey,
} from "../index";
import { CATEGORY_LABEL, STATUS_LABEL } from "../../lib/status";
import type { ImplementationStatus, ToolCategory } from "../../types";

beforeEach(() => {
  setLang("en");
  localStorage.clear();
});

afterEach(() => {
  setLang("en");
  localStorage.clear();
  // A reset-modules import may have applied RTL directly to the document.
  document.documentElement.lang = "en";
  document.documentElement.dir = "ltr";
});

describe("dictionaries", () => {
  it("has every English key in Arabic and vice versa", () => {
    const { en, ar } = dictionaries();
    const enKeys = Object.keys(en);
    const arKeys = Object.keys(ar);
    expect(enKeys.length).toBeGreaterThan(100);
    const missingInAr = enKeys.filter((k) => !(k in ar));
    const missingInEn = arKeys.filter((k) => !(k in en));
    expect(missingInAr).toEqual([]);
    expect(missingInEn).toEqual([]);
  });

  it("has no empty or whitespace-only values", () => {
    const { en, ar } = dictionaries();
    for (const [lang, table] of [
      ["en", en],
      ["ar", ar],
    ] as const) {
      for (const [key, value] of Object.entries(table)) {
        expect(value.trim(), `${lang}:${key}`).not.toBe("");
      }
    }
  });

  it("Arabic values are actually Arabic script (no English leftovers)", () => {
    const { ar } = dictionaries();
    const arabic = /[\u0600-\u06FF]/;
    for (const [key, value] of Object.entries(ar)) {
      expect(arabic.test(value), `ar:${key} = "${value}"`).toBe(true);
    }
  });

  it("maps every implementation status and category to a real key", () => {
    const { en } = dictionaries();
    for (const status of Object.keys(STATUS_LABEL) as ImplementationStatus[]) {
      expect(en, statusKey(status)).toHaveProperty(statusKey(status));
    }
    for (const cat of Object.keys(CATEGORY_LABEL) as ToolCategory[]) {
      expect(en, categoryKey(cat)).toHaveProperty(categoryKey(cat));
    }
  });
});

describe("t()", () => {
  it("translates in the current language", () => {
    expect(t("nav.home")).toBe("Home");
    setLang("ar");
    expect(t("nav.home")).toBe("الرئيسية");
  });

  it("returns the key itself for unknown keys (visible, not blank)", () => {
    expect(t("does.not.exist")).toBe("does.not.exist");
  });

  it("interpolates {placeholders}", () => {
    const { en, ar } = dictionaries();
    en["test.count"] = "Clip {n} of {total}";
    ar["test.count"] = "مقطع {n} من {total}";
    expect(t("test.count", { n: 2, total: 5 })).toBe("Clip 2 of 5");
    setLang("ar");
    expect(t("test.count", { n: 2, total: 5 })).toBe("مقطع 2 من 5");
    delete en["test.count"];
    delete ar["test.count"];
  });
});

describe("language switching", () => {
  it("flips <html lang> and <html dir> to RTL for Arabic", () => {
    expect(document.documentElement.dir).toBe("ltr");
    expect(dirFor("ar")).toBe("rtl");
    setLang("ar");
    expect(document.documentElement.lang).toBe("ar");
    expect(document.documentElement.dir).toBe("rtl");
    setLang("en");
    expect(document.documentElement.lang).toBe("en");
    expect(document.documentElement.dir).toBe("ltr");
  });

  it("persists the choice and restores it on reload", () => {
    setLang("ar");
    expect(localStorage.getItem("kaleido.v1.lang")).toBe("ar");
    expect(getLang()).toBe("ar");
  });

  it("notifies subscribers exactly once per change", () => {
    const spy = vi.fn();
    const unsub = subscribeLang(spy);
    setLang("ar");
    setLang("ar"); // no-op — same value
    setLang("en");
    expect(spy).toHaveBeenCalledTimes(2);
    unsub();
    setLang("ar");
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it("applyDocumentLang is idempotent and safe", () => {
    applyDocumentLang("ar");
    applyDocumentLang("ar");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("honors a ?lang= deep link over storage (fresh module load)", async () => {
    window.history.replaceState({}, "", "/?lang=ar");
    vi.resetModules();
    const fresh = await import("../index");
    expect(fresh.getLang()).toBe("ar");
    expect(document.documentElement.dir).toBe("rtl");
    expect(fresh.t("nav.home")).toBe("الرئيسية");
    // ...and the choice was persisted for subsequent visits.
    expect(localStorage.getItem("kaleido.v1.lang")).toBe("ar");
    window.history.replaceState({}, "", "/");
    vi.resetModules();
    await import("../index");
  });
});

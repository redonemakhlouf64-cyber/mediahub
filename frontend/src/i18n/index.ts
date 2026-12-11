/**
 * Kaleido i18n — English / Arabic with full RTL support.
 *
 * Flat dotted keys, both dictionaries kept in lockstep (a unit test fails if
 * a key exists in one language but not the other, or has an empty value).
 * `t()` falls back to English, then to the key itself — a missing key is
 * visible rather than silently blank.
 *
 * Switching language:
 *  - persists to localStorage (`kaleido.v1.lang`)
 *  - sets `<html lang>` and `<html dir>` (rtl for Arabic) so the whole
 *    document mirrors; CSS uses logical properties where it matters
 *  - notifies React via useSyncExternalStore (useT())
 *
 * Scope: shell, navigation, buttons, status/category labels, page heads,
 * video-editor chrome and the auto-edit wizard. Tool descriptions and long
 * content stay in their authored language.
 */

import { useSyncExternalStore } from "react";
import type { ImplementationStatus, ToolCategory } from "../types";

export type Lang = "en" | "ar";

export const LANGS: readonly Lang[] = ["en", "ar"];

const EN: Record<string, string> = {
  // ---- navigation
  "nav.studios": "Studios",
  "nav.ai": "AI",
  "nav.library": "Library",
  "nav.system": "System",
  "nav.home": "Home",
  "nav.dashboard": "Dashboard",
  "nav.video-editor": "Video Editor",
  "nav.image-studio": "Image Studio",
  "nav.audio-studio": "Audio Studio",
  "nav.design-studio": "Design Studio",
  "nav.subtitle-studio": "Subtitle Studio",
  "nav.downloader": "Downloader",
  "nav.ai-image": "AI Image",
  "nav.ai-video": "AI Video",
  "nav.ai-video-gen": "AI Video Gen",
  "nav.speech": "Speech",
  "nav.music": "Music & SFX",
  "nav.backgrounds": "Backgrounds",
  "nav.all-tools": "All Tools",
  "nav.favorites": "Favorites",
  "nav.queue": "Processing Queue",
  "nav.history": "History",
  "nav.projects": "My Projects",
  "nav.settings": "Settings",
  "nav.help": "Help & About",

  // ---- shell chrome
  "layout.search": "Search tools, actions, presets…",
  "layout.upload": "Upload",
  "layout.footer": "v0.1.0 · MIT licensed · processing stays on your device",
  "layout.open-nav": "Open navigation",
  "layout.close-nav": "Close navigation",
  "layout.open-search": "Open global search",
  "layout.theme-to-light": "Switch to light theme",
  "layout.theme-to-dark": "Switch to dark theme",
  "layout.language": "Switch language",
  "layout.brand": "Studio",
  "layout.go-to": "Go to",
  "layout.open": "Open",
  "layout.page": "Page",

  // ---- implementation status
  "status.implemented": "Implemented",
  "status.limits": "Implemented · limitations",
  "status.experimental": "Experimental",
  "status.gpu": "Requires GPU",
  "status.backend": "Requires backend",
  "status.blocked": "Blocked",
  "status.not-implemented": "Not implemented",

  // ---- tool categories
  "cat.video": "Video",
  "cat.image": "Image",
  "cat.audio": "Audio",
  "cat.ai": "AI",
  "cat.download": "Download",
  "cat.design": "Design",
  "cat.subtitle": "Subtitles",
  "cat.tools": "Utilities",

  // ---- common actions
  "common.save": "Save",
  "common.cancel": "Cancel",
  "common.close": "Close",
  "common.export": "Export",
  "common.import": "Import",
  "common.download": "Download",
  "common.delete": "Delete",
  "common.retry": "Retry",
  "common.apply": "Apply",
  "common.reset": "Reset",
  "common.back": "Back",
  "common.next": "Next",
  "common.start": "Start",
  "common.stop": "Stop",
  "common.play": "Play",
  "common.pause": "Pause",
  "common.add": "Add",
  "common.remove": "Remove",
  "common.copy": "Copy",
  "common.edit": "Edit",
  "common.loading": "Loading…",
  "common.search": "Search",
  "common.refresh": "Refresh",
  "common.confirm": "Confirm",

  // ---- page heads
  "page.home-title-a": "One studio for",
  "page.home-title-em": "video, image, audio",
  "page.home-title-b": "and the AI tools between them.",
  "page.home-sub":
    "Kaleido Studio is an all-in-one creative media platform: a real multi-track editor, local-first media processing, a downloader center, subtitle and design workspaces — with honest status on every tool and no fake buttons.",
  "page.home-upload": "Upload media",
  "page.home-open-editor": "Open Video Editor",
  "page.dashboard": "Dashboard",
  "page.queue": "Processing queue",
  "page.history": "History",
  "page.favorites": "Favorites",
  "page.projects": "My projects",
  "page.help": "Help & about",
  "page.tools": "All tools",
  "page.settings": "Settings",
  "tools.all-categories": "All categories",
  "tools.all-statuses": "All statuses",
  "common.open": "Open",
  "card.add-fav": "Add {name} to favorites",
  "card.remove-fav": "Remove {name} from favorites",
  "sec.upload": "Upload",
  "sec.favorites": "Favorite tools",
  "sec.featured-ai": "Featured AI tools",
  "sec.recent": "Recent projects",
  "sec.templates": "Templates",
  "sec.library": "Creative tools library",
  "sec.load-files": "Load files",
  "sec.status": "Implementation status",
  "sec.by-category": "Tools by category",
  "sec.sources": "Supported sources",
  "sec.files": "Files",
  "sec.tool-jobs": "Jobs for this tool",
  "sec.related": "Related tools",
  "sec.next": "What ships next for this workspace",
  "sec.queue": "Queue",
  "page.home-browse": "Browse all {n} tools",
  "page.home-workspaces": "Four workspaces, one consistent design language.",

  // ---- video editor chrome
  "ed.save": "Save",
  "ed.load": "Load",
  "ed.export": "Export",
  "ed.undo": "Undo",
  "ed.redo": "Redo",
  "ed.generate": "Generate My Video",
  "ed.preview": "Preview",
  "ed.media-library": "Media library",
  "ed.properties": "Properties",
  "ed.auto-hint":
    "Guided auto-edit: scene detection, pause removal, beat-synced cuts, transitions and titles — analysed locally, applied as an editable timeline you can adjust, regenerate or export.",

  // ---- auto-edit wizard
  "wiz.title": "Generate My Video",
  "wiz.step-preset": "Preset",
  "wiz.step-options": "Options",
  "wiz.step-analyzing": "Analyzing",
  "wiz.step-result": "Result",
  "wiz.back": "Back",
  "wiz.next": "Next",
  "wiz.analyze": "Analyze & generate",
  "wiz.regenerate": "Regenerate",
  "wiz.apply": "Accept & add to timeline",
  "wiz.cancel": "Cancel",
  "wiz.option-length": "Target length",
  "wiz.option-music": "Background music",
  "wiz.option-none": "None",
  "wiz.option-pauses": "Remove silent pauses",
  "wiz.option-beats": "Sync cuts to beats",
  "wiz.option-no-audio": "— no audio imported",
  "wiz.option-titles": "Add title cards",
};

const AR: Record<string, string> = {
  // ---- navigation
  "nav.studios": "الاستوديوهات",
  "nav.ai": "الذكاء الاصطناعي",
  "nav.library": "المكتبة",
  "nav.system": "النظام",
  "nav.home": "الرئيسية",
  "nav.dashboard": "لوحة التحكم",
  "nav.video-editor": "محرر الفيديو",
  "nav.image-studio": "استوديو الصور",
  "nav.audio-studio": "استوديو الصوت",
  "nav.design-studio": "استوديو التصميم",
  "nav.subtitle-studio": "استوديو الترجمة",
  "nav.downloader": "المُحمِّل",
  "nav.ai-image": "صورة ذكية",
  "nav.ai-video": "فيديو ذكي",
  "nav.ai-video-gen": "توليد الفيديو",
  "nav.speech": "الكلام",
  "nav.music": "موسيقى ومؤثرات",
  "nav.backgrounds": "الخلفيات",
  "nav.all-tools": "كل الأدوات",
  "nav.favorites": "المفضلة",
  "nav.queue": "قائمة المعالجة",
  "nav.history": "السجل",
  "nav.projects": "مشروعي",
  "nav.settings": "الإعدادات",
  "nav.help": "المساعدة والحقول",

  // ---- shell chrome
  "layout.search": "ابحث عن أدوات وإجراءات وإعدادات مسبقة…",
  "layout.upload": "رفع",
  "layout.footer": "الإصدار 0.1.0 · ترخيص MIT · تتم المعالجة على جهازك",
  "layout.open-nav": "فتح القائمة",
  "layout.close-nav": "إغلاق القائمة",
  "layout.open-search": "فتح البحث الشامل",
  "layout.theme-to-light": "التبديل إلى المظهر الفاتح",
  "layout.theme-to-dark": "التبديل إلى المظهر الداكن",
  "layout.language": "تغيير اللغة",
  "layout.brand": "استوديو",
  "layout.go-to": "اذهب إلى",
  "layout.open": "فتح",
  "layout.page": "صفحة",

  // ---- implementation status
  "status.implemented": "مُنفَّذ",
  "status.limits": "مُنفَّذ · بقيود",
  "status.experimental": "تجريبي",
  "status.gpu": "يتطلب معالج رسوم",
  "status.backend": "يتطلب الخادم",
  "status.blocked": "محظور",
  "status.not-implemented": "غير مُنفَّذ",

  // ---- tool categories
  "cat.video": "فيديو",
  "cat.image": "صورة",
  "cat.audio": "صوت",
  "cat.ai": "ذكاء اصطناعي",
  "cat.download": "تنزيل",
  "cat.design": "تصميم",
  "cat.subtitle": "ترجمة",
  "cat.tools": "أدوات مساعدة",

  // ---- common actions
  "common.save": "حفظ",
  "common.cancel": "إلغاء",
  "common.close": "إغلاق",
  "common.export": "تصدير",
  "common.import": "استيراد",
  "common.download": "تنزيل",
  "common.delete": "حذف",
  "common.retry": "إعادة المحاولة",
  "common.apply": "تطبيق",
  "common.reset": "إعادة تعيين",
  "common.back": "رجوع",
  "common.next": "التالي",
  "common.start": "بدء",
  "common.stop": "إيقاف",
  "common.play": "تشغيل",
  "common.pause": "إيقاف مؤقت",
  "common.add": "إضافة",
  "common.remove": "إزالة",
  "common.copy": "نسخ",
  "common.edit": "تحرير",
  "common.loading": "جارٍ التحميل…",
  "common.search": "بحث",
  "common.refresh": "تحديث",
  "common.confirm": "تأكيد",

  // ---- page heads
  "page.home-title-a": "استوديو واحد لـ",
  "page.home-title-em": "الفيديو والصورة والصوت",
  "page.home-title-b": "وأدوات الذكاء الاصطناعي بينها.",
  "page.home-sub":
    "كالييدو استوديو منصة إبداعية متكاملة: محرر متعدد المسارات حقيقي، معالجة للوسائط تتم محلياً، مركز تنزيل، ومساحات عمل للترجمة والتصميم — مع حالة صادقة لكل أداة وبلا أزرار وهمية.",
  "page.home-upload": "رفع وسائط",
  "page.home-open-editor": "فتح محرر الفيديو",
  "page.dashboard": "لوحة التحكم",
  "page.queue": "قائمة المعالجة",
  "page.history": "السجل",
  "page.favorites": "المفضلة",
  "page.projects": "مشروعي",
  "page.help": "المساعدة والحقول",
  "page.tools": "كل الأدوات",
  "page.settings": "الإعدادات",
  "tools.all-categories": "كل التصنيفات",
  "tools.all-statuses": "كل الحالات",
  "common.open": "فتح",
  "card.add-fav": "أضف {name} إلى المفضلة",
  "card.remove-fav": "أزل {name} من المفضلة",
  "sec.upload": "رفع",
  "sec.favorites": "الأدوات المفضلة",
  "sec.featured-ai": "أدوات ذكية مميزة",
  "sec.recent": "المشاريع الأخيرة",
  "sec.templates": "القوالب",
  "sec.library": "مكتبة الأدوات الإبداعية",
  "sec.load-files": "تحميل الملفات",
  "sec.status": "حالة التنفيذ",
  "sec.by-category": "الأدوات حسب التصنيف",
  "sec.sources": "المصادر المدعومة",
  "sec.files": "الملفات",
  "sec.tool-jobs": "مهام هذه الأداة",
  "sec.related": "أدوات ذات صلة",
  "sec.next": "ما القادم لمساحة العمل هذه",
  "sec.queue": "قائمة الانتظار",
  "page.home-browse": "تصفّح كل الأدوات ({n})",
  "page.home-workspaces": "أربع مساحات عمل، لغة تصميم واحدة متسقة.",

  // ---- video editor chrome
  "ed.save": "حفظ",
  "ed.load": "تحميل",
  "ed.export": "تصدير",
  "ed.undo": "تراجع",
  "ed.redo": "إعادة",
  "ed.generate": "ولّد الفيديو",
  "ed.preview": "معاينة",
  "ed.media-library": "مكتبة الوسائط",
  "ed.properties": "الخصائص",
  "ed.auto-hint":
    "تحرير تلقائي موجَّه: كشف المشاهد، إزالة الصمت، لقطات متزامنة مع الإيقاع، انتقالات وعنوانات — يُحلَّل محلياً ويُطبَّق كخط زمني قابل للتعديل أو إعادة التوليد أو التصدير.",

  // ---- auto-edit wizard
  "wiz.title": "ولّد الفيديو الخاص بي",
  "wiz.step-preset": "الإعداد المسبق",
  "wiz.step-options": "الخيارات",
  "wiz.step-analyzing": "التحليل",
  "wiz.step-result": "النتيجة",
  "wiz.back": "رجوع",
  "wiz.next": "التالي",
  "wiz.analyze": "تحليل وإنشاء",
  "wiz.regenerate": "إعادة التوليد",
  "wiz.apply": "قبول وإضافة إلى الخط الزمني",
  "wiz.cancel": "إلغاء",
  "wiz.option-length": "الطول المطلوب",
  "wiz.option-music": "موسيقى خلفية",
  "wiz.option-none": "بدون",
  "wiz.option-pauses": "إزالة الصمت",
  "wiz.option-beats": "مزامنة اللقطات مع الإيقاع",
  "wiz.option-no-audio": "— لا يوجد صوت مستورد",
  "wiz.option-titles": "إضافة بطاقات عنوان",
};

const DICT: Record<Lang, Record<string, string>> = { en: EN, ar: AR };

const STORAGE_KEY = "kaleido.v1.lang";

function readStoredLang(): Lang {
  try {
    // Deep link: /?lang=ar|en overrides storage — lets anyone (and our QA
    // screenshots) open the site directly in a given language.
    const fromUrl = new URLSearchParams(globalThis.location?.search ?? "").get("lang");
    if (fromUrl === "ar" || fromUrl === "en") {
      try {
        localStorage.setItem(STORAGE_KEY, fromUrl);
      } catch {
        /* private mode */
      }
      return fromUrl;
    }
  } catch {
    /* no location (SSR/tests) — fall through */
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw === "ar" ? "ar" : "en";
  } catch {
    return "en";
  }
}

let current: Lang = readStoredLang();
const listeners = new Set<() => void>();

/** Put lang/dir on <html> so CSS logical properties mirror the document. */
export function applyDocumentLang(lang: Lang): void {
  if (typeof document === "undefined") return;
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
}

export function getLang(): Lang {
  return current;
}

export function setLang(lang: Lang): void {
  if (lang === current) return;
  current = lang;
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    /* private mode — still switch for this session */
  }
  applyDocumentLang(lang);
  for (const l of listeners) l();
}

export function subscribeLang(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** Translate `key` with `{placeholder}` interpolation; honest fallbacks. */
export function t(key: string, vars?: Record<string, string | number>): string {
  const table = DICT[current];
  let text = table[key] ?? EN[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      text = text.split(`{${k}}`).join(String(v));
    }
  }
  return text;
}

/** Hook form — re-renders on language change. */
export function useT(): typeof t {
  useSyncExternalStore(subscribeLang, getLang, getLang);
  return t;
}

export function dirFor(lang: Lang): "rtl" | "ltr" {
  return lang === "ar" ? "rtl" : "ltr";
}

/** Dictionary key for an implementation status (see STATUS_CLASS in lib/status). */
const STATUS_KEYS: Record<ImplementationStatus, string> = {
  IMPLEMENTED: "status.implemented",
  IMPLEMENTED_WITH_LIMITATIONS: "status.limits",
  EXPERIMENTAL: "status.experimental",
  REQUIRES_GPU: "status.gpu",
  REQUIRES_BACKEND: "status.backend",
  BLOCKED: "status.blocked",
  NOT_IMPLEMENTED: "status.not-implemented",
};

export function statusKey(status: ImplementationStatus): string {
  return STATUS_KEYS[status];
}

/** Dictionary key for a tool category. */
export function categoryKey(category: ToolCategory): string {
  return `cat.${category}`;
}

/** Test/debug helper: both dictionaries side by side. */
export function dictionaries(): Record<Lang, Record<string, string>> {
  return DICT;
}

// Apply the persisted language on first import (browser + jsdom).
applyDocumentLang(current);

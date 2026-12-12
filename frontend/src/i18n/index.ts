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

  // ---- downloader center (six-step workflow)
  "dl.title": "Downloader Center",
  "dl.sub": "One honest workflow: paste a URL, detect the source, check real availability, choose a format, download — or see exactly why it cannot be processed.",
  "dl.steps-label": "Download steps",
  "dl.step1": "Paste URL",
  "dl.step2": "Detect source",
  "dl.step3": "Check availability",
  "dl.step4": "Media details",
  "dl.step5": "Choose quality",
  "dl.step6": "Download",
  "dl.input-label": "Media URL",
  "dl.placeholder": "https://… (video, audio or image link)",
  "dl.check": "Check availability",
  "dl.checking": "Checking source…",
  "dl.hint-empty": "Detection runs as you type — start with a full http(s) link from a known source or a direct media file URL.",
  "dl.err-url-title": "Unsupported URL",
  "dl.err-url": "No provider claims this URL. Paste a full http(s) link from a known source or a direct media file URL.",
  "dl.checked-local": "Checked locally — no backend connected.",
  "dl.checked-backend": "Checked against the connected backend.",
  "dl.fail-backend-title": "Backend required",
  "dl.fail-backend-detail": "This source is processed by the optional backend. Start it and connect it in Settings — this page will then check availability for real.",
  "dl.fail-resolve-title": "The source cannot be processed right now",
  "dl.fail-unsupported-title": "Unsupported source",
  "dl.fail-auth-title": "Authentication required",
  "dl.fail-temp-title": "Temporarily unavailable",
  "dl.fail-net-title": "Connection problem",
  "dl.fail-net": "Could not reach the backend. Check that it is running, then try again.",
  "dl.official": "Open the official service",
  "dl.connect-settings": "Open Settings",
  "dl.done": "Saved {name} ({size} MB)",
  "dl.downloading": "Downloading… {pct}%",
  "dl.err-failed": "Download failed.",
  "dl.err-cors": "The host blocked the browser fetch (CORS) — save the file directly from its page instead.",
  "dl.err-proxy": "This format must be transferred by the backend, and the backend transfer endpoint is not part of this build.",
  "dl.formats": "Available formats",
  "dl.formats-truncated": "showing the first {n} files",
  "dl.download": "Download selected",
  "dl.grid-sub": "Every source is an independent provider with a truthful status — one broken source cannot affect the others.",
  "dl.policy": "Extractors never bypass authentication, DRM, private accounts or anti-bot protections. A source that stops working is marked unavailable instead of silently failing.",
  "dl.policy-link": "Download policy",
  "dl.status.available": "Available",
  "dl.status.limited": "Limited support",
  "dl.status.backend_required": "Backend required",
  "dl.status.temp_unavailable": "Temporarily unavailable",
  "dl.status.unsupported": "Unsupported",
  "dl.status.auth_required": "Authentication required",
  "dl.note.direct": "Downloads in the browser with progress; hosts that block cross-origin reads (CORS) fail with a clear explanation.",
  "dl.note.archive": "Public archive items — file lists from archive.org's public API, files download directly in the browser.",
  "dl.note.youtube": "Public videos and audio need the optional extractor backend; private, age-gated and live content are never processed.",
  "dl.note.tiktok": "Public videos need the optional extractor backend; private and direct-message content is never processed.",
  "dl.note.instagram": "Public posts, reels and stories need the optional extractor backend; private accounts are never processed.",
  "dl.note.facebook": "Public videos need the optional extractor backend; friends-only posts and private groups are never processed.",
  "dl.note.reddit": "Public posts with hosted media need the optional extractor backend; private subreddits are never processed.",
  "dl.note.x": "Public posts need the optional extractor backend; X restricts unauthenticated access, so support stays limited.",
  "dl.note.pinterest": "Public image and video pins need the optional extractor backend; boards, stories and authenticated content are out of scope.",
  "dl.note.vimeo": "Public videos need the optional extractor backend; password-protected and private videos are never processed.",
  "dl.note.dailymotion": "Public videos need the optional extractor backend.",
  "dl.note.twitch": "Public VODs and clips need the optional extractor backend; subscriber-only streams are never processed.",
  "dl.note.soundcloud": "Public tracks need the optional extractor backend; private tracks are never processed.",
  "dl.note.tumblr": "Public posts need the optional extractor backend.",
  "dl.note.threads": "No reliable, permitted extractor exists for Threads in this build — open the official app instead.",
  "dl.note.linkedin": "LinkedIn content requires a logged-in session; this app never bypasses authentication — use LinkedIn's own save features.",
  // ---- home
  "home.pill-oss": "Open source · MIT",
  "home.pill-phase": "Phase 1 foundation",
  "home.studio-video-t": "Video Editor",
  "home.studio-video-d": "Multi-track timeline: trim, split, merge, text, transitions, export.",
  "home.studio-image-t": "Image Studio",
  "home.studio-image-d": "Convert, resize, compress, filter and annotate — fully local.",
  "home.studio-audio-t": "Audio Studio",
  "home.studio-audio-d": "Waveform editing, fades, normalization and export.",
  "home.studio-dl-t": "Downloader Center",
  "home.studio-dl-d": "Detect sources, inspect formats, download what you're entitled to.",
  "home.upload-sub": "Drag-and-drop, multi-file, validated by magic bytes. Files stay on your device.",
  "home.fav-sub": "Star any tool to pin it here.",
  "home.fav-all": "All favorites",
  "home.fav-empty": "No favorites yet — tap the ★ on a tool card to pin it here.",
  "home.ai-sub": "Model registry included. GPU tools state their requirements before running.",
  "home.recent-sub": "Stored locally in your browser.",
  "home.recent-all": "My Projects",
  "home.recent-empty": "No projects yet. Open a studio and start editing — sessions appear here automatically.",
  "home.templates-sub": "Open-license presets — typography, thumbnails and social layouts.",
  "home.tpl-caption": "Caption preset pack",
  "home.tpl-thumb": "Thumbnail layouts",
  "home.tpl-post": "Social post grids",
  "home.tpl-lower": "Lower thirds",
  "home.tpl-post-desc": "Grid-based post layouts with snap guides.",
  "home.tpl-desc": "Original presets with open-license fonts.",
  "home.library-sub": "Usable today: {usable} of {total} tools — every card shows its real implementation status.",
  "home.library-all": "Full catalog",
  "home.queue-sub": "Live progress, cancellation and retry.",
  "home.queue-open": "Open queue",
  "home.settings-name": "User settings",
  "home.settings-desc": "Theme, file-size limits, queue depth, backend endpoint and privacy controls.",
  "home.settings-open": "Open Settings",
  "home.onboard.title": "Welcome to Kaleido Studio",
  "home.onboard.1": "Every tool shows its real status — nothing is labelled working unless a real pipeline backs it.",
  "home.onboard.2": "Start in a studio: import media in the Video Editor, or paste a link in the Downloader Center.",
  "home.onboard.3": "Everything runs in your browser by default; the optional backend unlocks extractors and heavier jobs.",
  "home.onboard.dismiss": "Got it",
  // ---- help & about
  "help.intro": "Kaleido Studio is an open-source (MIT) creative media platform: video editing, image/audio processing, subtitles, design and downloader tools in one interface.",
  "help.honest-t": "Honest capability reporting",
  "help.honest-d": "Every tool carries one of seven statuses. Nothing is labelled complete unless a real pipeline backs it:",
  "help.honest-count": "Usable in this build: {usable} of {total} tools.",
  "help.shortcuts-t": "Keyboard shortcuts",
  "help.sc-search": "Global search",
  "help.sc-close": "Close dialog",
  "help.sc-upload": "Upload",
  "help.sc-upload-d": "Top bar Upload button",
  "help.arch-t": "Architecture at a glance",
  "help.arch-fe-t": "Frontend",
  "help.arch-fe-d": "React + Vite + TypeScript — static, deployable anywhere, no vendor lock-in.",
  "help.arch-pipes-t": "Browser pipelines",
  "help.arch-pipes-d": "Canvas/WebGL, Web Audio, WebCodecs, Web Workers, WASM.",
  "help.arch-be-t": "Optional backend",
  "help.arch-be-d": "Python + FastAPI + FFmpeg + queue for extractors, transcoding and model inference.",
  "help.arch-reg-t": "Providers & registry",
  "help.arch-reg-d": "Download sources and AI models are modular and independently disable-able.",
  "help.policy-t": "Download policy",
  "help.policy-d": "Only public content you are entitled to access. The app never bypasses authentication, DRM, private accounts or anti-bot protections, and never extracts undocumented internal streaming endpoints. A source that stops working is marked unavailable instead of pretending to succeed.",
  "help.start-t": "Getting started",
  "help.start-tools": "Tools catalog",
  "help.start-dash": "Dashboard",
  "help.start-settings": "Settings",
  "help.research-t": "Repository research",
  "help.research-d": "100+ open-source repositories were audited for license, security, dependencies and fitness before integration. See research/ and docs/REPOSITORY_RESEARCH.md in the repository for the full directory, license audit and rejected list.",

  // ---- dashboard
  "dash.sub": "Live status of your studio: tools, jobs, files and history — all measured, not estimated.",
  "dash.registered": "Registered tools",
  "dash.usable": "Usable today",
  "dash.jobs": "Active jobs",
  "dash.files": "Files loaded",
  "dash.history": "History entries",
  "dash.usable-now": "Usable now",
  // ---- settings
  "set.sub": "Preferences are stored locally. Nothing here is sent to a third party.",
  "set.appearance": "Appearance",
  "set.appearance-desc": "Dark is the default; light mode is fully supported.",
  "set.dark": "Dark",
  "set.light": "Light",
  "set.limits": "Processing limits",
  "set.limits-desc": "File-size cap and queue depth. Defaults protect against runaway jobs.",
  "set.max-size": "Max file size (MB)",
  "set.max-queue": "Max queue depth",
  "set.backend": "Optional processing backend",
  "set.backend-desc": "Point at your self-hosted Kaleido backend to unlock extractors, FFmpeg jobs and AI models. Leave empty for browser-only mode.",
  "set.test": "Test",
  "set.reachable": "Backend reachable",
  "set.not-reachable": "Not reachable",
  "set.browser-only": "Browser-only mode",
  "set.sys-check": "Run system check",
  "set.refresh-jobs": "Refresh jobs",
  "set.recent-jobs": "Recent backend jobs",
  "set.done": "Done",
  "set.cancelling": "Cancelling…",
  "set.models": "Model registry — availability detected on the backend host",
  "set.available": "available",
  "set.unavailable": "unavailable",
  "set.privacy": "Privacy",
  "set.privacy-1": "Files are processed locally and never uploaded without consent.",
  "set.privacy-2": "No analytics, no telemetry, no third-party trackers.",
  "set.privacy-3": "No API keys are embedded in this app.",
  "set.privacy-4": "Clearing site data removes projects, favorites and history.",
  "set.save": "Save settings",
  "set.saved": "Saved",
  // ---- queue & favorites
  "queue.sub": "Every job runs with live progress, cancellation, retry and a recorded outcome. Failed jobs never disappear silently.",
  "fav.sub": "Your pinned tools. Stored locally — clearing site data resets this list.",
  "fav.empty": "No favorites yet. Star tools in the catalog to pin them here ({n} available)."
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

  // ---- مركز التحميل (مسار عمل من ست خطوات)
  "dl.title": "مركز التحميل",
  "dl.sub": "مسار عمل صادق واحد: الصق الرابط، حدّد المصدر، افحص الإتاحة الفعلية، اختر الصيغة، ثم نزّل — أو اعرف بالضبط لماذا لا يمكن معالجة المصدر.",
  "dl.steps-label": "خطوات التحميل",
  "dl.step1": "الصق الرابط",
  "dl.step2": "تحديد المصدر",
  "dl.step3": "فحص الإتاحة",
  "dl.step4": "تفاصيل الوسائط",
  "dl.step5": "اختيار الجودة",
  "dl.step6": "التنزيل",
  "dl.input-label": "رابط الوسائط",
  "dl.placeholder": "https://… (رابط فيديو أو صوت أو صورة)",
  "dl.check": "فحص الإتاحة",
  "dl.checking": "جارٍ فحص المصدر…",
  "dl.hint-empty": "يتم التحديد أثناء الكتابة — ابدأ برابط http(s) كامل من مصدر معروف أو برابط ملف وسائط مباشر.",
  "dl.err-url-title": "رابط غير مدعوم",
  "dl.err-url": "لا يوجد مزوّد يقبل هذا الرابط. الصق رابط http(s) كامل من مصدر معروف أو رابط ملف وسائط مباشر.",
  "dl.checked-local": "تم الفحص محليًا — لا يوجد خادم مرتبط.",
  "dl.checked-backend": "تم الفحص عبر الخادم المرتبط.",
  "dl.fail-backend-title": "الخادم مطلوب",
  "dl.fail-backend-detail": "هذا المصدر تعالجه الخدمة الاختيارية. شغّله واربطه من الإعدادات — عندها ستتحقق هذه الصفحة من الإتاحة فعليًا.",
  "dl.fail-resolve-title": "لا يمكن معالجة المصدر حاليًا",
  "dl.fail-unsupported-title": "مصدر غير مدعوم",
  "dl.fail-auth-title": "يلزم تسجيل الدخول",
  "dl.fail-temp-title": "غير متاح مؤقتًا",
  "dl.fail-net-title": "مشكلة في الاتصال",
  "dl.fail-net": "تعذّر الوصول إلى الخادم. تأكد من تشغيله ثم أعد المحاولة.",
  "dl.official": "افتح الخدمة الرسمية",
  "dl.connect-settings": "افتح الإعدادات",
  "dl.done": "تم الحفظ {name} ({size} م.ب)",
  "dl.downloading": "جارٍ التنزيل… {pct}%",
  "dl.err-failed": "فشل التنزيل.",
  "dl.err-cors": "منع المضيف طلب المتصفح (CORS) — احفظ الملف مباشرة من صفحته بدلًا من ذلك.",
  "dl.err-proxy": "يجب أن ينقل الخادم هذه الصيغة، وواجهة النقل هذه ليست جزءًا من هذه النسخة.",
  "dl.formats": "الصيغ المتاحة",
  "dl.formats-truncated": "عرض أول {n} ملفات",
  "dl.download": "تنزيل المحدد",
  "dl.grid-sub": "كل مصدر مزوّد مستقل بحالة صادقة — عطل مصدر واحد لا يمسّ البقية.",
  "dl.policy": "لا تتجاوز أدوات الاستخراج تسجيل الدخول أو DRM أو الحسابات الخاصة أو حماية الروبوتات أبدًا. إذا توقّف مصدر عن العمل يُعلَّم غير متاح بدلًا من الفشل الصامت.",
  "dl.policy-link": "سياسة التحميل",
  "dl.status.available": "متاح",
  "dl.status.limited": "دعم محدود",
  "dl.status.backend_required": "الخادم مطلوب",
  "dl.status.temp_unavailable": "غير متاح مؤقتًا",
  "dl.status.unsupported": "غير مدعوم",
  "dl.status.auth_required": "يلزم تسجيل الدخول",
  "dl.note.direct": "ينزّل في المتصفح مع عرض التقدم؛ المضيف الذي يمنع القراءات عبر النطاقات (CORS) يفشل مع توضيح واضح.",
  "dl.note.archive": "عناصر أرشيف عامة — قوائم الملفات من واجهة archive.org العامة، والملفات تُنزَّل مباشرة في المتصفح.",
  "dl.note.youtube": "الفيديو والصوت العامان يحتاجان خادم الاستخراج الاختياري؛ المحتوى الخاص والمقيّد بالعمر والبث المباشر لا تتم معالجته أبدًا.",
  "dl.note.tiktok": "الفيديو العام يحتاج خادم الاستخراج الاختياري؛ المحتوى الخاص والرسائل المباشرة لا تتم معالجتها أبدًا.",
  "dl.note.instagram": "المنشورات والريلز والقصص العامة تحتاج خادم الاستخراج الاختياري؛ الحسابات الخاصة لا تتم معالجتها أبدًا.",
  "dl.note.facebook": "الفيديو العام يحتاج خادم الاستخراج الاختياري؛ منشورات الأصدقاء المغلقة والمجموعات الخاصة لا تتم معالجتها أبدًا.",
  "dl.note.reddit": "المنشورات العامة ذات الوسائط المضيفة تحتاج خادم الاستخراج الاختياري؛ المجتمعات الخاصة لا تتم معالجتها أبدًا.",
  "dl.note.x": "المنشورات العامة تحتاج خادم الاستخراج الاختياري؛ X يقيّد الوصول غير المصادَق عليه، لذا يبقى الدعم محدودًا.",
  "dl.note.pinterest": "دبابيس الصور والفيديو العامة تحتاج خادم الاستخراج الاختياري؛ اللوحات والقصص والمحتوى المصادَق عليه خارج النطاق.",
  "dl.note.vimeo": "الفيديو العام يحتاج خادم الاستخراج الاختياري؛ الفيديو المحمي بكلمة مرور والخاص لا تتم معالجته أبدًا.",
  "dl.note.dailymotion": "الفيديو العام يحتاج خادم الاستخراج الاختياري.",
  "dl.note.twitch": "البثوث والمقاطع العامة (VODs) تحتاج خادم الاستخراج الاختياري؛ البث للمشتركين فقط لا تتم معالجته أبدًا.",
  "dl.note.soundcloud": "المقطع الصوتي العام يحتاج خادم الاستخراج الاختياري؛ المقاطع الخاصة لا تتم معالجتها أبدًا.",
  "dl.note.tumblr": "المنشورات العامة تحتاج خادم الاستخراج الاختياري.",
  "dl.note.threads": "لا يوجد مستخرج موثوق ومسموح لـ Threads في هذه النسخة — افتح التطبيق الرسمي بدلًا منه.",
  "dl.note.linkedin": "محتوى LinkedIn يتطلب جلسة مسجّلة الدخول ولا يتجاوز هذا التطبيق المصادقة أبدًا — استخدم ميزة الحفظ الرسمية في LinkedIn.",
  // ---- الرئيسية
  "home.pill-oss": "مفتوح المصدر · MIT",
  "home.pill-phase": "أساس المرحلة 1",
  "home.studio-video-t": "محرر الفيديو",
  "home.studio-video-d": "خط زمني متعدد المسارات: قص، تقسيم، دمج، نص، انتقالات، تصدير.",
  "home.studio-image-t": "استوديو الصور",
  "home.studio-image-d": "تحويل، تغيير حجم، ضغط، تصفية وتعليق — محليًا بالكامل.",
  "home.studio-audio-t": "استوديو الصوت",
  "home.studio-audio-d": "تحرير الموجة الصوتية، التلاشي، التطبيع والتصدير.",
  "home.studio-dl-t": "مركز التحميل",
  "home.studio-dl-d": "اكتشف المصادر، افحص الصيغ، ونزّل ما يحق لك.",
  "home.upload-sub": "اسحب وأفلت، ملفات متعددة، تُتحقق منها بالبايتات السحرية. الملفات تبقى على جهازك.",
  "home.fav-sub": "ضع نجمة على أي أداة لتثبيتها هنا.",
  "home.fav-all": "كل المفضلة",
  "home.fav-empty": "لا مفضلات بعد — اضغط ★ على بطاقة أداة لتثبيتها هنا.",
  "home.ai-sub": "سجل النماذج مرفق. أدوات GPU تصرّح بمتطلباتها قبل التشغيل.",
  "home.recent-sub": "تُخزَّن محليًا في متصفحك.",
  "home.recent-all": "مشاريعي",
  "home.recent-empty": "لا مشاريع بعد. افتح استوديو وابدأ التحرير — تظهر الجلسات هنا تلقائيًا.",
  "home.templates-sub": "قوالب برخصة مفتوحة — طباعة، مصغّرات وشبكات اجتماعية.",
  "home.tpl-caption": "حزمة بطاقات التعليق",
  "home.tpl-thumb": "تصاميم المصغّرات",
  "home.tpl-post": "شبكات المنشورات الاجتماعية",
  "home.tpl-lower": "الشريط السفلي",
  "home.tpl-post-desc": "تصاميم منشورات شبكاتية مع أدلة محاذاة.",
  "home.tpl-desc": "قوالب أصلية بخطوط برخصة مفتوحة.",
  "home.library-sub": "القابلة للاستخدام اليوم: {usable} من {total} أداة — وكل بطاقة تعرض حالة تنفيذها الحقيقية.",
  "home.library-all": "الفهرس الكامل",
  "home.queue-sub": "تقدم مباشر، إلغاء وإعادة محاولة.",
  "home.queue-open": "فتح قائمة الانتظار",
  "home.settings-name": "إعدادات المستخدم",
  "home.settings-desc": "المظهر، حدود حجم الملف، عمق قائمة الانتظار، نقطة الخادم وضوابط الخصوصية.",
  "home.settings-open": "فتح الإعدادات",
  "home.onboard.title": "مرحبًا بك في Kaleido Studio",
  "home.onboard.1": "كل أداة تعرض حالتها الحقيقية — لا يُسمَّى شيء عاملًا ما لم تقف خلفه عملية فعلية.",
  "home.onboard.2": "ابدأ في استوديو: استورد وسائط في محرر الفيديو، أو الصق رابطًا في مركز التحميل.",
  "home.onboard.3": "كل شيء يعمل في متصفحك افتراضيًا؛ الخادم الاختياري يفعّل المستخرجات والمهام الأثقل.",
  "home.onboard.dismiss": "فهمت",
  // ---- المساعدة وحول
  "help.intro": "Kaleido Studio منصة إبداعية مفتوحة المصدر (MIT): تحرير فيديو، معالجة الصور والصوت، الترجمة، التصميم وأدوات التحميل في واجهة واحدة.",
  "help.honest-t": "تقارير قدرات صادقة",
  "help.honest-d": "كل أداة تحمل واحدة من سبع حالات. لا يُسمَّى شيء مكتملًا ما لم تقف خلفه عملية حقيقية:",
  "help.honest-count": "القابلة للاستخدام في هذه النسخة: {usable} من {total} أداة.",
  "help.shortcuts-t": "اختصارات لوحة المفاتيح",
  "help.sc-search": "البحث الشامل",
  "help.sc-close": "إغلاق الحوار",
  "help.sc-upload": "رفع ملف",
  "help.sc-upload-d": "زر الرفع في الشريط العلوي",
  "help.arch-t": "البنية في لمحة",
  "help.arch-fe-t": "الواجهة الأمامية",
  "help.arch-fe-d": "React + Vite + TypeScript — ثابتة، قابلة للنشر في أي مكان، بلا تبعية لمزوّد.",
  "help.arch-pipes-t": "خطوط المعالجة في المتصفح",
  "help.arch-pipes-d": "Canvas/WebGL وWeb Audio وWebCodecs وWeb Workers وWASM.",
  "help.arch-be-t": "الخادم الاختياري",
  "help.arch-be-d": "Python + FastAPI + FFmpeg وقائمة انتظار للاستخراج والتحويل واستدلال النماذج.",
  "help.arch-reg-t": "المزوّدات والسجل",
  "help.arch-reg-d": "مصادر التحميل ونماذج الذكاء الاصطناعي معيارية وقابلة للتعطيل بشكل مستقل.",
  "help.policy-t": "سياسة التحميل",
  "help.policy-d": "المحتوى العام فقط الذي يحق لك الوصول إليه. لا يتجاوز التطبيق تسجيل الدخول أو DRM أو الحسابات الخاصة أو حماية الروبوتات، ولا يستخرج نقاط بث داخلية غير موثقة أبدًا. المصدر الذي يتوقف عن العمل يُعلَّم غير متاح بدلًا من الانتحال النجاح.",
  "help.start-t": "البدء",
  "help.start-tools": "فهرس الأدوات",
  "help.start-dash": "لوحة التحكم",
  "help.start-settings": "الإعدادات",
  "help.research-t": "أبحاث المستودعات",
  "help.research-d": "دُرّس أكثر من 100 مستودع مفتوح المصدر من حيث الرخصة والأمان والاعتمادات والملاءمة قبل الدمج. راجع research/ وdocs/REPOSITORY_RESEARCH.md في المستودع للفهرس الكامل وتدقيق الرخصة والقائمة المرفوضة.",

  // ---- لوحة التحكم
  "dash.sub": "الحالة المباشرة لاستوديوك: الأدوات والمهام والملفات والسجل — كلها مقاسة لا مقدَّرة.",
  "dash.registered": "الأدوات المسجَّلة",
  "dash.usable": "القابلة للاستخدام اليوم",
  "dash.jobs": "المهام النشطة",
  "dash.files": "الملفات المحمَّلة",
  "dash.history": "مدخلات السجل",
  "dash.usable-now": "يعمل الآن",
  // ---- الإعدادات
  "set.sub": "تُخزَّن التفضيلات محليًا. لا يُرسَل أي شيء هنا إلى طرف ثالث.",
  "set.appearance": "المظهر",
  "set.appearance-desc": "الوضع الداكن هو الافتراضي؛ والوضع الفاتح مدعوم بالكامل.",
  "set.dark": "داكن",
  "set.light": "فاتح",
  "set.limits": "حدود المعالجة",
  "set.limits-desc": "حد لحجم الملف وعمق قائمة الانتظار. القيم الافتراضية تحمي من المهام الانفلاتية.",
  "set.max-size": "أقصى حجم ملف (م.ب)",
  "set.max-queue": "أقصى عمق لقائمة الانتظار",
  "set.backend": "خادم المعالجة الاختياري",
  "set.backend-desc": "وجّهه إلى خادم Kaleido المستضاف ذاتيًا لتفعيل المستخرجات ومهام FFmpeg ونماذج الذكاء الاصطناعي. اتركه فارغًا لوضع المتصفح فقط.",
  "set.test": "اختبار",
  "set.reachable": "الخادم متاح",
  "set.not-reachable": "غير متاح",
  "set.browser-only": "وضع المتصفح فقط",
  "set.sys-check": "تشغيل فحص النظام",
  "set.refresh-jobs": "تحديث المهام",
  "set.recent-jobs": "المهام الأخيرة في الخادم",
  "set.done": "اكتمل",
  "set.cancelling": "جارٍ الإلغاء…",
  "set.models": "سجل النماذج — الإتاحة تُكتشف على مضيف الخادم",
  "set.available": "متاح",
  "set.unavailable": "غير متاح",
  "set.privacy": "الخصوصية",
  "set.privacy-1": "تُعالَج الملفات محليًا ولا تُرفع أبدًا دون موافقتك.",
  "set.privacy-2": "لا تحليلات ولا تلمترات ولا متتبِّعات من أطراف ثالثة.",
  "set.privacy-3": "لا مفاتيح API مضمَّنة في هذا التطبيق.",
  "set.privacy-4": "مسح بيانات الموقع يزيل المشاريع والمفضلة والسجل.",
  "set.save": "حفظ الإعدادات",
  "set.saved": "تم الحفظ",
  // ---- قائمة الانتظار والمفضلة
  "queue.sub": "كل مهمة تعمل بتقدم مباشر وإلغاء وإعادة محاولة ونتيجة مسجَّلة. المهام الفاشلة لا تختفي بصمت.",
  "fav.sub": "أدواتك المثبَّتة. تُخزَّن محليًا — مسح بيانات الموقع يعيد ضبط هذه القائمة.",
  "fav.empty": "لا مفضلات بعد. ضع نجمة على الأدوات في الفهرس لتثبيتها هنا ({n} متاحة)."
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

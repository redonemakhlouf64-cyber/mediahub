/**
 * Rule-based offline writing assistant.
 *
 * Every generator here is a pure, deterministic function of
 * `(topic, platform, tone, language, keywords, seed)` — variation pools
 * picked through a seeded PRNG, no network, no model. Same seed, same
 * output. The UI states plainly that this is a template-based composer.
 */

/* ------------------------------ public types ----------------------------- */

export type Platform = "youtube" | "instagram" | "tiktok" | "x" | "blog";
export type Tone = "informative" | "casual" | "bold" | "professional" | "playful";
export type Language = "en" | "fr" | "es" | "de";

export interface PlatformSpec {
  id: Platform;
  label: string;
  /** Limit for generated titles/hooks, in characters. */
  titleLimit: number;
  /** What the title field means on this platform. */
  titleField: string;
  descriptionLimit: number;
  hashtagLimit: number;
  seoTitleLimit: number;
  seoDescriptionLimit: number;
  /** Honest caveat shown next to the counters. */
  note?: string;
}

export interface WriteRequest {
  topic: string;
  platform: Platform;
  tone: Tone;
  language: Language;
  keywords: string[];
  seed: number;
}

export interface PromptSet {
  image: string;
  video: string;
  thumbnail: string;
  aspect: string;
}

export interface SeoBundle {
  metaTitle: string;
  metaDescription: string;
  slug: string;
}

export interface GeneratedBundle {
  titles: string[];
  descriptions: string[];
  hashtags: string[];
  prompts: PromptSet;
  seo: SeoBundle;
}

/* --------------------------------- specs --------------------------------- */

/**
 * Limits taken from each platform's own documentation where published
 * (YouTube title 100 / description 5,000; Instagram caption 2,200 and 30
 * hashtags per the Graph API; TikTok caption 2,200 UTF-16 units per the
 * Content Posting API; X 280). Blog values are editorial conventions.
 */
export const PLATFORM_SPECS: Record<Platform, PlatformSpec> = {
  youtube: {
    id: "youtube",
    label: "YouTube",
    titleLimit: 100,
    titleField: "Video title",
    descriptionLimit: 5000,
    hashtagLimit: 15,
    seoTitleLimit: 60,
    seoDescriptionLimit: 160,
  },
  instagram: {
    id: "instagram",
    label: "Instagram",
    titleLimit: 150,
    titleField: "First line (hook)",
    descriptionLimit: 2200,
    hashtagLimit: 30,
    seoTitleLimit: 60,
    seoDescriptionLimit: 160,
    note: "Caption 2,200 chars / 30 hashtags per the Graph API; Instagram's help page now suggests 5 hashtags.",
  },
  tiktok: {
    id: "tiktok",
    label: "TikTok",
    titleLimit: 150,
    titleField: "First line (hook)",
    descriptionLimit: 2200,
    hashtagLimit: 5,
    seoTitleLimit: 60,
    seoDescriptionLimit: 160,
    note: "2,200-char caption per the Content Posting API (UTF-16). TikTok publishes no hashtag cap — we use 5.",
  },
  x: {
    id: "x",
    label: "X",
    titleLimit: 280,
    titleField: "Post",
    descriptionLimit: 280,
    hashtagLimit: 2,
    seoTitleLimit: 60,
    seoDescriptionLimit: 160,
  },
  blog: {
    id: "blog",
    label: "Blog",
    titleLimit: 70,
    titleField: "Headline",
    descriptionLimit: 1000,
    hashtagLimit: 5,
    seoTitleLimit: 60,
    seoDescriptionLimit: 160,
  },
};

export const PLATFORM_ORDER: readonly Platform[] = [
  "youtube",
  "instagram",
  "tiktok",
  "x",
  "blog",
] as const;

export const TONE_ORDER: readonly Tone[] = [
  "informative",
  "casual",
  "bold",
  "professional",
  "playful",
] as const;

export const LANGUAGE_ORDER: readonly Language[] = ["en", "fr", "es", "de"] as const;

export const TONE_LABELS: Record<Tone, string> = {
  informative: "Informative",
  casual: "Casual",
  bold: "Bold",
  professional: "Professional",
  playful: "Playful",
};

export const LANGUAGE_LABELS: Record<Language, string> = {
  en: "English",
  fr: "Français",
  es: "Español",
  de: "Deutsch",
};

/* ---------------------------------- RNG ---------------------------------- */

/** Mulberry32 — small, fast, deterministic PRNG. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** FNV-1a string hash (32-bit). */
export function hashString(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/** Stable per-request RNG; `salt` keeps generators independent of each other. */
export function rngFor(req: WriteRequest, salt: number): () => number {
  const mixed =
    ((req.seed >>> 0) ^ hashString(req.topic) ^ Math.imul(salt, 0x9e3779b9)) >>> 0;
  return mulberry32(mixed);
}

export function seededShuffle<T>(arr: readonly T[], rng: () => number): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

function pick<T>(arr: readonly T[], rng: () => number): T {
  if (arr.length === 0) throw new Error("pick() from empty pool");
  return arr[Math.min(arr.length - 1, Math.floor(rng() * arr.length))];
}

function pickN<T>(arr: readonly T[], n: number, rng: () => number): T[] {
  return seededShuffle(arr, rng).slice(0, Math.max(0, Math.min(n, arr.length)));
}

/* -------------------------------- helpers -------------------------------- */

/** Trim to `limit` characters on a word boundary, appending an ellipsis.
 *  Blank lines (paragraph breaks) are preserved. */
export function clampText(text: string, limit: number): string {
  if (limit <= 0) return "";
  const clean = text
    .replace(/[ \t]+/g, " ")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (clean.length <= limit) return clean;
  const cut = clean.slice(0, Math.max(1, limit - 1));
  const lastBreak = Math.max(cut.lastIndexOf(" "), cut.lastIndexOf("\n"));
  const base =
    lastBreak > Math.floor(limit * 0.4) ? cut.slice(0, lastBreak).trimEnd() : cut.trimEnd();
  const body = base.slice(0, Math.max(1, limit - 1));
  return `${body}…`.slice(0, limit);
}

export function slugify(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
}

/** "#Côte d'avoire" → "#CôteDAvoire"; keeps letters of any language. */
export function toHashtag(raw: string): string {
  const parts = raw
    .normalize("NFC")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  if (parts.length === 0) return "";
  const tag = parts
    .map((w) => w.charAt(0).toLocaleUpperCase() + w.slice(1))
    .join("");
  return `#${tag}`;
}

function fill(pattern: string, vars: Record<string, string>): string {
  return pattern.replace(/\{(\w+)\}/g, (m, key: string) => vars[key] ?? m);
}

function topicOf(req: WriteRequest): string {
  return req.topic.trim() || BANKS[req.language].topicFallback;
}

function keywordOf(req: WriteRequest): string {
  const first = req.keywords.map((k) => k.trim()).find(Boolean);
  return first ?? topicOf(req);
}

/* --------------------------------- banks --------------------------------- */

interface Bank {
  topicFallback: string;
  titlePatterns: string[];
  benefits: string[];
  pains: string[];
  hooks: string[];
  points: string[];
  ctas: Record<Platform, string>;
  seoTitles: string[];
  seoDescriptions: string[];
  toneOpeners: Record<Tone, string[]>;
}

const BANKS: Record<Language, Bank> = {
  en: {
    topicFallback: "your topic",
    titlePatterns: [
      "How {topic} Can {benefit}",
      "{n} {topic} Tips That Actually {benefit}",
      "{topic}: What Nobody Tells You",
      "Why {topic} Is Easier Than You Think",
      "I Tried {topic} for {n} Days — Here's What Happened",
      "{topic} Explained in {n} Minutes",
      "Stop {pain} — {topic} Fixes It",
      "{topic} for Beginners: {benefit}",
      "Is {topic} Worth It?",
      "The {topic} Playbook for {benefit}",
      "{topic} vs Guessing: {benefit}",
      "Your First {n} Days of {topic}",
    ],
    benefits: [
      "Save Time",
      "Grow Faster",
      "Look Professional",
      "Work Smarter",
      "Get Better Results",
    ],
    pains: ["Wasting Time", "Guesswork", "Endless Revisions", "Slow Progress"],
    hooks: [
      "{topic} doesn't have to be complicated.",
      "Here's the honest truth about {topic}.",
      "If {keyword} is on your list, start here.",
      "We break {topic} down into simple, repeatable steps.",
      "{benefit} starts with one small change to {topic}.",
    ],
    points: [
      "→ {benefit} with a simple {topic} routine",
      "→ A {topic} workflow you can reuse every time",
      "→ {keyword} habits that hold up in the real world",
      "→ The {topic} mistakes worth avoiding early",
      "→ What {keyword} actually changes about {topic}",
    ],
    ctas: {
      youtube: "Like this video and subscribe for more {topic} breakdowns.",
      instagram: "Save this post and share it with someone who needs it.",
      tiktok: "Follow for part 2 — more {topic} coming.",
      x: "Follow for more threads like this.",
      blog: "Bookmark this guide and subscribe for the next {topic} post.",
    },
    seoTitles: [
      "{topic} — {benefit} Guide",
      "{topic}: {benefit} in {n} Steps",
      "{keyword} and {topic}: A Practical Guide",
    ],
    seoDescriptions: [
      "A practical guide to {topic}: what works, what to avoid, and how {keyword} fits in.",
      "Learn {topic} step by step — simple moves, real examples, {keyword} tips that {benefit}.",
      "Everything you need to start with {topic}, explained clearly with {keyword} in mind.",
    ],
    toneOpeners: {
      informative: ["Straight to the point:"],
      casual: ["Real talk:"],
      bold: ["Stop scrolling —"],
      professional: ["A practical guide:"],
      playful: ["Okay, hear me out:"],
    },
  },

  fr: {
    topicFallback: "votre sujet",
    titlePatterns: [
      "Comment {topic} peut vous aider à {benefit}",
      "{n} conseils {topic} pour {benefit}",
      "{topic} : ce que personne ne vous dit",
      "Pourquoi {topic} est plus simple que prévu",
      "J'ai testé {topic} pendant {n} jours — voici ce qui a changé",
      "{topic} expliqué en {n} minutes",
      "{topic} met fin à {pain}",
      "{topic} pour débuter : {benefit}",
      "{topic} en vaut-il la peine ?",
      "Le guide {topic} pour {benefit}",
      "{topic} ou rien ? {benefit} en pratique",
      "Vos {n} premiers jours de {topic}",
    ],
    benefits: [
      "gagner du temps",
      "aller plus vite",
      "progresser",
      "travailler mieux",
      "obtenir de meilleurs résultats",
    ],
    pains: ["la perte de temps", "les hésitations", "les révisions sans fin", "les progrès lents"],
    hooks: [
      "{topic} n'a pas besoin d'être compliqué.",
      "La vérité sur {topic}, sans détour.",
      "Si {keyword} est sur votre liste, commencez ici.",
      "Nous décomposons {topic} en étapes simples.",
      "{benefit} commence par un petit changement dans {topic}.",
    ],
    points: [
      "→ {benefit} avec une routine {topic} simple",
      "→ Un workflow {topic} réutilisable à chaque fois",
      "→ Des réflexes {keyword} qui tiennent dans la vraie vie",
      "→ Les erreurs {topic} à éviter dès le départ",
      "→ Ce que {keyword} change vraiment dans {topic}",
    ],
    ctas: {
      youtube: "Likez cette vidéo et abonnez-vous pour plus de {topic}.",
      instagram: "Enregistrez ce post et partagez-le à quelqu'un qui en a besoin.",
      tiktok: "Suivez pour la partie 2 — encore du {topic} au programme.",
      x: "Suivez pour d'autres fils comme celui-ci.",
      blog: "Ajoutez ce guide en favori et abonnez-vous au prochain article sur {topic}.",
    },
    seoTitles: [
      "{topic} — Guide pour {benefit}",
      "{topic} : {benefit} en {n} étapes",
      "{keyword} et {topic} : le guide pratique",
    ],
    seoDescriptions: [
      "Un guide pratique de {topic} : ce qui marche, ce qu'il faut éviter et le rôle de {keyword}.",
      "Apprenez {topic} pas à pas — des étapes simples, des exemples réels, des astuces {keyword}.",
      "Tout ce qu'il faut pour commencer avec {topic}, expliqué clairement, avec {keyword} en tête.",
    ],
    toneOpeners: {
      informative: ["L'essentiel :"],
      casual: ["Sans filtre :"],
      bold: ["Arrêtez tout —"],
      professional: ["Un guide pratique :"],
      playful: ["Bon, on en parle :"],
    },
  },

  es: {
    topicFallback: "tu tema",
    titlePatterns: [
      "Cómo {topic} puede ayudarte a {benefit}",
      "{n} consejos de {topic} para {benefit}",
      "{topic}: lo que nadie te cuenta",
      "Por qué {topic} es más sencillo de lo que crees",
      "Probé {topic} durante {n} días — esto es lo que pasó",
      "{topic} explicado en {n} minutos",
      "Deja de {pain} — {topic} lo arregla",
      "{topic} para principiantes: {benefit}",
      "¿Vale la pena {topic}?",
      "La guía de {topic} para {benefit}",
      "{topic} o nada: {benefit} en la práctica",
      "Tus primeros {n} días de {topic}",
    ],
    benefits: [
      "ahorrar tiempo",
      "avanzar más rápido",
      "mejorar rápido",
      "trabajar mejor",
      "obtener mejores resultados",
    ],
    pains: ["perder el tiempo", "dudar sin parar", "revisar sin fin", "ir demasiado lento"],
    hooks: [
      "{topic} no tiene por qué ser complicado.",
      "La verdad sobre {topic}, sin rodeos.",
      "Si {keyword} está en tu lista, empieza por aquí.",
      "Desglosamos {topic} en pasos sencillos.",
      "{benefit} empieza con un pequeño cambio en {topic}.",
    ],
    points: [
      "→ {benefit} con una rutina {topic} sencilla",
      "→ Un flujo de trabajo {topic} reutilizable",
      "→ Hábitos {keyword} que funcionan en el mundo real",
      "→ Errores de {topic} que conviene evitar pronto",
      "→ Lo que {keyword} cambia de verdad en {topic}",
    ],
    ctas: {
      youtube: "Dale me gusta y suscríbete para más sobre {topic}.",
      instagram: "Guarda este post y compártelo con quien lo necesite.",
      tiktok: "Sigue para la parte 2 — más {topic} en camino.",
      x: "Sigue para más hilos como este.",
      blog: "Guarda esta guía y suscríbete al próximo artículo sobre {topic}.",
    },
    seoTitles: [
      "{topic} — Guía para {benefit}",
      "{topic}: {benefit} en {n} pasos",
      "{keyword} y {topic}: guía práctica",
    ],
    seoDescriptions: [
      "Una guía práctica de {topic}: qué funciona, qué evitar y cómo encaja {keyword}.",
      "Aprende {topic} paso a paso: sencillo, con ejemplos reales y trucos de {keyword}.",
      "Todo lo que necesitas para empezar con {topic}, explicado con claridad y {keyword} presente.",
    ],
    toneOpeners: {
      informative: ["Lo esencial:"],
      casual: ["Sin rodeos:"],
      bold: ["Atención —"],
      professional: ["Una guía práctica:"],
      playful: ["A ver, te cuento:"],
    },
  },

  de: {
    topicFallback: "dein Thema",
    titlePatterns: [
      "So erreichst du mit {topic} {benefit}",
      "{n} Tipps für {topic}: {benefit}",
      "{topic}: Was dir niemand erzählt",
      "Warum {topic} einfacher ist als gedacht",
      "Ich habe {topic} {n} Tage getestet — das ist das Ergebnis",
      "{topic} in {n} Minuten erklärt",
      "{topic} beendet das {pain}",
      "{topic} für Anfänger: {benefit}",
      "Lohnt sich {topic}?",
      "Das {topic}-Playbook für {benefit}",
      "{topic} statt Rätselraten: {benefit}",
      "Deine ersten {n} Tage mit {topic}",
    ],
    benefits: [
      "mehr Erfolg in weniger Zeit",
      "schnelleren Fortschritt",
      "bessere Ergebnisse",
      "weniger Aufwand",
    ],
    pains: [
      "die Zeitverschwendung",
      "das Rätselraten",
      "die endlose Überarbeitung",
      "das zu langsame Vorankommen",
    ],
    hooks: [
      "{topic} muss nicht kompliziert sein.",
      "Die Wahrheit über {topic}, ohne Umwege.",
      "Wenn {keyword} auf deiner Liste steht, starte hier.",
      "Wir zerlegen {topic} in einfache Schritte.",
      "{benefit} beginnt mit einer kleinen Änderung bei {topic}.",
    ],
    points: [
      "→ {benefit} mit einer einfachen {topic}-Routine",
      "→ Ein {topic}-Ablauf, den du jederzeit nutzt",
      "→ {keyword}-Gewohnheiten, die im Alltag halten",
      "→ {topic}-Fehler, die du früh vermeiden solltest",
      "→ Was {keyword} bei {topic} wirklich verändert",
    ],
    ctas: {
      youtube: "Gib ein Like und abonnere für mehr {topic}-Inhalte.",
      instagram: "Speichere diesen Beitrag und teile ihn mit jemandem, der ihn braucht.",
      tiktok: "Folge für Teil 2 — mehr zu {topic} folgt.",
      x: "Folge für mehr Threads wie diesen.",
      blog: "Merke dir diesen Leitfaden und abonniere den nächsten {topic}-Beitrag.",
    },
    seoTitles: [
      "{topic} — Leitfaden für {benefit}",
      "{topic}: {benefit} in {n} Schritten",
      "{keyword} und {topic}: ein praktischer Leitfaden",
    ],
    seoDescriptions: [
      "Ein praktischer Leitfaden zu {topic}: was funktioniert, was du vermeiden solltest und wie {keyword} hilft.",
      "Lerne {topic} Schritt für Schritt — einfach erklärt, mit echten Beispielen und {keyword}-Tipps.",
      "Alles, um mit {topic} zu starten — klar erklärt und mit Blick auf {keyword}.",
    ],
    toneOpeners: {
      informative: ["Kurz und klar:"],
      casual: ["Ehrlich gesagt:"],
      bold: ["Aufpassen —"],
      professional: ["Ein praktischer Leitfaden:"],
      playful: ["Mal so:"],
    },
  },
};

const PLATFORM_EXTRAS: Record<Platform, string[]> = {
  youtube: ["howto", "tips", "tutorial"],
  instagram: ["instagood", "trending", "explore"],
  tiktok: ["fyp", "foryou", "viral"],
  x: ["thread", "tips"],
  blog: ["blogging", "guide", "howto"],
};

const PROMPT_STYLES = [
  "editorial photography",
  "3D render",
  "flat vector illustration",
  "cinematic still",
] as const;

const PROMPT_LIGHTING = [
  "soft window light",
  "golden hour light",
  "studio rim light",
  "moody low-key lighting",
] as const;

const PROMPT_COMPOSITION = [
  "centered subject",
  "wide establishing shot",
  "close-up detail",
  "top-down flat lay",
] as const;

const PROMPT_MOODS = [
  "calm and focused",
  "energetic and upbeat",
  "mysterious and atmospheric",
  "clean and minimal",
] as const;

const ASPECT_BY_PLATFORM: Record<Platform, string> = {
  youtube: "16:9",
  instagram: "4:5",
  tiktok: "9:16",
  x: "1:1",
  blog: "16:9",
};

/* ------------------------------- generators ------------------------------ */

export function generateTitles(req: WriteRequest, count = 6): string[] {
  const bank = BANKS[req.language];
  const spec = PLATFORM_SPECS[req.platform];
  const rng = rngFor(req, 1);
  const topic = topicOf(req);
  const keyword = keywordOf(req);
  const out: string[] = [];
  const seen = new Set<string>();

  let guard = 0;
  while (out.length < count && guard < count * 20) {
    guard++;
    let title = fill(pick(bank.titlePatterns, rng), {
      topic,
      keyword,
      n: String(pick([3, 5, 7, 10, 12], rng)),
      benefit: pick(bank.benefits, rng),
      pain: pick(bank.pains, rng),
    });
    if (rng() < 0.3) {
      title = `${fill(pick(bank.toneOpeners[req.tone], rng), { topic })} ${title}`;
    }
    title = clampText(title, spec.titleLimit);
    if (seen.has(title)) continue;
    seen.add(title);
    out.push(title);
  }
  // Pool exhausted — pad with numbered variants (number first so clamping
  // can never make them collide).
  while (out.length < count) {
    out.push(clampText(`(${out.length + 1}) ${topic}`, spec.titleLimit));
  }
  return out;
}

export function generateDescriptions(req: WriteRequest, count = 3): string[] {
  const bank = BANKS[req.language];
  const spec = PLATFORM_SPECS[req.platform];
  const rng = rngFor(req, 2);
  const topic = topicOf(req);
  const keyword = keywordOf(req);
  const out: string[] = [];
  const seen = new Set<string>();

  let guard = 0;
  while (out.length < count && guard < count * 20) {
    guard++;
    const hook = fill(pick(bank.hooks, rng), {
      topic,
      keyword,
      benefit: pick(bank.benefits, rng),
    });
    const nPoints = 2 + Math.floor(rng() * 3); // 2–4
    const points = pickN(bank.points, nPoints, rng).map((pt) =>
      fill(pt, { topic, keyword, benefit: pick(bank.benefits, rng) }),
    );
    const cta = fill(bank.ctas[req.platform], { topic, keyword });
    const desc = clampText(`${hook}\n\n${points.join("\n")}\n\n${cta}`, spec.descriptionLimit);
    if (seen.has(desc)) continue;
    seen.add(desc);
    out.push(desc);
  }
  while (out.length < count) {
    const hook = fill(pick(bank.hooks, rng), { topic, keyword });
    out.push(
      clampText(`${hook}\n\n${fill(bank.ctas[req.platform], { topic, keyword })}`, spec.descriptionLimit),
    );
  }
  return out;
}

export function generateHashtags(req: WriteRequest, count?: number): string[] {
  const spec = PLATFORM_SPECS[req.platform];
  const rng = rngFor(req, 3);
  const wanted = Math.min(count ?? Math.min(spec.hashtagLimit, 8), spec.hashtagLimit);

  const pool: string[] = [];
  const seen = new Set<string>();
  const add = (raw: string) => {
    const tag = toHashtag(raw);
    if (tag.length > 1 && !seen.has(tag.toLowerCase())) {
      seen.add(tag.toLowerCase());
      pool.push(tag);
    }
  };

  req.keywords.forEach((k) => add(k));
  add(topicOf(req));
  PLATFORM_EXTRAS[req.platform].forEach(add);

  return seededShuffle(pool, rng).slice(0, Math.max(0, wanted));
}

/**
 * Image/video prompt presets. Prompts stay in English — that is the
 * working convention for image and video models regardless of the UI
 * language; the subject comes from your topic/keywords.
 */
export function generatePrompts(req: WriteRequest): PromptSet {
  const rng = rngFor(req, 4);
  const topic = topicOf(req);
  const style = pick(PROMPT_STYLES, rng);
  const light = pick(PROMPT_LIGHTING, rng);
  const comp = pick(PROMPT_COMPOSITION, rng);
  const mood = pick(PROMPT_MOODS, rng);
  const aspect = ASPECT_BY_PLATFORM[req.platform];

  return {
    image: `“${topic}” — ${style}, ${light}, ${comp}, rich detail, no text, no watermark`,
    video: `Slow dolly-in on ${topic}, ${mood}, ${light}, shallow depth of field, ${style}, ${aspect}`,
    thumbnail: `Bold thumbnail: ${topic} as the clear subject, high contrast, ${comp}, clean background, ${aspect}, room for a short title`,
    aspect,
  };
}

export function generateSeo(req: WriteRequest): SeoBundle {
  const bank = BANKS[req.language];
  const spec = PLATFORM_SPECS[req.platform];
  const rng = rngFor(req, 5);
  const topic = topicOf(req);
  const keyword = keywordOf(req);

  const metaTitle = clampText(
    fill(pick(bank.seoTitles, rng), { topic, keyword, benefit: pick(bank.benefits, rng) }),
    spec.seoTitleLimit,
  );
  const metaDescription = clampText(
    fill(pick(bank.seoDescriptions, rng), { topic, keyword, benefit: pick(bank.benefits, rng) }),
    spec.seoDescriptionLimit,
  );
  const slug =
    slugify([req.topic, req.keywords[0] ?? ""].filter(Boolean).join(" ")) || "topic";

  return { metaTitle, metaDescription, slug };
}

export function generateAll(req: WriteRequest): GeneratedBundle {
  return {
    titles: generateTitles(req),
    descriptions: generateDescriptions(req),
    hashtags: generateHashtags(req),
    prompts: generatePrompts(req),
    seo: generateSeo(req),
  };
}

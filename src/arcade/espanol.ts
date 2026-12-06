// Spanish (6 December 2026, the owner's request): the « Espagnol » section, built like the Japanese one. The words and
// their levels (A1 to C2) come from the Instituto Cervantes' Plan Curricular (src/data/es-vocab.json, built by
// scripts/build-es-vocab.mjs); their French is written by AI. All in French: the section, the meanings and the games.
import data from "../data/es-vocab.json";
import { dayNumber } from "../lib/date";
import { hashString, mulberry32, shuffle } from "../lib/rng";

/** A Spanish word: as written, its French, its level, its theme (the PCIC's notion) and its gender (a noun). */
export interface EsEntry {
  id: string;
  text: string;
  meaning: string;
  level: string;
  /** "e5" (Alimentación), "g4" (time)…: the PCIC's notion it's listed under. */
  theme: string;
  /** m, f, mf (both), mpl, fpl; nothing for a word that isn't a noun. */
  gender: string;
}

export type EsKind = "vocab" | "theme" | "review" | "custom";
export interface EsDeck {
  /** "a1-vocab", "theme-e5", "review", "custom": its best's key, after "es:". */
  id: string;
  level: string;
  kind: EsKind;
  label: string;
  icon?: string;
  entries: EsEntry[];
}

export const ES_SOURCE = data.source;
/** The CEFR's levels, as the French version of the framework names them. */
export const ES_LEVEL_NAME: Record<string, string> = {
  A1: "Découverte",
  A2: "Survie",
  B1: "Seuil",
  B2: "Avancé",
  C1: "Autonome",
  C2: "Maîtrise",
};

/** The PCIC's notions, each a theme deck: its twenty « nociones específicas » and its seven « nociones generales ». */
export const ES_THEME_INFO: Record<string, { title: string; icon: string }> = {
  e1: { title: "Le corps", icon: "🧍" },
  e2: { title: "Caractère et sentiments", icon: "💭" },
  e3: { title: "Identité", icon: "🪪" },
  e4: { title: "Famille et relations", icon: "👪" },
  e5: { title: "Alimentation", icon: "🥘" },
  e6: { title: "École et études", icon: "🎓" },
  e7: { title: "Travail", icon: "💼" },
  e8: { title: "Loisirs", icon: "⚽" },
  e9: { title: "Médias et communication", icon: "📰" },
  e10: { title: "Logement", icon: "🏠" },
  e11: { title: "Services", icon: "🏦" },
  e12: { title: "Achats et magasins", icon: "🛍️" },
  e13: { title: "Santé et hygiène", icon: "🩺" },
  e14: { title: "Voyages et transports", icon: "✈️" },
  e15: { title: "Économie et industrie", icon: "🏭" },
  e16: { title: "Sciences et techniques", icon: "🔬" },
  e17: { title: "Politique et société", icon: "🏛️" },
  e18: { title: "Arts", icon: "🎨" },
  e19: { title: "Religion et philosophie", icon: "🕊️" },
  e20: { title: "Géographie et nature", icon: "🌍" },
  g1: { title: "Exister, être là", icon: "✨" },
  g2: { title: "Nombres et quantités", icon: "🔢" },
  g3: { title: "Lieux et directions", icon: "🧭" },
  g4: { title: "Le temps (jours, mois, heures)", icon: "⏰" },
  g5: { title: "Couleurs, formes et matières", icon: "🌈" },
  g6: { title: "Bon, mauvais : juger", icon: "⚖️" },
  g7: { title: "Penser et dire", icon: "💬" },
};

type Raw = [string, string, string, string];
const ALL: EsEntry[] = data.levels.flatMap((l) =>
  (l.words as Raw[]).map(([text, meaning, theme, gender]) => ({
    id: `es:${text}`,
    text,
    meaning,
    level: l.level,
    theme,
    gender,
  })),
);

/** A1 to C2, each with its words (a level not translated yet is left out). */
export const ES_LEVELS = data.levels
  .filter((l) => l.words.length)
  .map((l) => ({
    level: l.level,
    deck: {
      id: `${l.level.toLowerCase()}-vocab`,
      level: l.level,
      kind: "vocab" as const,
      label: `${l.level} · Vocabulaire`,
      entries: ALL.filter((e) => e.level === l.level),
    } satisfies EsDeck,
  }));

/** Every theme, every level: the PCIC's notions. */
export const ES_THEMES: EsDeck[] = Object.entries(ES_THEME_INFO)
  .map(([id, t]) => ({
    id: `theme-${id}`,
    level: "All",
    kind: "theme" as const,
    label: t.title,
    icon: t.icon,
    entries: ALL.filter((e) => e.theme === id),
  }))
  .filter((d) => d.entries.length >= 8);

export const ES_DECKS: EsDeck[] = [
  ...ES_LEVELS.map((l) => l.deck),
  ...ES_THEMES,
];
const BY_ID = new Map(ALL.map((e) => [e.id, e]));
export const esEntry = (id: string) => BY_ID.get(id);
export const esDeck = (id: string) => ES_DECKS.find((d) => d.id === id);
export const ES_WORDS = ALL;

/** The review deck: the words kept (missed ones go in by themselves). */
export const esReviewDeck = (ids: string[]): EsDeck => ({
  id: "review",
  level: "All",
  kind: "review",
  label: "Révision",
  icon: "🔁",
  entries: ids.flatMap((id) => esEntry(id) ?? []),
});
/** « Ton paquet »: the levels and themes picked, mixed. */
export function esCustomDeck(picks: string[]): EsDeck | undefined {
  const levels = picks.filter((p) => /^[ABC][12]$/.test(p));
  const themes = picks.filter((p) => p in ES_THEME_INFO);
  const entries = ALL.filter(
    (e) =>
      (!levels.length || levels.includes(e.level)) &&
      (!themes.length || themes.includes(e.theme)),
  );
  return levels.length || themes.length
    ? {
        id: "custom",
        level: "All",
        kind: "custom",
        label: "Ton paquet",
        icon: "🎛",
        entries,
      }
    : undefined;
}

// ── How a word is shown: with its article ──

/** Feminine nouns starting with a stressed a take « el » (el agua, el hambre). */
const EL_FEMININE = new Set([
  "agua",
  "águila",
  "alma",
  "arma",
  "área",
  "aula",
  "ave",
  "hambre",
  "hacha",
  "hada",
  "ala",
  "ancla",
  "arpa",
  "alga",
  "ama de casa",
  "asa",
  "haba",
  "ascua",
  "aura",
  "acta",
  "alta",
  "asma",
  "aya",
  "habla",
]);
export function article(e: Pick<EsEntry, "text" | "gender">): string {
  switch (e.gender) {
    case "m":
      return "el";
    case "f":
      return EL_FEMININE.has(e.text) ? "el" : "la";
    case "mf":
      return "el/la";
    case "mpl":
      return "los";
    case "fpl":
      return "las";
    default:
      return "";
  }
}
/** « el ojo », « las gafas », « alto ». */
export const withArticle = (e: Pick<EsEntry, "text" | "gender">) =>
  article(e) ? `${article(e)} ${e.text}` : e.text;
/** What the gender says, in French: « nom masculin »… */
export const GENDER_NAME: Record<string, string> = {
  m: "nom masculin",
  f: "nom féminin",
  mf: "nom masculin ou féminin",
  mpl: "nom masculin pluriel",
  fpl: "nom féminin pluriel",
};

/** The first few senses only. */
export const shortMeaning = (m: string, senses = 3) =>
  m
    .split(/\s*;\s*/)
    .flatMap((s) => s.split(/,\s*(?![^()]*\))/))
    .slice(0, senses)
    .join(", ");

// ── The quiz: a Spanish word and its French from four, or the other way ──

export type EsAsk = "meaning" | "spanish";
export interface EsQuestion {
  entry: EsEntry;
  ask: EsAsk;
  options: string[];
  answer: string;
}
const shown = (e: EsEntry, ask: EsAsk) =>
  ask === "meaning" ? shortMeaning(e.meaning) : withArticle(e);

/** A word not seen lately, asked its French (or, now and then, the Spanish for its French). */
export function nextEsQuestion(
  deck: EsDeck,
  recent: Set<string>,
  rand: () => number = Math.random,
): EsQuestion {
  const fresh = deck.entries.filter((e) => !recent.has(e.id));
  const pool = fresh.length ? fresh : deck.entries;
  const entry = pool[Math.floor(rand() * pool.length)];
  return esQuestionOn(entry, rand() < 0.4 ? "spanish" : "meaning", deck, rand);
}

/** Senses as compared: lower case, no accents, no article or bracket. */
const senseKey = (t: string) =>
  t
    .replace(/\(.*?\)/g, "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/^(le|la|les|l'|un|une|se|s'|el|los|las)\s*/, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const sensesOf = (t: string) => t.split(/[;,/]/).map(senseKey).filter(Boolean);

/** A question on this word, its three wrong answers from the deck (or the word's level, for a small deck): never one meaning the same. */
export function esQuestionOn(
  entry: EsEntry,
  ask: EsAsk,
  deck: EsDeck,
  rand: () => number = Math.random,
): EsQuestion {
  const answer = shown(entry, ask);
  const taken = new Set([...sensesOf(entry.meaning), senseKey(entry.text)]);
  const clash = (e: EsEntry) =>
    sensesOf(e.meaning).some((x) => taken.has(x)) ||
    taken.has(senseKey(e.text));
  const others =
    deck.entries.length >= 12
      ? deck.entries
      : [...deck.entries, ...ALL.filter((e) => e.level === entry.level)];
  // The other way round, words of the same kind look alike: nouns with nouns, the rest with the rest.
  const alike = (e: EsEntry) =>
    ask === "meaning" || !!e.gender === !!entry.gender;
  const wrong: string[] = [];
  for (const pass of [true, false]) {
    for (const e of shuffle(others, rand)) {
      if (wrong.length >= 3) break;
      if (e.id === entry.id || clash(e) || (pass && !alike(e))) continue;
      const s = shown(e, ask);
      if (wrong.includes(s) || s === answer) continue;
      wrong.push(s);
      sensesOf(e.meaning).forEach((x) => taken.add(x));
    }
  }
  return { entry, ask, answer, options: shuffle([answer, ...wrong], rand) };
}

// ── Typed answers (Review, To the Last): accents, articles and case aside ──

/** As compared: lower case, no accents (ñ as n too), no article, letters only. */
export const esKey = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(
      /^\s*(el|la|los|las|un|una|unos|unas|le|les|l'|une|des|du|se|s')\s*/,
      "",
    )
    .replace(/[^a-z0-9]/g, "");
/** Every way to write a word's French: each sense, with or without its bracket, its article or « se ». */
export function frenchSpellings(e: EsEntry): Set<string> {
  const senses = e.meaning
    .split(/[;,/]\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
  return new Set(
    senses
      .flatMap((s) => [s, s.replace(/\([^)]*\)/g, " ")])
      .map(esKey)
      .filter(Boolean),
  );
}
/** Every way to write the Spanish: as written (with or without its article), each of its forms (« ver la televisión »). */
export const spanishSpellings = (e: EsEntry) =>
  new Set(
    [e.text, withArticle(e), ...e.text.split("/")].map(esKey).filter(Boolean),
  );
export const esTypedRight = (e: EsEntry, ask: EsAsk, typed: string) => {
  const k = esKey(typed);
  return (
    !!k && (ask === "meaning" ? frenchSpellings(e) : spanishSpellings(e)).has(k)
  );
};

// ── The word of the day: every word once, in an order drawn once and for all, the same for everyone ──

const DAY_ORDER = shuffle(
  ALL.filter((e) => e.level <= "B1"),
  mulberry32(hashString("omnidle:es:word-of-the-day")),
);
export function esOfTheDay(date: string): EsEntry {
  const n = dayNumber(date);
  return DAY_ORDER[
    ((n % DAY_ORDER.length) + DAY_ORDER.length) % DAY_ORDER.length
  ];
}

// ── Spoken: the browser's own Spanish voice (no file, no network) ──

let voice: SpeechSynthesisVoice | null | undefined;
const pickVoice = () => {
  if (typeof speechSynthesis === "undefined") return null;
  const voices = speechSynthesis.getVoices();
  return (
    voices.find((v) => v.lang === "es-ES") ??
    voices.find((v) => v.lang.startsWith("es")) ??
    null
  );
};
if (typeof speechSynthesis !== "undefined")
  speechSynthesis.addEventListener?.(
    "voiceschanged",
    () => (voice = pickVoice()),
  );
/** Whether this browser has a Spanish voice. */
export const canSpeak = () => (voice ??= pickVoice()) !== null;
/** Says it in Spanish (stopping what was being said). */
export function speakEs(text: string) {
  if (!canSpeak()) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = voice!.lang;
  u.voice = voice!;
  u.rate = 0.9;
  speechSynthesis.speak(u);
}

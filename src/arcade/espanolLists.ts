// The Spanish lists for Name Them All and To the Last (src/pages/EspanolName.tsx, src/pages/EspanolLast.tsx): every
// word of a level, or of a theme. Progress in To the Last is kept on this device, per list.
import { listSeconds } from "../gacha/economy";
import { hashString, mulberry32, shuffle } from "../lib/rng";
import {
  ES_LEVELS,
  ES_LEVEL_NAME,
  ES_THEMES,
  withArticle,
  type EsEntry,
} from "./espanol";
import type { LastProgress } from "./toTheLast";

export interface EsList {
  /** "a1", "e5"… */
  id: string;
  title: string;
  icon: string;
  entries: EsEntry[];
}

export const ES_LISTS: EsList[] = [
  ...ES_LEVELS.map((l) => ({
    id: l.level.toLowerCase(),
    title: `${l.level} · ${ES_LEVEL_NAME[l.level]}`,
    icon: "📚",
    entries: l.deck.entries,
  })),
  ...ES_THEMES.map((t) => ({
    id: t.id.replace(/^theme-/, ""),
    title: t.label,
    icon: t.icon!,
    entries: t.entries,
  })),
];
export const esList = (id: string | undefined) =>
  ES_LISTS.find((l) => l.id === id);

/** Its best and reward keys: "ntl:es-…" for Name Them All, "es-last:…" for To the Last. */
export const esNameKey = (l: EsList) => `ntl:es-${l.id}`;
export const esLastKey = (l: EsList) => `es-last:${l.id}`;

/** Name Them All: the time to name them all, as the other lists. */
export const esListSeconds = (l: EsList) => listSeconds(l.entries.length);
/** Name Them All's answers: each word by its Spanish, with or without its article (accents aside, as everywhere). */
export const esListPrompt = (l: EsList) => ({
  prompt: l.title,
  count: l.entries.length,
  answers: l.entries.map((e) => ({
    name: withArticle(e),
    aliases: [...new Set([e.text, ...e.text.split("/")])],
  })),
});

// ----- To the Last's progress -----

const storeKey = (l: EsList) => `omnidle-es-last:${l.id}`;
export const freshEsLast = (l: EsList): LastProgress => ({
  left: shuffle(
    l.entries.map((e) => e.id),
    mulberry32(hashString(`${l.id}-${Date.now()}`)),
  ),
  right: 0,
  wrong: 0,
});
export function loadEsLast(l: EsList): LastProgress {
  const ids = new Set(l.entries.map((e) => e.id));
  try {
    const v = JSON.parse(
      localStorage.getItem(storeKey(l)) ?? "null",
    ) as LastProgress | null;
    if (v && Array.isArray(v.left))
      return {
        left: v.left.filter((id) => ids.has(id)),
        right: v.right ?? 0,
        wrong: v.wrong ?? 0,
      };
  } catch {
    // A fresh start.
  }
  return freshEsLast(l);
}
export function saveEsLast(l: EsList, p: LastProgress) {
  try {
    localStorage.setItem(storeKey(l), JSON.stringify(p));
  } catch {
    // Not kept, that's all.
  }
}

/** To the Last asks one way: the Spanish shown, its French typed; or the French shown, its Spanish typed (on this device). */
export type EsWay = "es-fr" | "fr-es";
const WAY_KEY = "omnidle-es-last-way";
export const loadWay = (): EsWay =>
  localStorage.getItem(WAY_KEY) === "fr-es" ? "fr-es" : "es-fr";
export const saveWay = (w: EsWay) => {
  try {
    localStorage.setItem(WAY_KEY, w);
  } catch {
    // Not kept.
  }
};

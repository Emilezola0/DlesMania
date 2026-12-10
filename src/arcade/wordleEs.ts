// Spanish Wordle (10 December 2026, the owner's request): one word a day, a word of the PCIC's list (src/data/es-vocab.json)
// of 4 to 8 letters, as tiles: accents off (á is A, ü is U), Ñ a letter of its own. A guess is as long as the day's word
// and a word the list accepts (src/data/es-wordle.json, scripts/build-es-wordle.mjs: the PCIC's own Spanish, plurals and
// feminines, the conjugation table's forms). All in French, like the rest of the « Espagnol » section.
import { dayNumber } from '../lib/date';
import { hashString, mulberry32, shuffle } from '../lib/rng';
import { ES_WORDS, esOfTheDay, type EsEntry } from './espanol';

export const ES_TRIES = 6;
export const ES_MIN_LETTERS = 4;
export const ES_MAX_LETTERS = 8;
export const ES_WORDLE_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

/** As tiles: « árbol » → ARBOL, « pingüino » → PINGUINO, « año » → AÑO. */
export const esTiles = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-̂̄-ͯ]/g, '')
    .normalize('NFC')
    .toUpperCase();

const fits = (t: string) => t.length >= ES_MIN_LETTERS && t.length <= ES_MAX_LETTERS && /^[A-ZÑ]+$/.test(t);

/** The PCIC's words by their tiles (« papa » and « papá » share theirs), the lowest level first. */
const BY_TILES = new Map<string, EsEntry[]>();
/** The PCIC's words by how they're written (a form's word: TENGO → tener). */
const BY_TEXT = new Map<string, EsEntry>();
for (const e of ES_WORDS) {
  if (!BY_TEXT.has(e.text)) BY_TEXT.set(e.text, e);
  if (!/^[a-záéíóúüñ]+$/.test(e.text)) continue;
  const t = esTiles(e.text);
  if (!fits(t)) continue;
  const list = BY_TILES.get(t);
  if (list) list.push(e);
  else BY_TILES.set(t, [e]);
}

export interface EsWordleWord {
  tiles: string;
  /** Its first word in the PCIC's list (the others with the same tiles: esEntriesFor). */
  entry: EsEntry;
}

/** Every word to find: each tile word once. */
export const ES_ANSWERS: EsWordleWord[] = [...BY_TILES].map(([tiles, list]) => ({ tiles, entry: list[0] }));
/** The PCIC's words written with these tiles. */
export const esEntriesFor = (tiles: string) => BY_TILES.get(tiles) ?? [];
/** Every length a word to find can have (for the settings). */
export const ES_LENGTHS = [...new Set(ES_ANSWERS.map((w) => w.tiles.length))].sort((a, b) => a - b);

/** The words in an order drawn once and for all: day 1 the first, and round again once they're all done. */
const ORDER = shuffle(ES_ANSWERS, mulberry32(hashString('omnidle:wordle-es')));
/**
 * The day's word: the same for everyone who picks the same lengths and levels (all of them, by default). Never the
 * section's « mot du jour », shown openly on the hub: that one would give it away.
 */
export function esWordOfTheDay(date: string, lengths: number[], levels: string[]): EsWordleWord {
  const pool = ORDER.filter((w) => lengths.includes(w.tiles.length) && levels.includes(w.entry.level));
  const list = pool.length ? pool : ORDER;
  const at = (i: number) => list[((i % list.length) + list.length) % list.length];
  const day = dayNumber(date) - 1;
  const shown = esOfTheDay(date);
  return list.length > 1 && esEntriesFor(at(day).tiles).some((e) => e.id === shown.id) ? at(day + 1) : at(day);
}

/** The words a guess may be, loaded when the game opens. */
export interface EsWordleList {
  /** Every word accepted, as tiles. */
  valid: Set<string>;
  /** A form's words (TENGO → tener; SIENTO → sentir, sentar). */
  from: Map<string, string[]>;
  /** The conjugation table's infinitives (« verbe », an aid). */
  verbs: Set<string>;
  /** The French of a verb the PCIC doesn't list on its own. */
  fr: Record<string, string>;
  source: string;
}

let shared: Promise<EsWordleList> | null = null;
export function loadEsWordle(): Promise<EsWordleList> {
  shared ??= import('../data/es-wordle.json')
    .then(({ default: d }) => {
      const valid = new Set<string>(BY_TILES.keys());
      const from = new Map<string, string[]>();
      for (const [source, list] of Object.entries(d.forms as Record<string, string>))
        for (const t of list.split(' ')) {
          valid.add(t);
          const words = from.get(t);
          if (words) words.push(source);
          else from.set(t, [source]);
        }
      for (const t of d.words.split(' ')) if (t) valid.add(t);
      return { valid, from, verbs: new Set(d.verbs.split(' ')), fr: d.fr as Record<string, string>, source: d.source };
    })
    .catch((err) => {
      shared = null;
      throw err;
    });
  return shared;
}

const LEVEL_RANK = (e: EsEntry | undefined) => (e ? ES_WORDLE_LEVELS.indexOf(e.level) : 99);

/** What a guess is, to show beside it: a word of the PCIC's list, or a form of one (`form`: the words it comes from). */
export function esGuessNote(list: EsWordleList | null, tiles: string): { text: string; meaning: string; entry?: EsEntry; form: boolean } | null {
  const own = BY_TILES.get(tiles)?.[0];
  if (own) return { text: own.text, meaning: own.meaning, entry: own, form: false };
  const sources = list?.from.get(tiles);
  if (!sources?.length) return null;
  // The PCIC's word of the lowest level first (casa's plural before casar's form); a verb and its reflexive are one word
  // here (SIENTO: sentir, sentar, not sentarse and sentirse too).
  const ranked = [...sources].sort((a, b) => LEVEL_RANK(BY_TEXT.get(a)) - LEVEL_RANK(BY_TEXT.get(b)));
  const base = (s: string) => s.replace(/(ar|er|ir|ír)se$/, '$1');
  const shown = ranked.filter((s, i) => ranked.findIndex((x) => base(x) === base(s)) === i);
  const entry = BY_TEXT.get(shown[0]);
  return { text: shown.join(', '), meaning: entry?.meaning ?? list?.fr[shown[0]] ?? '', entry, form: true };
}

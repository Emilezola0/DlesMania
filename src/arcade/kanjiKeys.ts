// The owner's kanji table (5 December 2026, the owner's request): the 2 136 jōyō kanji and the 77 more of « Les kanjis
// dans la tête », one band per radical as the owner's « Tableau des kanjis » lays them out and colours them, cut into
// boards by the radical's strokes; and the 214 radicals themselves, grouped by their strokes. For To the Last and Name
// Them All, like the periodic table (src/arcade/elements.ts). Data: src/data/jlpt-kanji-keys.json and src/data/jlpt-radicals.json (KANJIDIC2 / JMdict).
// All in French, like the periodic table: only what's learnt is Japanese.
import data from '../data/jlpt-kanji-keys.json';
import soundData from '../data/jlpt-kanji-sounds.json';
import { hashString, mulberry32, shuffle } from '../lib/rng';
import { romajiSpellings, toHiragana } from '../lib/romaji';
import { PLACE, PLACES, RADICALS, mainPlace, radicalForms, radicalNames, type Place, type Radical } from './radicals';
import { afterAnswer, type LastProgress } from './toTheLast';

export { PLACE, PLACES, RADICALS, mainPlace, radicalForms, radicalNames, type Place, type Radical };

/** A square of a board: a kanji (asked its reading) or a radical (asked its name). */
export interface KeyItem {
  id: string;
  kind: 'kanji' | 'radical';
  /** What's shown: the kanji, or the radical. */
  text: string;
  /** Its reading (a kanji's, in katakana for an on'yomi), or a radical's names joined with ・ (its own, then those by place). */
  reading: string;
  meaning: string;
  /** Its family on the board: the kanji's radical; for a radical, its strokes. */
  family: number;
  colour: string;
  /** A kanji's level (1–6 primary, 8 secondary, 9 not jōyō) and its number in the book. */
  grade?: number;
  book?: number;
  radical?: Radical;
}

/** A band of the board: its head square and its items. */
export interface KeyFamily {
  id: number;
  /** The head square: the radical (for a kanji board), or the stroke count (for the radicals). */
  head: string;
  headVariant?: string;
  label: string;
  /** Under the head square (« traits », « へん »). */
  sub?: string;
  /** The kanji board: the radical's strokes, to pick radicals by group. */
  group?: number;
  colour: string;
  items: KeyItem[];
}

export interface KeyBoard {
  id: string;
  title: string;
  short: string;
  kind: 'kanji' | 'radical';
  families: KeyFamily[];
  items: KeyItem[];
}

type RawKanji = [string, number, number, string, string, number];

const RADICAL = new Map(RADICALS.map((r) => [r.number, r]));

const KANJI: KeyItem[] = (data.kanji as RawKanji[]).map(([k, r, grade, reading, meaning, book]) => {
  const radical = RADICAL.get(r)!;
  return { id: `kanji:${k}`, kind: 'kanji', text: k, reading, meaning, family: r, colour: radical.colour, grade, book: book || undefined, radical };
});

/** Kanji under a radical, the most common first (school year, then the book's order): examples of it, the radical itself only when it's the one. */
export function examplesOf(r: Radical, n = 5): KeyItem[] {
  const all = KANJI.filter((i) => i.family === r.number).sort((x, y) => (x.grade ?? 9) - (y.grade ?? 9) || (x.book ?? 9999) - (y.book ?? 9999));
  const others = all.filter((i) => i.text !== r.char);
  return (others.length ? others : all).slice(0, n);
}

// ----- the sound families (9 December 2026, the owner's request and permission): the part of a kanji that gives its
// sound (晴: 青, セイ), from Wiktionary's glyph origins (src/data/jlpt-kanji-sounds.json, scripts/build-kanji-sounds.mjs) -----

export interface SoundFamily {
  /** The part that gives the sound (青). */
  part: string;
  /** The sound most of the family shares (セイ). */
  reading: string;
  /** Its kanji in the table, the part first when it's one. */
  kanji: string[];
  /**
   * The kanji whose reading from the part isn't the table's (箸: チョ, the table's はし): another of its on readings
   * (the owner's request: « même si ce n'est pas la lecture principale »).
   */
  read?: Record<string, string>;
}
export const SOUND_FAMILIES = soundData.families as SoundFamily[];
export const SOUNDS_SOURCE = 'Familles par son : la partie qui donne le son de chaque kanji, d’après l’origine des caractères du Wiktionary anglais (en.wiktionary.org, CC BY-SA 4.0).';
const SOUND_PART = soundData.sounds as Record<string, { sound: string; via?: string }>;
const FAMILY_BY_PART = new Map(SOUND_FAMILIES.map((f) => [f.part, f]));
/** The kanji by their text (its reading and meaning, for the families). */
export const KANJI_BY_TEXT = new Map(KANJI.map((i) => [i.text, i]));
/** The family whose sound a kanji takes (晴 → 青's); its old form when that's where the part was found (静 ← 靜). */
export function soundFamilyOf(kanji: string): { family: SoundFamily; via?: string } | null {
  const s = SOUND_PART[kanji];
  const family = s && FAMILY_BY_PART.get(s.sound);
  return family ? { family, ...(s.via ? { via: s.via } : {}) } : null;
}
/** The family a kanji gives its sound to (青 → 晴, 清…). */
export const familyOfPart = (kanji: string) => FAMILY_BY_PART.get(kanji) ?? null;
/** Its band on the board laid out by sound: the family it heads, or else the one whose sound it takes; 'none' otherwise. */
export const soundBand = (kanji: string) => (FAMILY_BY_PART.has(kanji) ? kanji : (soundFamilyOf(kanji)?.family.part ?? 'none'));

export const GRADE_NAME: Record<number, string> = {
  1: 'Primaire 1',
  2: 'Primaire 2',
  3: 'Primaire 3',
  4: 'Primaire 4',
  5: 'Primaire 5',
  6: 'Primaire 6',
  8: 'Collège/lycée',
  9: 'Hors jōyō (livre)',
};

/**
 * The kanji board: every kanji of the table under its radical, in one board (the owner's call, 5 December 2026); the
 * player picks the radicals to play (grouped by their strokes in the options).
 */
const KANJI_FAMILIES: KeyFamily[] = RADICALS.map((r) => ({
  id: r.number,
  head: r.char,
  headVariant: r.variant || undefined,
  label: `${r.number} · ${r.meaning}`,
  colour: r.colour,
  group: r.strokes,
  items: KANJI.filter((k) => k.family === r.number),
})).filter((f) => f.items.length);
const KANJI_BOARD: KeyBoard = { id: 'kanji', title: 'Les kanjis par clé', short: '字 Les kanjis par clé', kind: 'kanji', families: KANJI_FAMILIES, items: KANJI_FAMILIES.flatMap((f) => f.items) };

const RADICAL_ITEMS: KeyItem[] = RADICALS.map((r) => ({
  id: `radical:${r.number}`,
  kind: 'radical',
  text: r.char,
  reading: radicalNames(r).join('・'),
  meaning: r.meaning,
  family: r.strokes,
  colour: r.colour,
  radical: r,
}));
const RADICAL_BOARD: KeyBoard = {
  id: 'keys',
  title: 'Les 214 clés',
  short: '部 Les 214 clés',
  kind: 'radical',
  families: [...new Set(RADICALS.map((r) => r.strokes))].map((n) => ({
    id: n,
    head: String(n),
    label: n === 1 ? '1 trait' : `${n} traits`,
    sub: n === 1 ? 'trait' : 'traits',
    colour: '#3a3a3a',
    items: RADICAL_ITEMS.filter((i) => i.family === n),
  })),
  items: RADICAL_ITEMS,
};

export const KEY_BOARDS: KeyBoard[] = [RADICAL_BOARD, KANJI_BOARD];
/** A board by id; the old boards by strokes (kanji-1 … kanji-8, 1.66.0) are the one kanji board now. */
export const keyBoard = (id: string | undefined) => KEY_BOARDS.find((b) => b.id === (id?.startsWith('kanji-') ? 'kanji' : id));

/** Typed text as compared: lower case, accents off (but not the kana's ゛), katakana as hiragana, letters, kana and kanji only. */
export const keyText = (s: string) => toHiragana(s.normalize('NFKD').replace(/[̀-ͯ]/g, '').normalize('NFKC').toLowerCase()).replace(/[^a-z0-9぀-ゟー㐀-鿿⺀-⿕]/g, '');

/** Its reading or names every way they're typed: kana (either script) and romaji; a radical's names by place too (にんべん). */
function readingKeys(i: KeyItem): string[] {
  const kana = i.kind === 'radical' ? radicalNames(i.radical!) : [i.reading];
  return kana
    .flatMap((r) => [toHiragana(r), ...romajiSpellings(toHiragana(r))])
    .map(keyText)
    .filter(Boolean);
}

/** To the Last: right if it's the reading (or one of a radical's names). The meaning, in French, isn't an answer (the owner's call, 7 December 2026): it's shown once answered. */
export function keyRight(i: KeyItem, typed: string): boolean {
  const k = keyText(typed);
  return !!k && readingKeys(i).includes(k);
}

/**
 * Name Them All: how a square is named. A kanji by itself, typed through the IME (a reading names dozens of kanji at
 * once, so it doesn't count); a radical by its names or its shape. Never by the meaning (the owner's call).
 */
export function nameKeys(i: KeyItem): string[] {
  const own = (i.kind === 'radical' ? radicalForms(i.radical!) : [i.text]).map(keyText);
  return [...new Set([...own, ...(i.kind === 'radical' ? readingKeys(i) : [])])].filter(Boolean);
}

/** Its best and reward keys (learning keys: jlpt-…, "ntl:jlpt-…" for Name Them All). */
export const lastKey = (b: KeyBoard) => `jlpt-keys:${b.id}`;
export const nameKey = (b: KeyBoard) => `ntl:jlpt-keys-${b.id}`;

// ----- the families kept on the board, and its bands packed or not (the player's choice, on this device) -----

export interface BoardView {
  /** Families taken off the board. */
  off: number[];
  /** Families one after the other, without starting each on a new line. */
  packed: boolean;
  /** To the Last: asked in the table's order (the families kept, first to last), not at random. */
  ordered?: boolean;
  /** The kanji board: sounds taken off (a reading in hiragana), their kanji off the board (the owner's request). */
  soundsOff?: string[];
  /** The kanji board: laid out by sound family (the owner's request, 9 December 2026). */
  bySound?: boolean;
  /** The kanji board: sound families taken off (their part; 'none': the kanji in no family). */
  familiesOff?: string[];
  /** The radicals: laid out by the place they take (their first name by place), not by strokes (the owner's request, 9 December 2026). */
  byPlace?: boolean;
  /** The radicals: places taken off ('none': the radicals with no name by place). */
  placesOff?: string[];
}

/** A radical's place on the board laid out by place: its first name by place's, or 'none'. */
export const placeKey = (r: Radical) => mainPlace(r) || 'none';
/** The radicals' board's bands by place: the seven places, then those with no name by place. */
export const PLACE_GROUPS: { key: string; head: string; sub: string; label: string }[] = [
  ...PLACES.map((p) => ({ key: p.place as string, head: p.kanji, sub: p.name, label: `${p.name} · ${p.fr}` })),
  { key: 'none', head: '—', sub: 'sans place', label: 'Sans nom de place : le même nom partout' },
];

/** A kanji's sound: its reading in hiragana (イチ and いち the same). */
export const soundOf = (i: KeyItem) => toHiragana(i.reading);
/** The kanji board's sounds, in the kana's order: each with its kanji count and how it's written (カ・か). */
export const SOUNDS: { sound: string; label: string; count: number }[] = (() => {
  const m = new Map<string, { forms: Set<string>; count: number }>();
  for (const i of KANJI) {
    const s = soundOf(i);
    const e = m.get(s) ?? { forms: new Set<string>(), count: 0 };
    e.forms.add(i.reading);
    e.count++;
    m.set(s, e);
  }
  return [...m]
    .map(([sound, e]) => ({ sound, label: [...e.forms].sort().join('・'), count: e.count }))
    .sort((a, b) => a.sound.localeCompare(b.sound, 'ja'));
})();
/** Whether a square is on the board: its family kept, and (a kanji) its sound kept. */
export function inView(v: BoardView): (i: KeyItem) => boolean {
  const off = new Set(v.off);
  const soundsOff = new Set(v.soundsOff ?? []);
  const placesOff = new Set(v.placesOff ?? []);
  const familiesOff = new Set(v.familiesOff ?? []);
  return (i) =>
    !off.has(i.family) &&
    (i.kind !== 'kanji' || (!soundsOff.has(soundOf(i)) && !familiesOff.has(soundBand(i.text)))) &&
    (i.kind !== 'radical' || !placesOff.has(placeKey(i.radical!)));
}

/** The board as laid out: the radicals by place when the player asks, by strokes otherwise. */
export function laidOut(b: KeyBoard, v: BoardView): KeyBoard {
  if (b.kind === 'kanji' && v.bySound) {
    // One band per sound family, the biggest first, its part at the head; the kanji in none, last.
    const bands = new Map<string, KeyItem[]>();
    for (const i of b.items) bands.set(soundBand(i.text), [...(bands.get(soundBand(i.text)) ?? []), i]);
    const heads = SOUND_FAMILIES.filter((f) => bands.has(f.part)).map((f) => f.part);
    const families: KeyFamily[] = [...heads, ...(bands.has('none') ? ['none'] : [])].map((part, n) => ({
      id: 1000 + n,
      head: part === 'none' ? '—' : part,
      headVariant: part === 'none' ? 'sans famille' : FAMILY_BY_PART.get(part)!.reading,
      label: part === 'none' ? 'Sans famille par son' : `Le son de ${part} : ${FAMILY_BY_PART.get(part)!.reading}`,
      colour: '#e8e8e8',
      items: [...bands.get(part)!].sort((x, y) => (x.text === part ? -1 : y.text === part ? 1 : 0)),
    }));
    return { ...b, families, items: families.flatMap((f) => f.items) };
  }
  if (b.kind !== 'radical' || !v.byPlace) return b;
  const families: KeyFamily[] = PLACE_GROUPS.map((g, n) => ({
    id: 100 + n,
    head: g.head,
    sub: g.sub,
    label: g.label,
    colour: '#3a3a3a',
    items: b.items.filter((i) => placeKey(i.radical!) === g.key),
  }));
  return { ...b, families, items: families.flatMap((f) => f.items) };
}
const viewKey = (b: KeyBoard) => `omnidle-jlpt-keys-view:${b.id}`;
export function loadView(b: KeyBoard): BoardView {
  try {
    const v = JSON.parse(localStorage.getItem(viewKey(b)) ?? 'null') as BoardView | null;
    if (v && Array.isArray(v.off))
      return {
        off: v.off.filter((n) => b.families.some((f) => f.id === n)),
        packed: !!v.packed,
        ordered: !!v.ordered,
        soundsOff: Array.isArray(v.soundsOff) ? v.soundsOff : [],
        byPlace: !!v.byPlace,
        bySound: !!v.bySound,
        familiesOff: Array.isArray(v.familiesOff) ? v.familiesOff : [],
        placesOff: Array.isArray(v.placesOff) ? v.placesOff : [],
      };
  } catch {
    // The whole board.
  }
  return { off: [], packed: false };
}
export function saveView(b: KeyBoard, v: BoardView) {
  try {
    localStorage.setItem(viewKey(b), JSON.stringify(v));
  } catch {
    // Not kept, that's all.
  }
}

// ----- To the Last's progress, per board -----

const storeKey = (b: KeyBoard) => `omnidle-jlpt-last:keys-${b.id}`;
export const freshKeys = (b: KeyBoard): LastProgress => ({
  left: shuffle(
    b.items.map((i) => i.id),
    mulberry32(hashString(`${b.id}-${Date.now()}`)),
  ),
  right: 0,
  wrong: 0,
});
export function loadKeys(b: KeyBoard): LastProgress {
  const ids = new Set(b.items.map((i) => i.id));
  try {
    const v = JSON.parse(localStorage.getItem(storeKey(b)) ?? 'null') as LastProgress | null;
    if (v && Array.isArray(v.left)) return { left: v.left.filter((id) => ids.has(id)), right: v.right ?? 0, wrong: v.wrong ?? 0 };
    // The kanji were on seven boards by strokes before (1.66.0): what was found there stays found.
    if (b.id === 'kanji') {
      const spans: [number, number, number][] = [
        [1, 1, 2],
        [3, 3, 3],
        [4, 4, 4],
        [5, 5, 5],
        [6, 6, 6],
        [7, 7, 7],
        [8, 8, 17],
      ];
      const found = new Set<string>();
      let right = 0;
      let wrong = 0;
      for (const [n, lo, hi] of spans) {
        const x = JSON.parse(localStorage.getItem(`omnidle-jlpt-last:keys-kanji-${n}`) ?? 'null') as LastProgress | null;
        if (!x || !Array.isArray(x.left)) continue;
        const left = new Set(x.left);
        // Found on that board: its kanji no longer left there.
        for (const i of b.items) if (i.radical!.strokes >= lo && i.radical!.strokes <= hi && !left.has(i.id)) found.add(i.id);
        right += x.right ?? 0;
        wrong += x.wrong ?? 0;
      }
      if (right || wrong) return { left: freshKeys(b).left.filter((id) => !found.has(id)), right, wrong };
    }
  } catch {
    // A fresh start.
  }
  return freshKeys(b);
}
export function saveKeys(b: KeyBoard, p: LastProgress) {
  try {
    localStorage.setItem(storeKey(b), JSON.stringify(p));
  } catch {
    // Not kept, that's all.
  }
}
/** What's left to find, in the table's order or at random. */
export function arrange(b: KeyBoard, ids: string[], ordered: boolean): string[] {
  if (!ordered) return shuffle(ids, Math.random);
  const at = new Map(b.items.map((i, n) => [i.id, n]));
  return [...ids].sort((x, y) => (at.get(x) ?? 0) - (at.get(y) ?? 0));
}
/** In the table's order: right, it leaves; wrong, it comes back after the next few played (the order kept otherwise). */
export function afterOrdered(p: LastProgress, right: boolean, played: (id: string) => boolean): LastProgress {
  const [head, ...rest] = p.left;
  if (right) return { left: rest, right: p.right + 1, wrong: p.wrong };
  const n = Math.min(rest.filter(played).length, 5);
  let at = rest.length;
  if (n > 0) {
    let seen = 0;
    at = rest.findIndex((id) => played(id) && ++seen === n) + 1;
  }
  return { left: [...rest.slice(0, at), head, ...rest.slice(at)], right: p.right, wrong: p.wrong + 1 };
}

/** The next one asked comes first among the families kept: moved to the front of what's left. */
export function keptFirst(p: LastProgress, kept: (id: string) => boolean): LastProgress {
  const i = p.left.findIndex(kept);
  if (i <= 0) return p;
  const left = [...p.left];
  const [x] = left.splice(i, 1);
  return { ...p, left: [x, ...left] };
}

export const KEYS_SOURCE =
  'D’après ton « Tableau des kanjis » (Les kanjis dans la tête) : clés, lectures, niveaux et n° du livre de KANJIDIC2 et JMdict (EDRDG, CC BY-SA 4.0). Les 12 clés sans kanji jōyō : JMdict / KANJIDIC via jisho.org.';

export { afterAnswer };

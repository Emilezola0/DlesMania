// To the Last — the periodic table in Japanese (the owner's request, 5 December 2026): all 118 elements, one at a
// time, until none is left, on a table laid out like the usual one. Its words come from src/data/jlpt-elements.json
// (beyond Coto's list, checked against JMdict). Asked its Japanese name, the player answers with what it is (English
// or French, or its symbol) or how it's read; a name in kanji is sometimes asked its reading only.
import data from '../data/jlpt-elements.json';
import { hashString, mulberry32, shuffle } from '../lib/rng';
import { romajiSpellings, toHiragana } from '../lib/romaji';
import { afterAnswer, type LastProgress } from './toTheLast';

export type ElementCategory = 'alkali' | 'alkaline' | 'lanthanide' | 'actinide' | 'transition' | 'poor' | 'metalloid' | 'nonmetal' | 'halogen' | 'noble' | 'unknown';

export interface ChemElement {
  id: string;
  number: number;
  symbol: string;
  /** The usual way it's written ("水素", "ヘリウム"), then any other ("ホウ素/硼素"). */
  text: string;
  forms: string[];
  reading: string;
  meaning: { en: string; fr: string };
  category: ElementCategory;
  /** Its place in the table: column 1–18, row 1–7, the lanthanides and actinides in rows 9 and 10. */
  col: number;
  row: number;
}

type Raw = [number, string, string, string, string, string, string];

/** Where an element sits: its period and group, the f-block taken out below (as on the owner's picture). */
function place(n: number): { row: number; col: number } {
  if (n >= 57 && n <= 71) return { row: 9, col: n - 57 + 3 };
  if (n >= 89 && n <= 103) return { row: 10, col: n - 89 + 3 };
  const starts = [1, 3, 11, 19, 37, 55, 87, 119];
  const row = starts.findIndex((s, i) => n >= s && n < starts[i + 1]) + 1;
  const i = n - starts[row - 1];
  if (row === 1) return { row, col: n === 1 ? 1 : 18 };
  if (row <= 3) return { row, col: i < 2 ? i + 1 : i + 11 };
  if (row <= 5) return { row, col: i + 1 };
  // Periods 6 and 7: the f-block's 14 others are below.
  return { row, col: i < 3 ? i + 1 : i - 14 + 1 };
}

export const ELEMENTS: ChemElement[] = (data.elements as Raw[]).map(([number, symbol, written, reading, en, fr, category]) => {
  const forms = written.split('/');
  return { id: `element:${number}`, number, symbol, text: forms[0], forms, reading, meaning: { en, fr }, category: category as ElementCategory, ...place(number) };
});

/** The colours of the owner's picture, one per category, light and dark mode alike. */
export const CATEGORY_COLOUR: Record<ElementCategory, string> = {
  alkali: '#ff6666',
  alkaline: '#ffdead',
  lanthanide: '#ffbfff',
  actinide: '#ff99cc',
  transition: '#ffc0c0',
  poor: '#cccccc',
  metalloid: '#cccc99',
  nonmetal: '#a0ffa0',
  halogen: '#ffff99',
  noble: '#c0ffff',
  unknown: '#e8e8e8',
};
export const CATEGORY_NAME: Record<ElementCategory, { en: string; fr: string }> = {
  alkali: { en: 'Alkali metals', fr: 'Alcalins' },
  alkaline: { en: 'Alkaline earth metals', fr: 'Alcalino-terreux' },
  lanthanide: { en: 'Lanthanides', fr: 'Lanthanides' },
  actinide: { en: 'Actinides', fr: 'Actinides' },
  transition: { en: 'Transition metals', fr: 'Métaux de transition' },
  poor: { en: 'Post-transition metals', fr: 'Métaux pauvres' },
  metalloid: { en: 'Metalloids', fr: 'Métalloïdes' },
  nonmetal: { en: 'Other nonmetals', fr: 'Autres non-métaux' },
  halogen: { en: 'Halogens', fr: 'Halogènes' },
  noble: { en: 'Noble gases', fr: 'Gaz nobles' },
  unknown: { en: 'Unclassified', fr: 'Non classés' },
};

/** What's asked: what it is (or how it's read), or how it's read only. */
export type ElementAsk = 'meaning' | 'reading';
/** A name in kanji (水素) is asked its reading now and then; one in katakana, what it is (its reading is right there). */
export function elementAsk(e: ChemElement, seed: number): ElementAsk {
  return /\p{Script=Han}/u.test(e.text) && mulberry32(seed)() < 0.4 ? 'reading' : 'meaning';
}

/** Typed text as compared: lower case, accents off (hydrogène = hydrogene), katakana as hiragana, letters and kana only. */
const key = (s: string) =>
  toHiragana(s.normalize('NFKD').replace(/\p{M}/gu, '').normalize('NFKC').toLowerCase())
    .replace(/[^a-z0-9぀-ゟー一-鿿]/g, '');

/** Its reading every way it's typed: in kana, and in romaji (a long ー written out or not: herium, rāzahōjiumu…). */
function readings(e: ChemElement): Set<string> {
  const kana = toHiragana(e.reading);
  const roman = romajiSpellings(kana);
  // ー repeats the vowel in romaji (ばーくりうむ: baakuriumu); also left out (bakuriumu).
  const dropped = romajiSpellings(kana.replace(/ー/g, ''));
  return new Set([kana, kana.replace(/ー/g, ''), ...e.forms, ...roman, ...dropped].map(key).filter(Boolean));
}
/** Name Them All: every Japanese way to name it — its forms (水素, ホウ素/硼素), in kana (hiragana or katakana), in romaji. */
export function elementAliases(e: ChemElement): string[] {
  const kana = toHiragana(e.reading);
  const plain = kana.replace(/ー/g, '');
  return [...new Set([...e.forms, kana, plain, ...romajiSpellings(kana), ...romajiSpellings(plain)])];
}
function meanings(e: ChemElement): Set<string> {
  const senses = [e.meaning.en, e.meaning.fr].flatMap((m) => m.split(/,\s*/));
  return new Set([...senses, e.symbol].map(key).filter(Boolean));
}

/** Right or not: asked what it is, its English or French name, its symbol or its reading; asked its reading, only that. */
export function elementRight(e: ChemElement, ask: ElementAsk, typed: string): boolean {
  const k = key(typed);
  if (!k) return false;
  if (readings(e).has(k)) return true;
  return ask === 'meaning' && meanings(e).has(k);
}

const STORE = 'omnidle-jlpt-last:elements';
const BY_ID = new Map(ELEMENTS.map((e) => [e.id, e]));
export const elementById = (id: string) => BY_ID.get(id);

export const freshElements = (): LastProgress => ({
  left: shuffle(
    ELEMENTS.map((e) => e.id),
    mulberry32(hashString(`elements-${Date.now()}`)),
  ),
  right: 0,
  wrong: 0,
});

export function loadElements(): LastProgress {
  try {
    const v = JSON.parse(localStorage.getItem(STORE) ?? 'null') as LastProgress | null;
    if (v && Array.isArray(v.left)) return { left: v.left.filter((id) => BY_ID.has(id)), right: v.right ?? 0, wrong: v.wrong ?? 0 };
  } catch {
    // A fresh start.
  }
  return freshElements();
}

export function saveElements(p: LastProgress) {
  try {
    localStorage.setItem(STORE, JSON.stringify(p));
  } catch {
    // Not kept, that's all.
  }
}

export { afterAnswer };

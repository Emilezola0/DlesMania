// The periodic table in Spanish (10 December 2026, the owner's request and permission): the 118 elements' Spanish
// names from Wiktionary (CC BY-SA 4.0), each checked in the RAE's dictionary (src/data/es-elements.json,
// scripts/build-es-elements.mjs), on the same table as the Japanese one (src/arcade/elements.ts). All in French
// but the names to learn: an element is shown by its French name and its symbol, the player writes its Spanish one.
import data from '../data/es-elements.json';
import { hashString, mulberry32, shuffle } from '../lib/rng';
import { ELEMENTS, type ChemElement } from './elements';
import { afterAnswer, type LastProgress } from './toTheLast';

export interface EsElement {
  element: ChemElement;
  /** Its name as the RAE writes it first (hidrógeno), then the other spellings it accepts (criptón, cinc…). */
  name: string;
  forms: string[];
  /** Its article: el hidrógeno, la plata. */
  art: 'el' | 'la';
}

type Raw = [number, string, string, ...string[]];
const BY_NUMBER = new Map(ELEMENTS.map((e) => [e.number, e]));
export const ES_ELEMENTS: EsElement[] = (data.elements as Raw[]).map(([number, gender, ...forms]) => ({
  element: BY_NUMBER.get(number)!,
  name: forms[0],
  forms,
  art: gender === 'f' ? 'la' : 'el',
}));
const BY_ID = new Map(ES_ELEMENTS.map((e) => [e.element.id, e]));
export const esElementOf = (id: string) => BY_ID.get(id);
export const ES_ELEMENTS_SOURCE = data.source as string;

/** Typed text as compared: lower case, accents off (a forgotten accent passes: no two names differ by one), letters only, no article. */
const key = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/^\s*(el|la)\s+/, '')
    .replace(/[^a-z]/g, '');
/** Right or not: any spelling the RAE accepts, with or without its article. */
export const esElementRight = (e: EsElement, typed: string) => !!key(typed) && e.forms.some((f) => key(f) === key(typed));
/** Name Them All: every spelling, with its article too. */
export const esElementAliases = (e: EsElement) => [...new Set([...e.forms, ...e.forms.map((f) => `${e.art} ${f}`)])];

const STORE = 'omnidle-es-last:elements';
export const freshEsElements = (): LastProgress => ({
  left: shuffle(
    ES_ELEMENTS.map((e) => e.element.id),
    mulberry32(hashString(`es-elements-${Date.now()}`)),
  ),
  right: 0,
  wrong: 0,
});
export function loadEsElements(): LastProgress {
  try {
    const v = JSON.parse(localStorage.getItem(STORE) ?? 'null') as LastProgress | null;
    if (v && Array.isArray(v.left)) return { left: v.left.filter((id) => BY_ID.has(id)), right: v.right ?? 0, wrong: v.wrong ?? 0 };
  } catch {
    // A fresh start.
  }
  return freshEsElements();
}
export function saveEsElements(p: LastProgress) {
  try {
    localStorage.setItem(STORE, JSON.stringify(p));
  } catch {
    // Not kept, that's all.
  }
}

export { afterAnswer };

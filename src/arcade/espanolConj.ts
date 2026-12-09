// The Spanish conjugation table (9 December 2026, the owner's request and permission): the PCIC's verbs, at their
// level, every form from the verb's English Wiktionary entry (CC BY-SA 4.0), the tenses at the level the PCIC teaches
// them (src/data/es-conj.json, built by scripts/build-es-conj.mjs). Loaded the first time a conjugation page opens.
// The table (src/pages/EspanolConj.tsx), To the Last and Name Them All on it (EspanolConjLast.tsx, EspanolConjName.tsx).
import { hashString, mulberry32, shuffle } from '../lib/rng';
import type { LastProgress } from './toTheLast';

export const CONJ_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
export type ConjLevel = (typeof CONJ_LEVELS)[number];

export interface ConjTense {
  id: string;
  es: string;
  fr: string;
  /** The level the PCIC first teaches it at. */
  level: ConjLevel;
  /** The imperative: five persons (tú, usted, nosotros, vosotros, ustedes). */
  imp?: boolean;
  /** A compound tense: haber in this tense + the participle. */
  aux?: string;
}
export interface ConjVerb {
  /** The infinitive, as the PCIC gives it (« levantarse »): its id. */
  inf: string;
  /** Its French (written by AI, the PCIC's list's). */
  fr: string;
  level: ConjLevel;
  /** « irr », a stem change (« e-ie », « o-ue »…) or its ending (« -ar », « -er », « -ir »). */
  kind: string;
  ger: string;
  pp: string;
  /** Simple tenses: each person's forms (more than one: « hablara / hablase »). */
  simple: Record<string, string[][]>;
}
type Raw = {
  source: string;
  persons: { es: string[]; imp: string[] };
  tenses: ConjTense[];
  haber: Record<string, string>;
  verbs: [string, string, ConjLevel, string, string, string, Record<string, string>][];
};
export interface Conj {
  source: string;
  persons: string[];
  impPersons: string[];
  tenses: ConjTense[];
  verbs: ConjVerb[];
  byInf: Map<string, ConjVerb>;
  haber: Record<string, string[]>;
}

/** A tense's row: each person's forms; none for a person an impersonal verb lacks (llover: only « llueve »). */
const split = (row: string) => row.split('|').map((f) => f.split('/').filter(Boolean));
let loaded: Promise<Conj> | null = null;
export const loadConj = () =>
  (loaded ??= import('../data/es-conj.json').then((m) => {
    const d = m.default as unknown as Raw;
    const verbs = d.verbs.map(([inf, fr, level, kind, ger, pp, t]) => ({
      inf,
      fr,
      level,
      kind,
      ger,
      pp,
      simple: Object.fromEntries(Object.entries(t).map(([k, v]) => [k, split(v)])),
    }));
    return {
      source: d.source,
      persons: d.persons.es,
      impPersons: d.persons.imp,
      // By the level they're learnt at (présent, then imparfait, passé simple, passé composé…).
      tenses: d.tenses.map((t, i) => [t, i] as const).sort((x, y) => levelIndex(x[0].level) - levelIndex(y[0].level) || x[1] - y[1]).map(([t]) => t),
      verbs,
      byInf: new Map(verbs.map((v) => [v.inf, v])),
      haber: Object.fromEntries(Object.entries(d.haber).map(([k, v]) => [k, v.split('|')])),
    };
  }));

export const levelIndex = (l: string) => CONJ_LEVELS.indexOf(l as ConjLevel);
export const isReflexive = (v: ConjVerb) => /(ar|er|ir|ír)se$/.test(v.inf);
const REFLEXIVE = ['me', 'te', 'se', 'nos', 'os', 'se'];

/**
 * A verb's forms in a tense, person by person (each with its other spellings), or null when it has none there (a
 * verb whose Wiktionary entry gives no imperative). Compound tenses: haber + the participle (me he levantado).
 */
export function formsOf(c: Conj, v: ConjVerb, t: ConjTense): string[][] | null {
  if (!t.aux) return v.simple[t.id] ?? null;
  const aux = c.haber[t.aux];
  if (!aux || !v.pp) return null;
  const pp = v.pp.split('/')[0];
  const has = v.simple.pres;
  return aux.map((h, i) => (has && !has[i]?.length ? [] : [`${isReflexive(v) ? `${REFLEXIVE[i]} ` : ''}${h} ${pp}`]));
}
export const personsOf = (c: Conj, t: ConjTense) => (t.imp ? c.impPersons : c.persons);

// ── The families of the table: how a verb is conjugated ──

export const KIND_ORDER = ['-ar', '-er', '-ir', 'c-qu', 'g-gu', 'c-z', 'g-j', 'gu-gü', 'e-ie', 'i-ie', 'e-ye', 'o-ue', 'o-hue', 'u-ue', 'e-i', 'c-zc', 'irr'];
const SPELLING = ['c-qu', 'g-gu', 'c-z', 'g-j', 'gu-gü'];
export const kindRank = (k: string) => {
  const i = KIND_ORDER.indexOf(k);
  return i < 0 ? KIND_ORDER.length - 1.5 : i;
};
export function kindName(k: string): string {
  if (k === 'irr') return 'Irréguliers';
  if (k.startsWith('-')) return `Réguliers en ${k}`;
  const [a, b] = k.split('-');
  if (k === 'c-zc') return 'c → zc devant a et o';
  if (SPELLING.includes(k)) return `Orthographe : ${a} → ${b}`;
  return `Radical qui change : ${a} → ${b}`;
}
export function kindExample(k: string): string {
  return (
    {
      '-ar': 'hablar : hablo, hablas…',
      '-er': 'comer : como, comes…',
      '-ir': 'vivir : vivo, vives…',
      'c-qu': 'tocar : toqué',
      'g-gu': 'llegar : llegué',
      'c-z': 'empezar : empecé ; vencer : venzo',
      'g-j': 'coger : cojo',
      'gu-gü': 'averiguar : averigüé',
      'e-ie': 'pensar : pienso ; sentir : siento',
      'i-ie': 'adquirir : adquiero',
      'e-ye': 'errar : yerro',
      'o-ue': 'contar : cuento ; dormir : duermo',
      'o-hue': 'oler : huelo',
      'u-ue': 'jugar : juego',
      'e-i': 'pedir : pido',
      'c-zc': 'conocer : conozco',
      irr: 'ser, ir, tener, hacer…',
    } as Record<string, string>
  )[k] ?? '';
}
/** Each family's colour (the table's bands), as a CSS hue. */
export const kindHue = (k: string) =>
  ({ '-ar': 205, '-er': 150, '-ir': 95, 'c-qu': 185, 'g-gu': 175, 'c-z': 170, 'g-j': 165, 'gu-gü': 160, 'e-ie': 35, 'i-ie': 40, 'e-ye': 45, 'o-ue': 15, 'o-hue': 20, 'u-ue': 25, 'e-i': 320, 'c-zc': 280, irr: 0 })[k] ?? 50;

// ── Typed answers: accents count, a bit ──

/** As compared: lower case, spaces tidied. */
const clean = (s: string) => s.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
/** Without accents (ñ kept apart: « año » is not « ano »). */
export const bare = (s: string) => clean(s).replace(/[áàä]/g, 'a').replace(/[éèë]/g, 'e').replace(/[íìï]/g, 'i').replace(/[óòö]/g, 'o').replace(/[úùü]/g, 'u');

/** Every form of a verb, across its tenses, as written: « hablo » is a form of hablar, « habló » another. */
export function allForms(c: Conj, v: ConjVerb): Set<string> {
  const s = new Set<string>();
  for (const t of c.tenses) for (const p of formsOf(c, v, t) ?? []) for (const f of p) s.add(clean(f));
  return s;
}

export type Verdict = 'right' | 'accent' | 'other' | 'wrong';
/**
 * A typed form against the person's forms: right as written; « accent » when only its accents differ and what was
 * typed is no form of this verb (« estas » for estás: right, the accent shown); « other » when it is another of its
 * forms (« hablo » for habló: the present, not the past), wrong then.
 */
export function judge(wants: string[], typed: string, verbForms: Set<string>): Verdict {
  const t = clean(typed);
  if (!t) return 'wrong';
  if (wants.some((w) => clean(w) === t)) return 'right';
  if (wants.some((w) => bare(w) === bare(t))) return verbForms.has(t) ? 'other' : 'accent';
  return 'wrong';
}

// ── To the Last on the table: every verb of the chosen levels in one tense, a person drawn each time ──

export const conjBoardId = (tense: string, level: string) => `${tense}-${level.toLowerCase()}`;
/** The verbs of a level and the ones before it that have the tense. */
export const boardVerbs = (c: Conj, t: ConjTense, level: string, only = false) =>
  c.verbs.filter((v) => (only ? v.level === level : levelIndex(v.level) <= levelIndex(level)) && formsOf(c, v, t)?.some((p) => p.length));
/** The persons a verb has in a tense (all but for an impersonal verb). */
export const personsHad = (c: Conj, v: ConjVerb, t: ConjTense) => (formsOf(c, v, t) ?? []).flatMap((p, i) => (p.length ? [i] : []));

const storeKey = (id: string) => `omnidle-es-conj-last:${id}`;
export const conjLastKey = (id: string) => `es-conj-last:${id}`;
export const conjNameKey = (id: string) => `ntl:es-conj-${id}`;
export const freshConjLast = (id: string, verbs: ConjVerb[]): LastProgress => ({
  left: shuffle(
    verbs.map((v) => v.inf),
    mulberry32(hashString(`${id}-${Date.now()}`)),
  ),
  right: 0,
  wrong: 0,
});
export function loadConjLast(id: string, verbs: ConjVerb[]): LastProgress {
  const ids = new Set(verbs.map((v) => v.inf));
  try {
    const v = JSON.parse(localStorage.getItem(storeKey(id)) ?? 'null') as LastProgress | null;
    if (v && Array.isArray(v.left)) return { left: v.left.filter((x) => ids.has(x)), right: v.right ?? 0, wrong: v.wrong ?? 0 };
  } catch {
    // A fresh start.
  }
  return freshConjLast(id, verbs);
}
export function saveConjLast(id: string, p: LastProgress) {
  try {
    localStorage.setItem(storeKey(id), JSON.stringify(p));
  } catch {
    // Not kept.
  }
}
/** The person asked for a verb this time (drawn again each time it comes back). */
export const personFor = (inf: string, asked: number, persons: number) => mulberry32(hashString(`${inf}:${asked}`))() * persons | 0;

/** The chosen tense and level, kept on this device. */
const PICK_KEY = 'omnidle-es-conj-pick';
export function loadPick(): { tense: string; level: ConjLevel } {
  try {
    const v = JSON.parse(localStorage.getItem(PICK_KEY) ?? 'null') as { tense?: string; level?: ConjLevel } | null;
    if (v?.tense && v.level && CONJ_LEVELS.includes(v.level)) return { tense: v.tense, level: v.level };
  } catch {
    // The first ones.
  }
  return { tense: 'pres', level: 'A1' };
}
export function savePick(p: { tense: string; level: string }) {
  try {
    localStorage.setItem(PICK_KEY, JSON.stringify(p));
  } catch {
    // Not kept.
  }
}

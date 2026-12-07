// Spanish grammar (7 December 2026, the owner's request): the grammar points of the Instituto Cervantes' Plan Curricular
// (PCIC, « Niveles de referencia para el español », Gramática, A1 to C2) with the PCIC's own examples, in
// src/data/es-grammar.json (built by scripts/build-es-grammar.mjs). Their French (each point's title, the examples'
// translations, the part of a sentence the games ask and the wrong answers offered in its place) is written by AI, shown
// as such. A big file: loaded the first time a grammar page opens.
import { shuffle } from '../lib/rng';

export interface EsGrammarExample {
  /** The PCIC's Spanish. */
  es: string;
  fr?: string;
  /** The part the point is about, [start, end) in `es`: the games ask it. */
  gap?: [number, number];
  /** The wrong answers offered in its place. */
  wrong?: string[];
  /** Other right answers (« le » for « lo » when it's a man, Spain's accepted leísmo): accepted when typed, never offered. */
  also?: string[];
  /** A form the PCIC marks as wrong (*). */
  bad?: boolean;
}
export interface EsGrammarPoint {
  id: string;
  level: string;
  chapter: string;
  /** Its heading in the PCIC, in Spanish. */
  es: string;
  fr: string;
  examples: EsGrammarExample[];
}
type Data = { source: string; levels: { level: string; points: Omit<EsGrammarPoint, 'level'>[] }[] };

export interface EsGrammar {
  source: string;
  /** Every point, A1 to C2, in the PCIC's order. */
  points: EsGrammarPoint[];
  byId: Map<string, EsGrammarPoint>;
  /** The levels with points in French. */
  levels: string[];
}

let loaded: Promise<EsGrammar> | null = null;
export const loadEsGrammar = () =>
  (loaded ??= import('../data/es-grammar.json').then((m) => {
    const d = m.default as unknown as Data;
    const points = d.levels.flatMap((l) => l.points.map((p) => ({ ...p, level: l.level })));
    return { source: d.source, points, byId: new Map(points.map((p) => [p.id, p])), levels: d.levels.filter((l) => l.points.length).map((l) => l.level) };
  }));

/** A sentence the games ask: its point, the example, and what goes in the gap. */
export interface EsGap {
  /** "a1-12#0": the point and the example's place. */
  key: string;
  point: EsGrammarPoint;
  ex: EsGrammarExample;
  answer: string;
}
/** The sentences with a gap of these points. */
export const gapsOf = (points: EsGrammarPoint[]): EsGap[] =>
  points.flatMap((point) => point.examples.flatMap((ex, i) => (ex.gap ? [{ key: `${point.id}#${i}`, point, ex, answer: ex.es.slice(ex.gap[0], ex.gap[1]) }] : [])));

/** The four answers offered: the right one and three wrong ones, shuffled. */
export const gapOptions = (g: EsGap, rand: () => number = Math.random) => shuffle([g.answer, ...(g.ex.wrong ?? []).slice(0, 3)], rand);

/** As typed: lower case, the spaces tidied, the ¿ ¡ and the last full stop or comma off. */
const tidy = (s: string) =>
  s
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[¿¡]+/, '')
    .replace(/[.,;:!?]+$/, '')
    .trim();
/** Without accents (ñ as n too: a French keyboard has none). */
const plain = (s: string) => tidy(s).normalize('NFD').replace(/[̀-ͯ]/g, '');

/**
 * A typed answer (the gap's answer or one of its other right ones): right, right but for its accents (« cuantos » for
 * « cuántos »: shown, still right), or wrong. When the accent is what the point is about (one of the wrong answers is
 * the answer without it: « Cuantos » offered against « Cuántos », « escuchandola » against « escuchándola »), leaving it
 * out is wrong, for the other right answers too.
 */
export function gapTyped(g: EsGap, typed: string): 'right' | 'accents' | 'wrong' {
  const t = tidy(typed);
  if (!t) return 'wrong';
  const right = [g.answer, ...(g.ex.also ?? [])];
  if (right.some((a) => tidy(a) === t)) return 'right';
  const wrong = g.ex.wrong ?? [];
  if (wrong.some((w) => tidy(w) === t || plain(w) === plain(g.answer))) return 'wrong';
  return right.some((a) => plain(a) === plain(typed)) ? 'accents' : 'wrong';
}

/** Not the same sentence again soon, nor the same point twice in a row. */
export function drawGap(gaps: EsGap[], recent: string[], rand: () => number = Math.random): EsGap {
  const last = recent[0]?.split('#')[0];
  const fresh = gaps.filter((g) => !recent.includes(g.key) && g.point.id !== last);
  const pool = fresh.length ? fresh : gaps;
  return pool[Math.floor(rand() * pool.length)];
}

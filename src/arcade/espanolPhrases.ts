// Spanish phrases (7 December 2026, the owner's request): what the Instituto Cervantes' Plan Curricular (PCIC, Funciones,
// A1 to C2) gives to greet, ask, thank, give an opinion…, in src/data/es-phrases.json (built by
// scripts/build-es-phrases.mjs). Their French is written by AI, shown as such. Loaded the first time a phrases page opens.
import { shuffle } from '../lib/rng';

export interface EsPhrase {
  id: string;
  level: string;
  /** Its function in the PCIC (« 5.4 », « 1.2.1 »). */
  fun: string;
  /** The Spanish, turn by turn: an exchange has the other speaker's turn first, in brackets. */
  es: string[];
  fr: string[];
}
export interface EsPhraseName {
  es: string;
  fr: string;
}
type Data = { source: string; levels: string[]; names: Record<string, EsPhraseName>; phrases: EsPhrase[] };

export interface EsPhrases {
  source: string;
  /** The levels in French. */
  levels: string[];
  /** The families (« 5 »), functions (« 5.4 ») and sub-functions (« 4.7.1 »), in Spanish and French. */
  names: Record<string, EsPhraseName>;
  phrases: EsPhrase[];
}

let loaded: Promise<EsPhrases> | null = null;
export const loadEsPhrases = () => (loaded ??= import('../data/es-phrases.json').then((m) => m.default as unknown as Data));

/** A phrase's family (« 5 ») and function (« 5.4 », the sub-function's own when it has one). */
export const familyOf = (p: EsPhrase) => p.fun.split('.')[0];
export const functionOf = (p: EsPhrase) => p.fun.split('.').slice(0, 2).join('.');

/** Whether a turn is the other speaker's (« [¿Qué hora es?] »), and its words without the brackets. */
export const isPrompt = (turn: string) => /^\[.*\]$/.test(turn);
export const unbracket = (turn: string) => turn.replace(/^\[(.*)\]$/, '$1');
/** The whole phrase, to be said aloud or shown on one line. */
export const spoken = (turns: string[]) => turns.map(unbracket).join(' ');

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

export interface EsPhraseQuestion {
  phrase: EsPhrase;
  /** Spanish shown, French to find; or the other way round. */
  toFrench: boolean;
  /** Four phrases: the right one among them. */
  options: EsPhrase[];
}

/**
 * A phrase not asked lately, and three others of its level to choose from: from other functions (two ways of saying the
 * same thing are in the same function), its own family first (closer, so harder), never one that reads the same.
 */
export function phraseQuestion(pool: EsPhrase[], recent: string[], rand: () => number = Math.random): EsPhraseQuestion {
  const fresh = pool.filter((p) => !recent.includes(p.id));
  const from = fresh.length ? fresh : pool;
  const phrase = from[Math.floor(rand() * from.length)];
  const toFrench = rand() < 0.5;
  const side = (p: EsPhrase) => norm((toFrench ? p.fr : p.es).join(' '));
  const taken = new Set([side(phrase), norm(phrase.fr.join(' ')), norm(phrase.es.join(' '))]);
  const others = pool.filter((p) => p.level === phrase.level && functionOf(p) !== functionOf(phrase));
  const near = shuffle(
    others.filter((p) => familyOf(p) === familyOf(phrase)),
    rand,
  );
  const far = shuffle(
    others.filter((p) => familyOf(p) !== familyOf(phrase)),
    rand,
  );
  // An exchange against exchanges, a phrase against phrases, when there are enough.
  const shape = (p: EsPhrase) => (p.es.length > 1) === (phrase.es.length > 1);
  const wrong: EsPhrase[] = [];
  for (const p of [...near.filter(shape), ...far.filter(shape), ...near, ...far]) {
    if (wrong.length >= 3) break;
    const k = side(p);
    if (taken.has(k)) continue;
    taken.add(k);
    wrong.push(p);
  }
  return { phrase, toFrench, options: shuffle([phrase, ...wrong], rand) };
}

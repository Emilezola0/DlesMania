// The accents (« Les accents », 10 December 2026): a PCIC word (src/data/es-vocab.json) shown without its written
// accent, the player picks the vowel that carries it, or none. Once answered: the word cut into syllables, the
// stressed one, and the RAE's rule (Ortografía, « La tilde »): agudas take one ending in a vowel, -n or -s; llanas
// ending in anything else; esdrújulas always; an i or u stressed next to another vowel (a hiatus) always.
// Only the words the rules explain take part: each one's written accent must be what the rules give from its stress
// (the diacritic ones, él/el, más/mas, and those whose unaccented form is another word of the list, are left out, with
// the one-syllable words, the -mente adverbs and the foreign spellings, where the rules say little).
import { ES_WORDS, type EsEntry } from './espanol';

const ACCENTED: Record<string, string> = { á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u' };
const PLAIN_TO_ACCENTED: Record<string, string> = { a: 'á', e: 'é', i: 'í', o: 'ó', u: 'ú' };
const STRONG = new Set(['a', 'e', 'o', 'á', 'é', 'ó']);
const WEAK = new Set(['i', 'u', 'ü']);
const isVowelChar = (c: string) => STRONG.has(c) || WEAK.has(c) || c === 'í' || c === 'ú';

/** The word without its written accent (ü and ñ kept). */
export const stripTilde = (w: string) => [...w].map((c) => ACCENTED[c] ?? c).join('');

/** Which letters are vowels as said (the u of que, qui, gue, gui is silent). */
function vowelMask(w: string): boolean[] {
  const cs = [...w];
  return cs.map((c, i) => {
    if (!isVowelChar(c)) return false;
    if (c === 'u' && i > 0 && (cs[i - 1] === 'q' || (cs[i - 1] === 'g' && /[eéií]/.test(cs[i + 1] ?? '')))) return false;
    return true;
  });
}

/** The vowel groups said as one (diphthongs, triphthongs): [start, end] letter positions of each syllable's nucleus. */
function nuclei(w: string): [number, number][] {
  const cs = [...w];
  const v = vowelMask(w);
  const out: [number, number][] = [];
  for (let i = 0; i < cs.length; i++) {
    if (!v[i]) continue;
    const last = out[out.length - 1];
    if (last && last[1] === i - 1) {
      const a = cs[i - 1];
      const b = cs[i];
      // Two strong vowels, or a stressed i or u beside another vowel: two syllables (a hiatus).
      const split = (STRONG.has(a) && STRONG.has(b)) || a === 'í' || a === 'ú' || b === 'í' || b === 'ú';
      if (!split) {
        last[1] = i;
        continue;
      }
    }
    out.push([i, i]);
  }
  return out;
}

/** Consonant pairs that start a syllable together (pla-to, li-bro). */
const ONSETS = new Set(['pl', 'pr', 'bl', 'br', 'cl', 'cr', 'dr', 'fl', 'fr', 'gl', 'gr', 'tr', 'kr']);
/** The word cut into its syllables (can-ción). Digraphs ch, ll, rr and qu/gu stay whole. */
export function syllables(w: string): string[] {
  const cs = [...w];
  const ns = nuclei(w);
  if (ns.length < 2) return [w];
  const cuts: number[] = [];
  for (let k = 0; k < ns.length - 1; k++) {
    const from = ns[k][1] + 1;
    const to = ns[k + 1][0];
    // The consonants between two nuclei, digraphs as one.
    const units: [number, string][] = [];
    for (let i = from; i < to; i++) {
      const two = cs[i] + (cs[i + 1] ?? '');
      if (i + 1 < to && (two === 'ch' || two === 'll' || two === 'rr')) {
        units.push([i, two]);
        i++;
      } else if (cs[i] === 'u' && i > from && (cs[i - 1] === 'q' || cs[i - 1] === 'g')) {
        // The silent u of que, gui goes with its q or g.
        units[units.length - 1][1] += 'u';
      } else units.push([i, cs[i]]);
    }
    const n = units.length;
    const pair = (a: number) => ONSETS.has(units[a][1] + units[a + 1][1]);
    // How many consonants go with the next syllable.
    const next = n === 0 ? 0 : n === 1 ? 1 : n === 2 ? (pair(0) ? 2 : 1) : n === 3 ? (pair(1) ? 2 : 1) : 2;
    cuts.push(n === 0 ? to : units[n - next][0]);
  }
  const out: string[] = [];
  let at = 0;
  for (const c of cuts) {
    out.push(cs.slice(at, c).join(''));
    at = c;
  }
  out.push(cs.slice(at).join(''));
  return out;
}

export type Stress = 'aguda' | 'llana' | 'esdrújula' | 'sobresdrújula';
const STRESS_FR: Record<Stress, string> = {
  aguda: 'aguda (sur la dernière syllabe)',
  llana: 'llana (sur l’avant-dernière)',
  esdrújula: 'esdrújula (sur l’antépénultième)',
  sobresdrújula: 'sobresdrújula (avant l’antépénultième)',
};
/** Ends in a vowel, or a vowel and one -n or -s (a final y counts as a consonant, -ps or -ts too). */
const endsVowelNS = (w: string) => /[aeiouáéíóú][ns]?$/.test(w);

export interface Accent {
  entry: EsEntry;
  /** The word without its accent, as shown. */
  bare: string;
  /** Where the written accent goes in it (a letter position), or -1 for none. */
  at: number;
  syllables: string[];
  /** The stressed syllable (an index in syllables). */
  stressed: number;
  stress: Stress;
  /** Why it has a written accent or not, in French. */
  why: string;
}

/** What the rules give for a word as written; null when they don't explain it. */
export function analyse(entry: EsEntry): Accent | null {
  const w = entry.text;
  const cs = [...w];
  const marks = cs.map((c, i) => (c in ACCENTED ? i : -1)).filter((i) => i >= 0);
  if (marks.length > 1) return null;
  const ns = nuclei(w);
  if (ns.length < 2) return null;
  const at = marks[0] ?? -1;
  // The stressed nucleus: the one with the written accent, or the one the rules give.
  const sylls = syllables(w);
  if (sylls.join('') !== w || sylls.length !== ns.length) return null;
  const fromEnd = at >= 0 ? ns.length - 1 - ns.findIndex(([a, b]) => at >= a && at <= b) : endsVowelNS(w) ? 1 : 0;
  const stress: Stress = fromEnd === 0 ? 'aguda' : fromEnd === 1 ? 'llana' : fromEnd === 2 ? 'esdrújula' : 'sobresdrújula';
  const hiatus = at >= 0 && (cs[at] === 'í' || cs[at] === 'ú') && (isVowelChar(cs[at - 1] ?? '') || isVowelChar(cs[at + 1] ?? ''));
  const ruleWants = stress === 'aguda' ? endsVowelNS(w) : stress === 'llana' ? !endsVowelNS(w) : true;
  const end = /[aeiouáéíóú]$/.test(w) ? 'une voyelle' : `-${w.endsWith('ch') ? 'ch' : cs[cs.length - 1]}`;
  let why: string;
  if (hiatus) why = `Un ${cs[at]} accentué à côté d’une autre voyelle (un hiatus) prend toujours l’accent écrit, quelle que soit la règle.`;
  else if (at < 0 && ruleWants) return null;
  else if (at >= 0 && !ruleWants) return null;
  else if (stress === 'aguda') why = ruleWants ? `Aguda finie par ${end} : accent écrit.` : `Aguda finie par ${end} (ni voyelle, ni -n, ni -s) : pas d’accent écrit.`;
  else if (stress === 'llana') why = ruleWants ? `Llana finie par ${end} (ni voyelle, ni -n, ni -s) : accent écrit.` : `Llana finie par ${end} : pas d’accent écrit, c’est le cas le plus courant.`;
  else why = `Les ${stress}s prennent toujours l’accent écrit.`;
  return { entry, bare: stripTilde(w), at, syllables: sylls, stressed: sylls.length - 1 - fromEnd, stress, why: `${STRESS_FR[stress][0].toUpperCase()}${STRESS_FR[stress].slice(1)}. ${why}` };
}

/** Where a vowel is in the bare word, its accent put on: the word as the player's pick writes it. */
export const withTildeAt = (bare: string, at: number) => (at < 0 ? bare : [...bare].map((c, i) => (i === at ? (PLAIN_TO_ACCENTED[c] ?? c) : c)).join(''));
/** The letters a player may pick (the vowels as said; not the silent u, not the ü). */
export const pickable = (bare: string) => vowelMask(bare).map((v, i) => v && [...bare][i] in PLAIN_TO_ACCENTED);

const TEXTS = new Set(ES_WORDS.map((e) => e.text));
/** A word the game may ask: letters only, not foreign-looking, no -mente, no other word of the list its bare form. */
function playable(e: EsEntry): Accent | null {
  const w = e.text;
  if (!/^[a-záéíóúüñ]+$/.test(w) || /[kw]|zz|ss|tt|sh|ck|[^aeiouáéíóú]y$|mente$/.test(w)) return null;
  // An h between vowels may or may not part them: left out.
  if (/[aeoáéó]h[iu]|[iu]h[aeoáéó]/.test(w)) return null;
  const bare = stripTilde(w);
  if (bare !== w && TEXTS.has(bare)) return null;
  if (bare === w && ES_WORDS.some((o) => o.text !== w && stripTilde(o.text) === w)) return null;
  return analyse(e);
}

const BY_LEVEL = new Map<string, { marked: Accent[]; plain: Accent[] }>();
/** A level's words for the game: those with a written accent, and those without. */
export function accentWords(level: string) {
  let got = BY_LEVEL.get(level);
  if (!got) {
    const seen = new Set<string>();
    const all = ES_WORDS.filter((e) => e.level === level && !seen.has(e.text) && seen.add(e.text))
      .map(playable)
      .filter((a): a is Accent => !!a);
    got = { marked: all.filter((a) => a.at >= 0), plain: all.filter((a) => a.at < 0) };
    BY_LEVEL.set(level, got);
  }
  return got;
}

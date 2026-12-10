// The dictation (« Dictée », 10 December 2026, the Spanish section's answer to the Japanese « Écrire »): the
// browser's Spanish voice says a word of a level (a noun with its article), the player writes it. Every word is the
// PCIC's (src/data/es-vocab.json). An accent forgotten passes, unless it makes another word of the list (papa ≠ papá),
// like the conjugation games; a word of the list that sounds the same passes too (hola, ola: h is silent, b and v,
// ll and y, c and z sound alike), the expected one shown, since nothing tells them apart by ear.
import { ES_WORDS, shortMeaning, withArticle, type EsEntry } from './espanol';

/** The words a level's dictation says: written with letters only (no « ¡hola! », no « guapo/a », no « DVD »). */
export const dictationWords = (level: string) => ES_WORDS.filter((e) => e.level === level && /^[a-záéíóúüñ]+( [a-záéíóúüñ]+)*$/.test(e.text));

/** What the voice says: a noun with its article (la ola, so it isn't hola), one for both genders without. */
export const dictationSaid = (e: EsEntry) => (e.gender && e.gender !== 'mf' ? withArticle(e) : e.text);

/** Lower case, the punctuation off, single spaces. */
const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFC')
    .replace(/[¡!¿?.,;:"«»()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const noArticle = (s: string) => s.replace(/^(el|la|los|las|un|una|unos|unas) /, '');
/** Accents off (ü too), ñ kept: « árbol » → « arbol », « año » stays. */
export const unaccented = (s: string) => s.normalize('NFD').replace(/[̀-̂̄-ͯ]/g, '').normalize('NFC');

/**
 * How a word sounds, roughly: h is silent, b and v alike, ll and y alike (a final y is a vowel), c before e and i,
 * z and s alike (as a voice from the Americas says them), que and qui with a k, gue and gui with a hard g, ge and gi
 * with a j. The written accent stays: it moves the stress (papa, papá).
 */
export function soundKey(s: string): string {
  return norm(s)
    .replace(/ch/g, '§')
    .replace(/h/g, '')
    .replace(/qu(?=[eéií])/g, 'k')
    .replace(/gu(?=[eéií])/g, 'G')
    .replace(/gü/g, 'gu')
    .replace(/g(?=[eéií])/g, 'j')
    .replace(/G/g, 'g')
    .replace(/c(?=[eéií])/g, 's')
    .replace(/z/g, 's')
    .replace(/c/g, 'k')
    .replace(/v/g, 'b')
    .replace(/ll/g, 'y')
    .replace(/y(?![aeiouáéíóú])/g, 'i');
}

/** The PCIC's words by how they're written (another word the player may have meant). */
const BY_TEXT = new Map<string, EsEntry>();
for (const e of ES_WORDS) if (!BY_TEXT.has(e.text)) BY_TEXT.set(e.text, e);

export interface DictationVerdict {
  right: boolean;
  /** What was written, as compared (lower case, its article off). */
  typed: string;
  /** Why it passed or didn't, when it isn't plain (an accent, another word). */
  note?: string;
}

/** Whether what was written is the word said (its article may be written or not). */
export function judgeDictation(e: EsEntry, raw: string): DictationVerdict {
  const want = norm(e.text);
  const full = norm(raw);
  const typed = full === want ? full : noArticle(full);
  if (!typed) return { right: false, typed };
  if (typed === want) return { right: true, typed };
  const other = BY_TEXT.get(typed);
  const otherSaid = other && other.text !== e.text ? `« ${other.text} » (${shortMeaning(other.meaning, 1)})` : null;
  // Another word of the list that sounds the same: nothing tells them apart by ear.
  if (otherSaid && soundKey(typed) === soundKey(want)) return { right: true, typed, note: `${otherSaid} se dit pareil : ici, c’était « ${e.text} ».` };
  if (unaccented(typed) === unaccented(want)) {
    if (otherSaid) return { right: false, typed, note: `${otherSaid} est un autre mot : l’accent compte.` };
    return { right: true, typed, note: `Attention à l’accent : « ${e.text} ».` };
  }
  return { right: false, typed };
}

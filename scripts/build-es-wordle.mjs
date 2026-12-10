// The Spanish Wordle's accepted guesses (10 December 2026, the owner's request), as tiles: upper case, accents off
// (ü too), Ñ a letter of its own, 4 to 8 letters. The words to find are the PCIC's own (src/data/es-vocab.json, picked
// in src/arcade/wordleEs.ts, which knows them already); a guess may also be:
//   · a word of the PCIC's own Spanish: its lists as written there (« claros »), its expressions, its grammar's
//     examples (src/data/es-grammar.json) and its functions' phrases (scripts/data/es/phrases-pcic.json), in lower
//     case (names aside);
//   · a form of the conjugation table (src/data/es-conj.json: Wiktionary's, CC BY-SA 4.0);
//   · a PCIC noun's plural, by the usual rules (the RAE's);
//   · an adjective's other forms (alto → alta, altos, altas; joven → jóvenes): any PCIC word that isn't a noun and ends
//     like an adjective, but for the adverbs, numbers and such (INVARIABLE: « cuatro », « despacio », « pero » get none);
//     a participle's other forms only when the PCIC shows them (hablada; « sido » gets none).
// Each form keeps the word it comes from (TENGO → tener), to show its French beside it. Writes src/data/es-wordle.json.
//   node scripts/build-es-wordle.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const MIN = 4;
const MAX = 8;

/** Accents off (ü too), ñ kept. */
const plain = (s) => s.normalize('NFD').replace(/[̀-̂̄-ͯ]/g, '').normalize('NFC');
/** As tiles: « árbol » → ARBOL, « año » → AÑO. */
const tiles = (s) => plain(s.toLowerCase()).toUpperCase();
const fits = (t) => t.length >= MIN && t.length <= MAX && /^[A-ZÑ]+$/.test(t);
const WORD = /^[a-záéíóúüñ]+$/;

const vocab = read('src/data/es-vocab.json');
const conj = read('src/data/es-conj.json');
const entries = vocab.levels.flatMap((L) => L.words.map(([text, , , gender]) => ({ text, gender })));
/** The PCIC's words as tiles: the app knows them (the words to find), so they're not written again. */
const entryTiles = new Set(entries.filter((e) => WORD.test(e.text)).map((e) => tiles(e.text)));
const entryText = new Set(entries.map((e) => e.text));

// ----- every word the PCIC's own Spanish writes, in lower case -----
/** A text's words: split on spaces and slashes, the punctuation around them off; a piece with a hyphen (« cant-o ») isn't one. */
const wordsIn = (s) =>
  s
    .split(/[\s/]+/)
    .map((w) => w.replace(/^[¿¡«"“'(\[….,;:!?]+|[»"”')\].,;:!?…]+$/g, ''))
    .filter((w) => WORD.test(w));
const seen = new Set();
const see = (s) => wordsIn(s).forEach((w) => seen.add(w));
for (const [w] of read('scripts/data/es/vocab-pcic.json')) see(w);
for (const e of entries) see(e.text);
for (const L of read('src/data/es-grammar.json').levels)
  for (const p of L.points) for (const ex of p.examples ?? []) if (ex.es && !ex.es.includes('*')) see(ex.es);
for (const p of read('scripts/data/es/phrases-pcic.json').phrases) for (const turn of p.es) see(turn);
const seenTiles = new Set([...seen].map(tiles));

// ----- the forms, each with the word it comes from -----
/** source → its forms, as tiles. */
const forms = new Map();
const addForm = (source, form) => {
  const t = tiles(form);
  if (!fits(t)) return;
  if (!forms.has(source)) forms.set(source, new Set());
  forms.get(source).add(t);
};

// The conjugation table: every form (« me levanto »: levanto), the gerund, the participle (its other forms below).
const conjTiles = new Set();
const verbs = new Set();
for (const [inf, , , , ger, pp, tenses] of conj.verbs) {
  verbs.add(inf);
  for (const f of [...Object.values(tenses).flatMap((row) => row.split(/[|/ ]/)), ...ger.split(/[/ ]/), ...pp.split('/')])
    if (WORD.test(f)) {
      addForm(inf, f);
      conjTiles.add(tiles(f));
    }
  // A verb the PCIC doesn't list on its own (taken from its expressions): its infinitive too.
  if (!entryText.has(inf)) addForm(inf, inf);
}

/** Vowel groups: about the syllables (« dios »: one, « país »: one too, which is all the rules below need). */
const groups = (w) => w.match(/[aeiouáéíóúü]+/g) ?? [];
/** The written accent is on the last syllable (autobús, país, café). */
const lastStressed = (w) => /[áéíóú]/.test(groups(w).at(-1) ?? '');
/** A noun's plural(s), by the RAE's rules (accents don't matter here: tiles have none). */
function plurals(w) {
  const p = plain(w);
  if (/[aeiou]$/.test(p)) return /[íú]$/.test(w) ? [`${p}s`, `${p}es`] : [`${p}s`];
  // -s, -x: unchanged unless a single syllable or stressed on the last one (lunes, crisis; mes → meses, autobús → autobuses).
  if (/[sx]$/.test(p)) return groups(w).length === 1 || lastStressed(w) ? [`${p}es`] : [p];
  if (/z$/.test(p)) return [`${p.slice(0, -1)}ces`];
  // -y after a vowel: rey → reyes; a borrowed word, jersey → jerséis.
  if (/[aeiou]y$/.test(p)) return groups(w).length === 1 ? [`${p}es`] : [`${p.slice(0, -1)}is`];
  if (/(ch|sh)$/.test(p)) return [`${p}es`];
  // Two consonants at the end (a borrowed word: test, récord, camping): -s.
  if (/[^aeiou][^aeiou]$/.test(p)) return [`${p}s`];
  if (/[lrndj]$/.test(p)) return [`${p}es`];
  // club → clubes or clubs; the other borrowed endings (chef, chat, módem, déficit): -s.
  if (/b$/.test(p)) return [`${p}es`, `${p}s`];
  return [`${p}s`];
}
const nounPlural = new Set();
for (const { text, gender } of entries)
  if (WORD.test(text) && gender && !/pl$/.test(gender))
    for (const pl of plurals(text)) {
      addForm(text, pl);
      nounPlural.add(tiles(pl));
    }

// The PCIC shows a word inflected somewhere: a form of it written in its Spanish that isn't also a PCIC word, a verb's
// form or a noun's plural, which would prove nothing (« coma » is comer's, « peras » the fruit's).
const proves = (form) => {
  const t = tiles(form);
  return seenTiles.has(t) && !entryTiles.has(t) && !conjTiles.has(t) && !nounPlural.has(t);
};
/**
 * The PCIC's words that are no noun and end like an adjective but take no other form: adverbs, prepositions,
 * conjunctions, pronouns, interjections, numbers (cinco, once), and the few nouns for both genders it lists with none.
 * Drawn up from every such word of the list (10 December 2026): a word added later may need its place here.
 */
const INVARIABLE = new Set(
  `bien mal sin con por según ante entre desde hasta hacia para contra durante mediante delante adelante enfrente aparte través
   aquí allí ahí acá allá ayer anteayer anoche hoy siempre nunca también recién aún donde dónde adónde cuándo como cómo luego pronto
   despacio dentro adentro debajo abajo incluso excepto salvo tampoco acaso antaño algo nadie alguien nada porque aunque
   sino pero que qué hace vale gran san socorro conmigo contigo consigo cero cuatro cinco siete ocho nueve diez once doce
   trece catorce quince veinte cien dieciocho veinticuatro veinticinco veintiocho otorrino copiloto amateur gay`.split(/\s+/),
);
let adjectives = 0;
for (const { text, gender } of entries) {
  if (!WORD.test(text) || (gender && gender !== 'mf') || verbs.has(text) || plain(text).length < 3) continue;
  // A gerund (andando) or a verb the table doesn't have (pasarse) takes none either.
  if (INVARIABLE.has(text) || /(ando|iendo|yendo)$/.test(text) || /(ar|er|ir|ír)se$/.test(text)) continue;
  const p = plain(text);
  let set;
  /** The forms of which one must be seen in the PCIC; none: the word's ending is enough. */
  let proof = null;
  if (/o$/.test(p)) {
    // alto, simpático, cansado: -a, -os, -as. A noun for both genders (el/la testigo) only if the PCIC shows it.
    const stem = p.slice(0, -1);
    set = [`${stem}a`, `${p}s`, `${stem}as`];
    if (gender) proof = set;
  } else if (/(or|ón|án|ín|és|ol)$/.test(text)) {
    // trabajador, burlón, alemán, francés, español: their feminine only if the PCIC shows it (« mejor » has none), but
    // -or's plural anyway (mejores, superiores).
    const fem = [`${p}a`, `${p}as`];
    set = fem.some(proves) ? [...fem, ...plurals(text)] : /or$/.test(text) && !gender ? plurals(text) : [];
  } else if (!gender) {
    // grande, azul, feliz, joven, egoísta, marroquí: an adjective's ending; any other, if the PCIC shows its plural.
    set = plurals(text).filter((x) => x !== p);
    if (!/(e|[lrnz]|ista|[íú])$/.test(text)) proof = set;
  } else continue;
  if (!set.length || (proof && !proof.some(proves))) continue;
  adjectives++;
  for (const f of set) addForm(text, f);
}
// A participle's other forms, the same way (Wiktionary writes all four for every verb, « sida » for ser too): hablada
// only if the PCIC shows one of them. A participle that's a PCIC word (cansado) has had its forms above.
let participles = 0;
for (const [inf, , , , , pp] of conj.verbs)
  for (const p of pp.split('/')) {
    if (!/o$/.test(p) || entryText.has(p)) continue;
    const stem = plain(p).slice(0, -1);
    const set = [`${stem}a`, `${plain(p)}s`, `${stem}as`];
    if (!set.some(proves)) continue;
    participles++;
    for (const f of set) addForm(inf, f);
  }

// ----- what's left of the PCIC's words: no word to show beside them -----
const known = new Set([...entryTiles, ...[...forms.values()].flatMap((s) => [...s])]);
const words = [...new Set([...seen].map(tiles))].filter((t) => fits(t) && !known.has(t)).sort();

// A source that's a PCIC word as such shows its entry's French; the others (verbs of its expressions) carry theirs.
const fr = Object.fromEntries(conj.verbs.filter(([inf]) => !entryText.has(inf)).map(([inf, f]) => [inf, f]));
const out = {
  about:
    "The Spanish Wordle's accepted guesses, 4 to 8 letters, as tiles (accents off, Ñ apart), besides the PCIC's words (the words to find, known to the app): `forms`, each word's forms (the conjugation table's, Wiktionary's; nouns' plurals by the RAE's rules; adjectives' feminines and plurals, the adverbs, numbers and such aside; participles' when the PCIC shows them inflected); `words`, the other words of the PCIC's own Spanish (its lists, expressions, grammar examples and phrases); `verbs`, the infinitives of the conjugation table; `fr`, the French of the verbs the PCIC doesn't list alone. Built by scripts/build-es-wordle.mjs.",
  source:
    'Mots à trouver : Plan Curricular del Instituto Cervantes · mots acceptés : aussi tout mot écrit par le PCIC, les pluriels et les féminins, et les formes du tableau de conjugaison (Wiktionary, CC BY-SA 4.0)',
  verbs: [...verbs].filter((v) => fits(tiles(v))).sort().join(' '),
  forms: Object.fromEntries(
    [...forms]
      .map(([src, set]) => [src, [...set].filter((t) => !(t === tiles(src) && entryText.has(src))).sort()])
      .filter(([, list]) => list.length)
      .sort((a, b) => a[0].localeCompare(b[0], 'es'))
      .map(([src, list]) => [src, list.join(' ')]),
  ),
  fr,
  words: words.join(' '),
};
fs.writeFileSync(path.join(root, 'src/data/es-wordle.json'), `${JSON.stringify(out)}\n`);

const valid = new Set([...known, ...words]);
const byLen = {};
for (const t of valid) byLen[t.length] = (byLen[t.length] ?? 0) + 1;
console.log(
  `${valid.size} words accepted (${Object.entries(byLen).map(([n, c]) => `${n}: ${c}`).join(', ')}) · ${forms.size} sources · ${adjectives} adjectives and ${participles} participles inflected · ${words.length} other words · ${(JSON.stringify(out).length / 1024).toFixed(0)} KB`,
);

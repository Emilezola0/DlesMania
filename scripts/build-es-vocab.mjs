// Spanish words for the « Espagnol » section (6 December 2026, the owner's request: « les sources officielles les plus
// sûres »): the vocabulary of the Instituto Cervantes' Plan Curricular (PCIC, « Niveles de referencia para el
// español », the reference of the DELE exams), level by level (A1 to C2): its « Nociones específicas » (twenty
// themes: the body, food, work…) and its « Nociones generales » (time, space, quantities, colours…). The French
// translations are written by AI (scripts/data/es/vocab-fr.txt), shown as such.
//
//   1. The PCIC pages in a folder (curl them from https://cvc.cervantes.es/ensenanza/biblioteca_ele/plan_curricular/niveles/):
//      09_nociones_especificas_inventario_{a1-a2,b1-b2,c1-c2}.htm and 08_nociones_generales_inventario_{…}.htm
//   2. PCIC=/path/to/folder node scripts/build-es-vocab.mjs
//      Writes scripts/data/es/vocab-pcic.json (the words as the PCIC lists them, kept with the project) and, from it and
//      the translations, src/data/es-vocab.json. Without PCIC, only the second step runs (after editing the translations).
//
// The PCIC writes collocations (« ser ~ alto/bajo », « gafas ~ de sol/graduadas »): the words standing alone are kept
// (alto, bajo, gafas); a frame verb's words (ser, estar, tener…) are kept, the rest of a collocation isn't.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url);
const PCIC_JSON = new URL('scripts/data/es/vocab-pcic.json', ROOT);
const FR = new URL('scripts/data/es/vocab-fr.txt', ROOT);
const OUT = new URL('src/data/es-vocab.json', ROOT);
const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

function readPcic(dir) {
  const strip = (s) =>
    s
      .replace(/<em>[\s\S]*?<\/em>/g, '')
      .replace(/<p>[\s\S]*?<\/p>/g, '')
      .replace(/<[^>]+>/g, '')
      .replace(/\[[^\]]*\]/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/\s+/g, ' ')
      .trim();
  const items = [];
  for (const span of ['a1-a2', 'b1-b2', 'c1-c2']) {
    for (const [kind, general] of [
      ['09_nociones_especificas', false],
      ['08_nociones_generales', true],
    ]) {
      const h = readFileSync(`${dir}/${kind}_inventario_${span}.htm`, 'utf8');
      let section = '';
      const re = /<h2 id="p(\d+)">([\s\S]*?)<\/h2>|<td headers="p[\d_]+?(a1|a2|b1|b2|c1|c2)">([\s\S]*?)<\/td>/g;
      let m;
      while ((m = re.exec(h))) {
        if (m[2]) section = `${general ? 'g' : 'e'}${m[1]}`;
        else
          for (const li of m[4].matchAll(/<li>([\s\S]*?)<\/li>/g))
            items.push({
              level: m[3].toUpperCase(),
              section,
              li: strip(li[1]),
            });
      }
    }
  }
  return items;
}

/** The words standing alone in the PCIC's items, each at the first level it comes at. */
function words(items) {
  const FRAME =
    /^(ser|estar|tener|llevar|hacer|ponerse|quedarse|sentirse|encontrarse|volverse|parecer|sentir|tener el pelo|tener los ojos|estar\/ponerse|ser\/estar|estar\/sentirse|llevar\/tener|tener\/llevar)$/;
  const single = (s) => /^[a-záéíóúüñ]+$/i.test(s);
  const LEAD = /^(?:(?:a|al|en|de|del|con|sin|por|para|el|la|los|las|un|una|unos|unas)\s+)+/i;
  const TRAILING = /\s(?:a|al|en|de|del|el|la|los|las|un|una|con|sin|por|para|y|o|que)$/i;
  const clean = (s) =>
    s
      .replace(/\([^)]*\)/g, '')
      .replace(/\s+/g, ' ')
      .replace(/\s+([,.])/g, '$1')
      .replace(/\.$/, '')
      .trim();
  const seen = new Map();
  const add = (w, o) => {
    w = clean(w).replace(/^(el|la|los|las|un|una) (?=\S+$)/, '');
    if (!w || w.length < 2 || /[\d[\]~/+=]/.test(w) || w.split(' ').length > 4) return;
    const k = w.toLowerCase();
    if (!seen.has(k)) seen.set(k, [w, o.level, o.section]);
  };
  const sorted = [...items].sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level));
  for (const o of sorted) {
    for (let p of o.li.split(/,\s*(?![^()]*\))/)) {
      p = p.trim();
      if (!p || p.includes('...') || p.includes('…') || p.includes('+')) continue;
      if (p.includes('~')) {
        const parts = p.split('~').map(clean);
        // A collocation's other words, their articles and prepositions aside (« leer ~ el periódico/una revista »: periódico,
        // revista; « ir ~ al cine/en coche »: cine, coche), so the everyday words come at the level they're first met.
        const tails = parts
          .slice(1)
          .join(' ')
          .split('/')
          .map((t) => clean(t).replace(LEAD, '').trim())
          .filter((t) => t && !/^[A-ZÁÉÍÓÚÑ]/.test(t) && !TRAILING.test(t));
        if (FRAME.test(parts[0])) for (const alt of tails) single(alt) && add(alt, o);
        else {
          for (const h of parts[0].split('/')) h.trim().split(' ').length <= 3 && add(h.trim(), o);
          for (const alt of tails) alt.split(' ').length <= 3 && add(alt, o);
        }
      } else if (p.includes('/')) {
        const alts = p.split('/').map(clean);
        if (alts.every((a) => a.split(' ').length <= 3)) alts.forEach((a) => add(a, o));
      } else add(p, o);
    }
  }
  return [...seen.values()];
}

if (process.env.PCIC) {
  const list = words(readPcic(process.env.PCIC));
  writeFileSync(PCIC_JSON, `${JSON.stringify(list).replace(/\],\[/g, '],\n[')}\n`);
  console.log(`${list.length} words from the PCIC`);
}

// ----- the words with their French (AI), into the game's data -----
const pcic = JSON.parse(readFileSync(PCIC_JSON, 'utf8'));
// A line (fields split by |): the PCIC's word, ">" its shown form if it's changed (azules > azul), its gender (m, f, mf, mpl, fpl, or
// nothing), its French; "-" for a word left out (a fragment of a collocation: « carne de »).
const fr = new Map();
if (existsSync(FR)) {
  for (const line of readFileSync(FR, 'utf8').split(/\r?\n/)) {
    if (!line.trim() || line.startsWith('#')) continue;
    const [key, gender = '', french = ''] = line.split('|');
    const [word, shown] = key.split('>').map((s) => s.trim());
    fr.set(word, {
      shown: shown || word,
      gender: gender.trim(),
      french: french.trim(),
    });
  }
}
// A form met only in a collocation (« comida ~ china », « lavarse ~ las manos ») whose base word (chino, mano) is
// translated: the base word stands for it.
const plain = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const translated = new Set([...fr.keys()].filter((k) => fr.get(k).gender !== '-').map(plain));
function baseOf(word) {
  const w = plain(word);
  if (w.includes(' ')) return null;
  const sing = [w];
  if (w.endsWith('ces')) sing.push(`${w.slice(0, -3)}z`);
  if (w.endsWith('es')) sing.push(w.slice(0, -2));
  if (w.endsWith('s')) sing.push(w.slice(0, -1));
  for (const s of sing) for (const c of [s, s.endsWith('a') && `${s.slice(0, -1)}o`, s.endsWith('a') && s.slice(0, -1)]) if (c && c !== w && translated.has(c)) return c;
  return null;
}
const byBase = [];
const levels = LEVELS.map((level) => ({ level, words: [] }));
const extra = existsSync(new URL('scripts/data/es/vocab-extra.txt', ROOT)) ? readFileSync(new URL('scripts/data/es/vocab-extra.txt', ROOT), 'utf8') : '';
const extras = extra
  .split(/\r?\n/)
  .filter((line) => line.trim() && !line.startsWith('#'))
  .map((line) => line.split('|'));
// The extras keep their level: the same word met later in the PCIC (« primero », « cuarto » at B1) is left to them.
const taken = new Set(extras.map(([word]) => word.toLowerCase()));
let missing = 0;
for (const [word, level, section] of pcic) {
  // C1 and C2's collocations (« ostentar un cargo ») are left out: their words standing alone are kept.
  if ((level === 'C1' || level === 'C2') && word.includes(' ')) continue;
  const t = fr.get(word);
  if (!t) {
    if (taken.has(word.toLowerCase())) continue;
    const b = baseOf(word);
    if (b) byBase.push(`${word}→${b}`);
    else missing++;
    continue;
  }
  if (t.gender === '-' || !t.french) continue;
  if (taken.has(t.shown.toLowerCase())) continue;
  taken.add(t.shown.toLowerCase());
  levels.find((l) => l.level === level).words.push([t.shown, t.french, section, t.gender]);
}
// The words the PCIC names by kind only (« [números cardinales] », « el + [día de la semana] », « en + [mes] »): numbers, days and months.
const extraSeen = new Set();
for (const [word, level, section, gender, french] of extras) {
  if (extraSeen.has(word.toLowerCase())) continue;
  extraSeen.add(word.toLowerCase());
  levels.find((l) => l.level === level).words.push([word, french, section, gender]);
}
const data = {
  source:
    'Mots et niveaux : Plan Curricular del Instituto Cervantes, « Niveles de referencia para el español » (nociones generales y específicas, A1–C2) · traductions françaises écrites par IA, à vérifier',
  levels,
};
writeFileSync(OUT, `${JSON.stringify(data).replace(/\],\[/g, '],\n[')}\n`);
console.log(levels.map((l) => `${l.level} ${l.words.length}`).join(' · '), missing ? `· ${missing} without French yet` : '');
if (process.env.SHOW_BASE) console.log(`${byBase.length} forms left to their base word: ${byBase.join(', ')}`);

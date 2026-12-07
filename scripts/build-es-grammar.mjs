// Spanish grammar for the « Espagnol » section (7 December 2026, the owner's request: « les sources officielles les plus
// sûres »): the grammar points of the Instituto Cervantes' Plan Curricular (PCIC, « Niveles de referencia para el
// español », Gramática, inventarios A1–C2), each with the PCIC's own examples. The French (each point's title, each
// example's translation, the part of a sentence that the point is about and the wrong answers offered in its place) is
// written by AI (scripts/data/es/grammar-fr.txt), shown as such.
//
//   1. The PCIC pages in a folder (curl them from https://cvc.cervantes.es/ensenanza/biblioteca_ele/plan_curricular/niveles/):
//      02_gramatica_inventario_{a1-a2,b1-b2,c1-c2}.htm
//   2. PCIC=/path/to/folder node scripts/build-es-grammar.mjs
//      Writes scripts/data/es/grammar-pcic.json (the points as the PCIC lists them, kept with the project: their ids don't
//      move) and, from it and the French, src/data/es-grammar.json. Without PCIC, only the second step runs.
//
// A point is an item of the inventory that has examples; the regional notes (« [Hispanoamérica] … ») are left out.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url);
const PCIC_JSON = new URL('scripts/data/es/grammar-pcic.json', ROOT);
const FR = new URL('scripts/data/es/grammar-fr.txt', ROOT);
const OUT = new URL('src/data/es-grammar.json', ROOT);
const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
/** The PCIC's notes on a region's usage: « [Hispanoamérica] », « [El Caribe] », « [Zonas voseantes de Hispanoamérica] »… */
const REGION = /^\[[^\]]*(Hispanoam|América|Caribe|Panamá|México|Antillas|Colombia|Ecuador|Bolivia|voseantes|Canarias)/;

/** The PCIC's pages are in Windows-1252: read as Latin-1, its « … », « – » and « — » come out as control characters. */
const CP1252 = { '\u0085': '…', '\u0091': '‘', '\u0092': '’', '\u0093': '“', '\u0094': '”', '\u0096': '–', '\u0097': '—' };
const ent = (s) =>
  s
    .replace(/[\u0080-\u009f]/g, (c) => CP1252[c] ?? '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();

function readPcic(dir) {
  const points = [];
  for (const span of ['a1-a2', 'b1-b2', 'c1-c2']) {
    const h = readFileSync(`${dir}/02_gramatica_inventario_${span}.htm`, 'utf8');
    const tokens = h.slice(h.indexOf('<h2 id="p1"')).match(/<[^>]+>|[^<]+/g);
    let chapter = '';
    let section = '';
    let sub = '';
    let level = null;
    let heading = null;
    let skip = 0;
    let note = null;
    let em = 0;
    const stack = [];
    const lineText = (segs) => ent(segs.map((s) => s.t).join(''));
    // An example is in italics; a line mostly in roman type is a comment (« Invariable, para preguntar por lugar y modo »).
    const italic = (segs) => {
      const all = segs.map((s) => s.t.replace(/[\s.,;:¿?¡!()/]/g, '')).join('').length;
      return all > 0 && segs.filter((s) => s.em).map((s) => s.t.replace(/[\s.,;:¿?¡!()/]/g, '')).join('').length / all >= 0.5;
    };
    for (const t of tokens) {
      if (t[0] !== '<') {
        if (heading) heading.text += t;
        else if (skip) {
          if (note !== null) note += t;
        } else if (stack.length) stack.at(-1).lines.at(-1).push({ t, em: em > 0 });
        continue;
      }
      const m = t.match(/^<\/?\s*([a-z0-9]+)/i);
      if (!m) continue;
      const tag = m[1].toLowerCase();
      const close = t[1] === '/';
      if (/^h[234]$/.test(tag)) {
        if (!close) heading = { tag, text: '', id: (t.match(/id="([^"]+)"/) || [])[1] || '' };
        else if (heading) {
          const text = ent(heading.text);
          if (heading.tag === 'h2') [chapter, section, sub, level] = [text, '', '', null];
          else if (heading.tag === 'h3') [section, sub, level] = [text, '', null];
          else {
            sub = text;
            const lv = heading.id.match(/(a1|a2|b1|b2|c1|c2)/);
            if (lv) level = lv[1].toUpperCase();
          }
          heading = null;
        }
      } else if (tag === 'td' && !close) {
        const lv = t.match(/headers="[^"]*?(a1|a2|b1|b2|c1|c2)"/);
        if (lv) level = lv[1].toUpperCase();
      } else if (['p', 'caption', 'th'].includes(tag)) {
        if (t.endsWith('/>')) continue;
        skip += close ? -1 : 1;
        // A note in a paragraph (« [Hispanoamérica] … »): the examples after it in the item are that region's, left out.
        if (tag === 'p' && !close) note = '';
        else if (tag === 'p' && note !== null) {
          const n = stack.at(-1);
          if (n && /^\s*\[(?!\s*v\.)/.test(note) && n.regional === undefined) n.regional = n.lines.length;
          note = null;
        }
      } else if (tag === 'em') em += close ? -1 : 1;
      else if (tag === 'br') {
        if (stack.length && !skip) stack.at(-1).lines.push([]);
      } else if (tag === 'li') {
        if (!close) stack.push({ lines: [[]], level });
        else {
          const n = stack.pop();
          n.title = lineText(n.lines[0]);
          const path = stack.map((s) => s.title ?? lineText(s.lines[0]));
          // A regional note and what's under it: left out.
          if ([...path, n.title].some((x) => x.startsWith('['))) continue;
          // A regional note on a line of its own (« [Hispanoamérica] Tendencia a personalizar… »): the examples after it are that region's.
          const local = n.lines.findIndex((l, i) => i > 0 && REGION.test(lineText(l)));
          const end = Math.min(n.regional ?? n.lines.length, local > 0 ? local : n.lines.length);
          const examples = n.lines
            .slice(1, end)
            .filter(italic)
            .map(lineText)
            .filter((x) => x && !x.startsWith('['));
          if (examples.length) points.push({ level: n.level, chapter, section, sub, path, title: n.title, examples });
        }
      }
    }
  }
  // Ids by level, in the PCIC's order: « a1-1 », « a1-2 »…
  const count = {};
  return points
    .filter((p) => p.level)
    .sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level))
    .map((p) => ({ id: `${p.level.toLowerCase()}-${(count[p.level] = (count[p.level] ?? 0) + 1)}`, ...p }));
}

if (process.env.PCIC) {
  const points = readPcic(process.env.PCIC);
  writeFileSync(PCIC_JSON, `${JSON.stringify(points).replace(/\},\{"id"/g, '},\n{"id"')}\n`);
  console.log(`${points.length} grammar points from the PCIC`);
}

// ----- the points with their French (AI), into the game's data -----
const pcic = JSON.parse(readFileSync(PCIC_JSON, 'utf8'));
// The PCIC's own typos, corrected before the French's Spanish is checked against its examples.
const TYPOS = {
  'Qusiera ver ese abrigo.': 'Quisiera ver ese abrigo.',
  'Él no se acostó antes de que tú llegaras. / *El no se fue antes de gritar a alguien.':
    'Él no se acostó antes de que tú llegaras. / *Él no se fue antes de gritar a alguien.',
  'el bolígrafo con que / con el que escribió mi nombre / *el boligrafo, con que escribió mi nombre':
    'el bolígrafo con que / con el que escribió mi nombre / *el bolígrafo, con que escribió mi nombre',
};
for (const p of pcic) p.examples = p.examples.map((x) => TYPOS[x] ?? x);
// The PCIC's chapters, in French.
const CHAPTERS = {
  '1. El sustantivo': 'Le nom',
  '2. El adjetivo': "L'adjectif",
  '3. El artículo': "L'article",
  '4. Los demostrativos': 'Les démonstratifs',
  '5. Los posesivos': 'Les possessifs',
  '6. Los cuantificadores': 'Les quantificateurs',
  '7. El pronombre': 'Le pronom',
  '8. El adverbio y las locuciones adverbiales': "L'adverbe",
  '9. El verbo': 'Le verbe',
  '10. El sintagma nominal': 'Le groupe nominal',
  '11. El sintagma adjetival': 'Le groupe adjectival',
  '12. El sintagma verbal': 'Le groupe verbal',
  '13. La oración simple': 'La phrase simple',
  '14. Oraciones compuestas por coordinación': 'La coordination',
  '15. Oraciones compuestas por subordinación': 'La subordination',
  'Oraciones compuestas por subordinación': 'La subordination',
};
// The French (AI), one line each:
//   « a1-12 = Le pluriel des noms finis par une voyelle : -s »                     a point's title
//   « a1-33: Ahí {está} la mesa. = La table est là. ~ hay / es / tiene »          an example the games ask: in braces, the
//      part the point is about; its translation; the wrong answers offered in its place
//   « a2-146: {Lo|Le} vi. = Je l'ai vu. ~ Él / La / Se »                           after |, other right answers: accepted when
//      typed, never offered among the four (here le, for a man: Spain's accepted leísmo)
//   « a1-7: amigo, vecino, libro = ami, voisin, livre »                            an example shown, not asked
//   « a1-18: *mi guapo = faux : « mon beau », sans nom »                           a form the PCIC marks as wrong (*), shown as such
// An example's Spanish is the PCIC's, checked: the whole example or a piece of it (« mi libro / mis libros »: « mis
// libros »), the PCIC's notes in brackets left out.
const byId = new Map(pcic.map((p) => [p.id, p]));
/** As compared with the PCIC's: no notes in brackets, no braces, other right answers or stars, lower case, the last full stop off. */
const bare = (s) =>
  s
    .replace(/\|[^{}]*\}/g, '}')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[{}*]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.\s]+$/, '')
    .toLowerCase();
const titles = new Map();
const lines = new Map();
const problems = [];
if (existsSync(FR)) {
  for (const line of readFileSync(FR, 'utf8').split(/\r?\n/)) {
    if (!line.trim() || line.startsWith('#')) continue;
    const point = line.match(/^([abc][12]-\d+) = (.+)$/);
    if (point) {
      if (!byId.has(point[1])) problems.push(`no point ${point[1]}`);
      titles.set(point[1], point[2].trim());
      continue;
    }
    const m = line.match(/^([abc][12]-\d+): (.+?)(?: = (.+?))?(?: ~ (.+))?$/);
    if (!m) throw new Error(`grammar-fr.txt: can't read « ${line} »`);
    const [, id, raw, fr, wrong] = m;
    const p = byId.get(id);
    if (!p) {
      problems.push(`no point ${id}`);
      continue;
    }
    if (!p.examples.some((x) => bare(x).includes(bare(raw)))) problems.push(`${id}: not the PCIC's « ${raw} »`);
    const star = raw.trim().startsWith('*');
    const es = raw.trim().replace(/^\*\s*/, '');
    const e = { es: es.replace(/\|[^{}]*\}/g, '}').replace(/[{}]/g, '') };
    if (star) e.bad = true;
    const open = es.indexOf('{');
    if (open >= 0) {
      const close = es.indexOf('}');
      const [answer, ...also] = es.slice(open + 1, close).split('|');
      const w = (wrong ?? '').split(' / ').map((x) => x.trim()).filter(Boolean);
      const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
      if (star || close < open || es.indexOf('{', open + 1) >= 0 || !answer.trim() || answer !== answer.trim()) problems.push(`${id}: a gap goes once, in a right sentence: « ${raw} »`);
      if (w.length < 2 || w.some((x) => same(x, answer)) || new Set(w).size < w.length) problems.push(`${id}: wrong answers « ${wrong ?? ''} »`);
      if (also.some((x) => !x.trim() || same(x, answer) || w.some((y) => same(x, y)))) problems.push(`${id}: other right answers « ${also.join(' | ')} »`);
      if (!fr) problems.push(`${id}: a gap needs its French: « ${raw} »`);
      e.gap = [open, open + answer.length];
      e.wrong = w;
      if (also.length) e.also = also.map((x) => x.trim());
    } else if (wrong) problems.push(`${id}: wrong answers with no gap: « ${raw} »`);
    if (fr) e.fr = fr.trim();
    if (!lines.has(id)) lines.set(id, []);
    lines.get(id).push(e);
  }
}

const levels = LEVELS.map((level) => ({ level, points: [] }));
let missing = 0;
for (const p of pcic) {
  const title = titles.get(p.id);
  if (!title) {
    missing++;
    continue;
  }
  levels
    .find((l) => l.level === p.level)
    .points.push({
      id: p.id,
      chapter: CHAPTERS[p.chapter] ?? p.chapter,
      es: [p.sub || p.section, ...p.path.filter((x) => !/^(Forma|Valores ?\/ ?significado|Distribución sintáctica)$/i.test(x)), p.title].filter(Boolean).join(' › '),
      fr: title,
      examples: lines.get(p.id) ?? [],
    });
}
for (const id of lines.keys()) if (!titles.has(id)) problems.push(`${id}: examples but no title`);
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
const data = {
  source:
    'Points de grammaire et exemples : Plan Curricular del Instituto Cervantes, « Niveles de referencia para el español » (Gramática, inventarios A1–C2) · français (titres, traductions, phrases à trous) écrit par IA, à vérifier',
  levels,
};
writeFileSync(OUT, `${JSON.stringify(data).replace(/\},\{"id"/g, '},\n{"id"')}\n`);
const gaps = (l) => l.points.reduce((n, p) => n + p.examples.filter((e) => e.gap).length, 0);
console.log(levels.map((l) => `${l.level} ${l.points.length} (${gaps(l)} à trous)`).join(' · '), missing ? `· ${missing} without French yet` : '');

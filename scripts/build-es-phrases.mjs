// Spanish phrases for the « Espagnol » section (7 December 2026, the owner's request: « les sources officielles les plus
// sûres »): what the Instituto Cervantes' Plan Curricular (PCIC, « Niveles de referencia para el español », Funciones,
// inventarios A1–C2) gives to greet, ask, thank, give an opinion…: its examples, its short exchanges and its exponents
// that are whole utterances. The French (each phrase's translation, the functions' names) is written by AI
// (scripts/data/es/phrases-fr.txt), shown as such.
//
//   1. The PCIC pages in a folder (curl them from https://cvc.cervantes.es/ensenanza/biblioteca_ele/plan_curricular/niveles/):
//      05_funciones_inventario_{a1-a2,b1-b2,c1-c2}.htm
//   2. PCIC=/path/to/folder node scripts/build-es-phrases.mjs
//      Writes scripts/data/es/phrases-pcic.json (the phrases as the PCIC lists them, kept with the project: their ids don't
//      move) and, from it and the French, src/data/es-phrases.json. Without PCIC, only the second step runs.
//
// A phrase met at several places is kept once, at its lowest level. Formulas (« Mi + sust. », « ¿Dónde...? »), the
// labels of a list (« Persona », « De forma atenuada ») and the PCIC's notes in brackets (« [coloquial] ») are left out;
// a line of the French « = - » leaves out a phrase the PCIC gives but that says nothing alone (« Conozco », « Nombre »).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url);
const PCIC_JSON = new URL('scripts/data/es/phrases-pcic.json', ROOT);
const FR = new URL('scripts/data/es/phrases-fr.txt', ROOT);
const OUT = new URL('src/data/es-phrases.json', ROOT);
const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

/** The PCIC's pages hold some Windows-1252 characters as control characters. */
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

/** The list items of the three pages, each with its lines (in italics or not), level, function and sub-function. */
function readItems(dir) {
  const items = [];
  for (const span of ['a1-a2', 'b1-b2', 'c1-c2']) {
    const h = readFileSync(`${dir}/05_funciones_inventario_${span}.htm`, 'utf8');
    const tokens = h.slice(h.indexOf('<h2 id="p1"')).match(/<[^>]+>|[^<]+/g);
    let cat = '';
    let fun = '';
    let sub = '';
    let level = null;
    let heading = null;
    let skip = 0;
    let em = 0;
    let pad = 0;
    const stack = [];
    const flush = (fr) => {
      if (fr.segs.length) fr.lines.push(fr.segs);
      fr.segs = [];
    };
    for (const t of tokens) {
      if (t[0] !== '<') {
        if (heading) heading.text += t;
        else if (!skip && stack.length) stack.at(-1).segs.push({ t, em: em > 0, pad: pad > 0 });
        continue;
      }
      const tag = t.match(/^<\/?([a-zA-Z0-9]+)/)?.[1].toLowerCase();
      const close = t[1] === '/';
      if (!tag) continue;
      if (/^h[234]$/.test(tag)) {
        if (!close) heading = { tag, text: '' };
        else if (heading) {
          const x = ent(heading.text);
          if (heading.tag === 'h2') cat = x;
          else if (heading.tag === 'h3') {
            fun = x;
            sub = '';
          } else sub = x;
          heading = null;
        }
      } else if (tag === 'caption' || tag === 'thead' || tag === 'p') skip += close ? -1 : 1;
      else if (tag === 'td' && !close) {
        level = t.match(/headers="[^"]*?([abc][12])"/)?.[1].toUpperCase() ?? null;
        sub = '';
      } else if (tag === 'em' || tag === 'i') em += close ? -1 : 1;
      else if (tag === 'span') {
        if (!close && /pad_izq/.test(t)) pad++;
        else if (close && pad) pad--;
      } else if (tag === 'br' && stack.length) flush(stack.at(-1));
      else if (tag === 'ul' && !close && stack.length) flush(stack.at(-1));
      else if (tag === 'li') {
        if (!close) {
          if (stack.length) {
            flush(stack.at(-1));
            stack.at(-1).kids = true;
          }
          stack.push({ segs: [], lines: [], level, cat, fun, sub, kids: false });
        } else {
          const fr = stack.pop();
          flush(fr);
          items.push(fr);
        }
      }
    }
  }
  // A line is in italics (an example) when most of its letters are.
  const letters = (s) => s.replace(/[\s.,;:¿?¡!()/[\]—–-]/g, '').length;
  return items.map((fr) => ({
    level: fr.level,
    cat: fr.cat,
    fun: fr.fun,
    sub: fr.sub,
    kids: fr.kids,
    lines: fr.lines
      .map((segs) => {
        const all = letters(segs.map((s) => s.t).join(''));
        return {
          text: ent(segs.map((s) => s.t).join('')),
          em: all > 0 && letters(segs.filter((s) => s.em).map((s) => s.t).join('')) / all >= 0.5,
          pad: segs.every((s) => s.pad || !s.t.trim()),
        };
      })
      .filter((l) => l.text),
  }));
}

/** What says it's a formula, not a phrase: « + », « ... », « SN », « / », a grammar word. */
const FORMULA =
  /\+|\.\.\.|…|\.\?|\s\/\s|\/ |\b(SN|SV|SAdj|SAdv|inf|sust|adj|pron|pres|indic|ind|subj|imperf|condic|fut|interj|prep|art|v|O|Adv|adv|loc|perf|pret|cond|imper)\.|\b(SN|SV|SAdj)\b|Enunciado|enunciado|[Mm]ovimiento|Chasquido|[Gg]esto|Repetici|Nombre propio|[Mm]arcador|[Ee]xpresi|Pregunta|Respuesta|[Ii]nterjecci|[Vv]erbo|F[oó]rmula|Datos personales|[Ii]mperativo|[Oo]rden con|[Ee]ntonaci|[Aa]tenuador|[Ss]ustantivo|[Aa]djetivo|[Cc]onstrucci|[Ee]structura|[Cc]uantificador|[Ii]nfinitivo|[Gg]erundio|[Pp]articipio|[Oo]ración|[Ll]ocuci|[Ii]ntensific|[Cc]ondicional|[Ss]ubjuntivo|[Ii]ndicativo|[Pp]resente|[Pp]asado|[Ff]uturo/;
/**
 * A line without the PCIC's notes in brackets (« [coloquial] »), its intonation arrows (« &uarr; »), a question of the
 * other speaker left at its end (« [-Entonces, ¿…?] ») nor a formula left at its end (« + SV »).
 */
const clean = (s) =>
  s
    .replace(/\s*\[(?!-|–)[^\]]*\]/g, '')
    .replace(/\s*\(?&(?:uarr|darr|rarr);\)?/g, ' ')
    .replace(/(\S)\s*\[[-–][^\]]*\]\s*$/, '$1')
    .replace(/\s+\+\s*[A-Z][\w.]*\s*$/, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([?!.,;:])/g, '$1')
    .trim();
const num = (title) => title.match(/^(\d+(?:\.\d+)*)\./)?.[1];
const name = (title) => title.replace(/^\d+(?:\.\d+)*\.\s*/, '');

/** The phrases: each example, each exchange (« [-¿Qué hora es?] -Son las seis. ») and each whole exponent. */
function phrasesOf(items) {
  const sorted = items.map((x, i) => ({ ...x, i })).sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || a.i - b.i);
  const out = [];
  const per = {};
  const seen = new Set();
  let ctx = '';
  let lastPrompt = null;
  for (const it of sorted) {
    const here = `${it.level}|${it.fun}|${it.sub}`;
    if (here !== ctx) {
      ctx = here;
      lastPrompt = null;
    }
    const push = (es) => {
      const key = es.join(' ‖ ').toLowerCase().replace(/[^\p{L}\p{N}‖]+/gu, '');
      if (seen.has(key)) return;
      seen.add(key);
      const lv = it.level.toLowerCase();
      per[lv] = (per[lv] ?? 0) + 1;
      out.push({ id: `${lv}-${per[lv]}`, level: it.level, cat: num(it.cat), fun: num(it.sub || it.fun), es });
    };
    // « [-¿Eres alemana?] -Sí, soy alemana. » on one line: two turns.
    const lines = it.lines.flatMap((l) => {
      const m = l.em && l.text.match(/^(\[[-–][^\]]*\])\s*([-–].*)$/);
      return m ? [{ ...l, text: m[1] }, { ...l, text: m[2] }] : [l];
    });
    let prompt = null;
    for (const l of lines) {
      if (l.pad) continue;
      if (l.em) {
        const p = l.text.match(/^\[[-–]\s*(.*?)\]\.?$/);
        if (p) {
          prompt = lastPrompt = `[${clean(p[1])}]`;
          continue;
        }
        const r = l.text.match(/^[-–]\s*(.*)$/);
        if (r) {
          const reply = clean(r[1]);
          // Each answer to a question is its own exchange (« -Aquí. », « -En la mesa. »).
          if (reply) push(prompt || lastPrompt ? [prompt || lastPrompt, reply] : [reply]);
          continue;
        }
        prompt = null;
        const c = clean(l.text);
        if (c && !/(^|\s)\+(\s|$)/.test(c)) push([c]);
        continue;
      }
      prompt = null;
      const c = clean(l.text);
      if (c && !it.kids && !FORMULA.test(c)) push([c]);
    }
  }
  // The names of the families, functions and sub-functions.
  const names = {};
  for (const it of items) for (const t of [it.cat, it.fun, it.sub]) if (t && num(t)) names[num(t)] = name(t);
  return { names, phrases: out };
}

if (process.env.PCIC) {
  const dir = process.env.PCIC;
  for (const span of ['a1-a2', 'b1-b2', 'c1-c2'])
    if (!existsSync(`${dir}/05_funciones_inventario_${span}.htm`)) throw new Error(`Missing ${dir}/05_funciones_inventario_${span}.htm`);
  const data = phrasesOf(readItems(dir));
  writeFileSync(PCIC_JSON, JSON.stringify(data, null, 1) + '\n');
  console.log(`${data.phrases.length} phrases from the PCIC → scripts/data/es/phrases-pcic.json`);
}

// ── The French ──
const pcic = JSON.parse(readFileSync(PCIC_JSON, 'utf8'));
const fr = {};
const titles = {};
const problems = [];
readFileSync(FR, 'utf8')
  .split(/\r?\n/)
  .forEach((line, i) => {
    if (!line.trim() || line.startsWith('#')) return;
    const t = line.match(/^(?:cat|fun|sub) (\d+(?:\.\d+)*) = (.+)$/);
    if (t) {
      titles[t[1]] = t[2].trim();
      return;
    }
    const m = line.match(/^([abc][12]-\d+) = (.+)$/);
    if (!m) return problems.push(`line ${i + 1}: not understood: ${line}`);
    if (m[1] in fr) problems.push(`line ${i + 1}: ${m[1]} twice`);
    fr[m[1]] = m[2].trim();
  });
const byId = new Map(pcic.phrases.map((p) => [p.id, p]));
for (const id of Object.keys(fr)) if (!byId.has(id)) problems.push(`${id}: no such phrase`);

const levels = [];
const phrases = [];
for (const level of LEVELS) {
  const mine = pcic.phrases.filter((p) => p.level === level);
  const missing = mine.filter((p) => !(p.id in fr));
  if (missing.length) {
    if (missing.length < mine.length) problems.push(`${level}: ${missing.length} phrases without French (${missing.slice(0, 5).map((p) => p.id).join(', ')}…)`);
    continue;
  }
  levels.push(level);
  for (const p of mine) {
    if (fr[p.id] === '-') continue;
    const turns = fr[p.id].split(' ‖ ').map((s) => s.trim());
    if (turns.length !== p.es.length) problems.push(`${p.id}: ${p.es.length} turns in Spanish, ${turns.length} in French`);
    for (const k of [p.cat, p.fun]) if (!titles[k]) problems.push(`${p.id}: no French name for ${k} (${pcic.names[k]})`);
    phrases.push({ id: p.id, level, fun: p.fun, es: p.es, fr: turns });
  }
}
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
const used = new Set(phrases.flatMap((p) => [p.fun, p.fun.split('.')[0], p.fun.split('.').slice(0, 2).join('.')]));
const names = Object.fromEntries(
  [...used]
    .filter((k) => titles[k] && pcic.names[k])
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
    .map((k) => [k, { es: pcic.names[k], fr: titles[k] }]),
);
writeFileSync(
  OUT,
  JSON.stringify({
    source: 'Plan Curricular del Instituto Cervantes, « Niveles de referencia para el español » (Funciones, inventarios A1–C2)',
    levels,
    names,
    phrases,
  }) + '\n',
);
console.log(LEVELS.map((l) => `${l} ${phrases.filter((p) => p.level === l).length}`).join(' · '));

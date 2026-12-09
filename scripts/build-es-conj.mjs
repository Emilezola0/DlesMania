// The Spanish conjugation table (9 December 2026, the owner's request and permission): every verb of the PCIC's words
// (src/data/es-vocab.json, at the level the PCIC gives it), conjugated by its English Wiktionary entry (CC BY-SA 4.0):
// the page's own {{es-conj}}, expanded by Wiktionary itself (Module:es-verb, json=1), so its stem changes and
// irregular forms are the entry's. The tenses and the level each is learnt at are the PCIC's (Gramática, 9. El verbo);
// the compound tenses (he hablado…) are built from haber's forms and the participle, as the PCIC teaches them.
// Writes src/data/es-conj.json. Pages and expansions are kept in CACHE (a folder): a second run fetches nothing.
//   CACHE=some/folder node scripts/build-es-conj.mjs
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..');
const cache = process.env.CACHE ?? path.join(root, 'node_modules', '.cache', 'wiktionary-es-conj');
fs.mkdirSync(path.join(cache, 'pages'), { recursive: true });
fs.mkdirSync(path.join(cache, 'conj'), { recursive: true });
const API = 'https://en.wiktionary.org/w/api.php';
const UA = { 'User-Agent': 'OmnidleSpanishBuild/1.0 (Spanish conjugation table)' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const safe = (s) => encodeURIComponent(s).replace(/%/g, '_');

async function get(url, body) {
  for (let wait = 5000; ; wait *= 2) {
    const res = await fetch(url, body ? { method: 'POST', headers: { ...UA, 'Content-Type': 'application/x-www-form-urlencoded' }, body } : { headers: UA });
    if (res.status === 429 && wait <= 160000) {
      await sleep(wait);
      continue;
    }
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    return res.json();
  }
}

// ── The verbs: the PCIC's words written as one infinitive, whose French is a verb too (« regular » is « moyen ») ──
const vocab = JSON.parse(fs.readFileSync(path.join(root, 'src/data/es-vocab.json'), 'utf8'));
const FR_VERB = /^(se |s'en |s'|y |ne pas )?[a-zàâçéèêëîïôûùüÿœ'-]+(er|ir|re|oir|ïr)\b/;
const verbs = new Map();
for (const L of vocab.levels)
  for (const [text, fr, , gender] of L.words) {
    if (gender || verbs.has(text) || !/^[a-záéíóúñü]*(ar|er|ir|ír)(se)?$/.test(text)) continue;
    const first = fr.split(/[;,]/)[0].replace(/\([^)]*\)/g, '').trim();
    if (FR_VERB.test(first)) verbs.set(text, { fr, level: L.level });
  }
// The verbs it gives only in an expression (« deber dinero ») or as a grammar example, with their French (AI).
for (const line of fs.readFileSync(path.join(root, 'scripts/data/es/conj-extra.txt'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^(\S+) = (A1|A2|B1|B2|C1|C2) = (.+)$/);
  if (m && !verbs.has(m[1])) verbs.set(m[1], { fr: m[3].trim(), level: m[2] });
}
const base = (v) => (/(ar|er|ir|ír)se$/.test(v) ? v.slice(0, -2) : v);

// ── Their pages ──
const pageFile = (t) => path.join(cache, 'pages', `${safe(t)}.txt`);
const titles = [...new Set([...verbs.keys()].map(base)), 'haber'];
const todo = titles.filter((t) => !fs.existsSync(pageFile(t)));
for (let i = 0; i < todo.length; i += 50) {
  const batch = todo.slice(i, i + 50);
  const d = await get(`${API}?action=query&prop=revisions&rvprop=content&rvslots=main&format=json&formatversion=2&titles=${encodeURIComponent(batch.join('|'))}`);
  const norm = new Map((d.query.normalized ?? []).map((n) => [n.to, n.from]));
  for (const p of d.query.pages) fs.writeFileSync(pageFile(norm.get(p.title) ?? p.title), p.revisions?.[0]?.slots.main.content ?? '');
  for (const t of batch) if (!fs.existsSync(pageFile(t))) fs.writeFileSync(pageFile(t), '');
  process.stdout.write(`\rpages ${Math.min(i + 50, todo.length)} / ${todo.length}`);
  await sleep(1500);
}
if (todo.length) process.stdout.write('\n');

/** The first {{es-conj}} of the page's Spanish section, its arguments as written. */
function conjCall(title) {
  const text = fs.readFileSync(pageFile(title), 'utf8');
  const at = text.indexOf('==Spanish==');
  if (at < 0) return null;
  const rest = text.slice(at + 11);
  const end = rest.search(/\n==[^=]/);
  const es = end < 0 ? rest : rest.slice(0, end);
  return es.match(/\{\{es-conj(\|[^{}]*)?\}\}/)?.[1]?.slice(1) ?? (es.includes('{{es-conj}}') ? '' : null);
}

// ── Each verb expanded by Wiktionary (as « levantarse » when the PCIC gives it so) ──
const conjFile = (v) => path.join(cache, 'conj', `${safe(v)}.json`);
const calls = new Map();
const noConj = [];
for (const v of [...verbs.keys(), 'haber']) {
  const args = conjCall(base(v));
  if (args === null) {
    noConj.push(v);
    continue;
  }
  // A lemma written in the call (« jugar<u-ue> ») takes the PCIC's form (« jugarse<u-ue> »).
  const lemma = args.match(/^([a-záéíóúñü]+)(?=<|$|\|)/);
  const fixed = lemma && lemma[1] === base(v) && v !== base(v) ? v + args.slice(lemma[1].length) : args;
  calls.set(v, `{{es-conj|pagename=${v}${fixed ? `|${fixed}` : ''}|json=1}}`);
}
const toExpand = [...calls.keys()].filter((v) => !fs.existsSync(conjFile(v)));
for (let i = 0; i < toExpand.length; i += 12) {
  const batch = toExpand.slice(i, i + 12);
  const text = batch.map((v) => calls.get(v)).join('\n@@@\n');
  const d = await get(API, new URLSearchParams({ action: 'expandtemplates', format: 'json', title: 'Wiktionary:Sandbox', prop: 'wikitext', text }).toString());
  const parts = d.expandtemplates.wikitext.split('\n@@@\n');
  batch.forEach((v, k) => {
    try {
      const j = JSON.parse(parts[k]);
      fs.writeFileSync(conjFile(v), JSON.stringify({ forms: j.forms, categories: j.categories }));
    } catch {
      fs.writeFileSync(conjFile(v), JSON.stringify({ error: parts[k]?.slice(0, 300) }));
    }
  });
  process.stdout.write(`\rexpanded ${Math.min(i + 12, toExpand.length)} / ${toExpand.length}`);
  await sleep(1500);
}
if (toExpand.length) process.stdout.write('\n');

// ── The tenses, as the PCIC lists them, at the level it first teaches each ──
const P6 = ['1s', '2s', '3s', '1p', '2p', '3p'];
const SIMPLE = [
  { id: 'pres', slot: 'pres', es: 'Presente', fr: 'Présent', level: 'A1' },
  { id: 'impf', slot: 'impf', es: 'Pretérito imperfecto', fr: 'Imparfait', level: 'A2' },
  { id: 'pret', slot: 'pret', es: 'Pretérito indefinido', fr: 'Passé simple', level: 'A2' },
  { id: 'imp', slot: 'imp', es: 'Imperativo', fr: 'Impératif', level: 'A2', persons: ['2s', '3s', '1p', '2p', '3p'] },
  { id: 'fut', slot: 'fut', es: 'Futuro imperfecto', fr: 'Futur', level: 'B1' },
  { id: 'cond', slot: 'cond', es: 'Condicional simple', fr: 'Conditionnel', level: 'B1' },
  { id: 'subj', slot: 'pres_sub', es: 'Presente de subjuntivo', fr: 'Subjonctif présent', level: 'B1' },
  { id: 'subjimpf', slot: ['impf_sub_ra', 'impf_sub_se'], es: 'Pretérito imperfecto de subjuntivo', fr: 'Subjonctif imparfait', level: 'B2' },
  { id: 'subjfut', slot: 'fut_sub', es: 'Futuro de subjuntivo', fr: 'Subjonctif futur', level: 'C2' },
];
const COMPOUND = [
  { id: 'perf', aux: 'pres', es: 'Pretérito perfecto', fr: 'Passé composé', level: 'A2' },
  { id: 'plup', aux: 'impf', es: 'Pretérito pluscuamperfecto', fr: 'Plus-que-parfait', level: 'B1' },
  { id: 'futperf', aux: 'fut', es: 'Futuro perfecto', fr: 'Futur antérieur', level: 'B2' },
  { id: 'condperf', aux: 'cond', es: 'Condicional compuesto', fr: 'Conditionnel passé', level: 'B2' },
  { id: 'subjperf', aux: 'subj', es: 'Pretérito perfecto de subjuntivo', fr: 'Subjonctif passé', level: 'B2' },
  { id: 'pretant', aux: 'pret', es: 'Pretérito anterior', fr: 'Passé antérieur', level: 'C2' },
];

const read = (v) => JSON.parse(fs.readFileSync(conjFile(v), 'utf8'));
/** A slot's forms, as written (more than one: « hablara / hablase »). */
const slotForms = (forms, slots) =>
  [...new Set([slots].flat().flatMap((s) => (forms[s] ?? []).map((f) => f.form.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1'))))].filter((f) => f && f !== '—' && f !== '-');

const haber = read('haber').forms;
const out = [];
const problems = [...noConj.map((v) => `${v}: no {{es-conj}} on its page`)];
const kinds = {};
for (const [v, { fr, level }] of verbs) {
  if (!calls.has(v)) continue;
  const c = read(v);
  if (!c.forms) {
    problems.push(`${v}: ${c.error}`);
    continue;
  }
  const t = {};
  for (const s of SIMPLE) {
    const ps = s.persons ?? P6;
    const row = ps.map((p) => slotForms(c.forms, [s.slot].flat().map((x) => `${x}_${p}`)).join('/'));
    // An impersonal verb (llover) has only some persons: the others stay empty.
    if (row.every((f) => !f)) {
      problems.push(`${v}: no ${s.id}`);
      continue;
    }
    t[s.id] = row.join('|');
  }
  const pp = slotForms(c.forms, 'pp_ms');
  const ger = slotForms(c.forms, 'gerund');
  const cats = c.categories ?? [];
  // Its family: irregular; else a stem change (dormir's o-ue-u counts as o-ue), « c → zc » (conocer), a spelling change
  // (tocar → toqué), in that order; else regular, by its ending.
  const alts = cats.map((x) => x.match(/verbs with ([a-zü]+(?:-[a-zü]+)+) alternation/)?.[1]).filter(Boolean);
  const stem = alts.find((a) => /^(e|o|u|i)-(ie|ue|i|hue|ye)\b/.test(a));
  const kind = cats.some((x) => /irregular verbs/.test(x))
    ? 'irr'
    : stem
      ? stem.split('-').slice(0, 2).join('-')
      : (alts.find((a) => a === 'c-zc') ?? alts[0] ?? `-${v.replace(/se$/, '').slice(-2).replace('ír', 'ir')}`);
  kinds[kind] = (kinds[kind] ?? 0) + 1;
  out.push([v, fr, level, kind, ger.join('/'), pp.join('/'), t]);
}

// haber's own forms, for the compound tenses (built in the app: he + hablado).
const haberT = {};
for (const s of SIMPLE.filter((x) => COMPOUND.some((k) => k.aux === x.id)))
  haberT[s.id] = P6.map((p) => slotForms(haber, [s.slot].flat().map((x) => `${x}_${p}`))[0]).join('|');

const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
out.sort((a, b) => LEVELS.indexOf(a[2]) - LEVELS.indexOf(b[2]) || a[0].localeCompare(b[0], 'es'));
const data = {
  about:
    "The Spanish conjugation table (the owner's request and permission, 9 December 2026): the verbs and their levels are the PCIC's words (src/data/es-vocab.json); every form is the verb's English Wiktionary entry's ({{es-conj}}, CC BY-SA 4.0), expanded by Wiktionary; the tenses and their levels are the PCIC's (Gramática, 9. El verbo). Compound tenses: haber's forms + the participle. Built by scripts/build-es-conj.mjs. verbs: [infinitive, French (AI), level, kind (irr, a stem change like e-ie, or -ar/-er/-ir), gerund, participle, {tense: the six persons (imp: five) joined by |, a slot's other forms by /}].",
  source: 'Formes : Wiktionary (en.wiktionary.org, CC BY-SA 4.0) · verbes, niveaux et temps : Plan Curricular del Instituto Cervantes',
  persons: { es: ['yo', 'tú', 'él / ella / usted', 'nosotros', 'vosotros', 'ellos / ellas / ustedes'], imp: ['tú', 'usted', 'nosotros', 'vosotros', 'ustedes'] },
  tenses: [...SIMPLE.map(({ id, es, fr, level, persons }) => ({ id, es, fr, level, ...(persons ? { imp: true } : {}) })), ...COMPOUND.map(({ id, es, fr, level, aux }) => ({ id, es, fr, level, aux }))],
  haber: haberT,
  verbs: out,
};
fs.writeFileSync(path.join(root, 'src/data/es-conj.json'), JSON.stringify(data));
console.log(`${out.length} verbs of ${verbs.size}`, kinds);
console.log(LEVELS.map((l) => `${l} ${out.filter((x) => x[2] === l).length}`).join(' · '));
if (problems.length) console.log(`${problems.length} left out:\n  ${problems.slice(0, 40).join('\n  ')}`);

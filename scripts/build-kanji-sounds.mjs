// The kanji table's sound families (9 December 2026, the owner's request and permission): which part of each kanji
// gives its sound (晴: 日 the meaning, 青 the sound), from the « Glyph origin » of its English Wiktionary entry
// ({{Han compound|日|青|c1=s|c2=p}}, CC BY-SA 4.0). A shinjitai with no glyph origin of its own (静) takes its old
// form's (靜), its sound part written as in Japanese today when the table has that form (爭 → 争).
// Writes src/data/jlpt-kanji-sounds.json. Pages are kept in CACHE (a folder) so a second run fetches nothing.
//   CACHE=some/folder node scripts/build-kanji-sounds.mjs
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..');
const cache = process.env.CACHE ?? path.join(root, 'node_modules', '.cache', 'wiktionary-kanji');
fs.mkdirSync(cache, { recursive: true });
const table = JSON.parse(fs.readFileSync(path.join(root, 'src/data/jlpt-kanji-keys.json'), 'utf8'));
const KANJI = table.kanji.map((k) => k[0]);
const READING = new Map(table.kanji.map((k) => [k[0], k[3]]));

const file = (c) => path.join(cache, `${c.codePointAt(0).toString(16)}.txt`);
async function fetchPages(chars) {
  const todo = [...new Set(chars)].filter((c) => !fs.existsSync(file(c)));
  for (let i = 0; i < todo.length; i += 50) {
    const titles = todo.slice(i, i + 50);
    const url = `https://en.wiktionary.org/w/api.php?action=query&prop=revisions&rvprop=content&rvslots=main&format=json&formatversion=2&titles=${encodeURIComponent(titles.join('|'))}`;
    let res;
    // Wiktionary asks to slow down (429): wait and try again.
    for (let wait = 5000; ; wait *= 2) {
      res = await fetch(url, { headers: { 'User-Agent': 'OmnidleKanjiBuild/1.0 (kanji sound families)' } });
      if (res.status !== 429 || wait > 160000) break;
      await new Promise((r) => setTimeout(r, wait));
    }
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    const d = await res.json();
    const norm = new Map((d.query.normalized ?? []).map((n) => [n.to, n.from]));
    for (const p of d.query.pages) {
      const title = norm.get(p.title) ?? p.title;
      fs.writeFileSync(file(title), p.revisions?.[0]?.slots.main.content ?? '');
    }
    for (const t of titles) if (!fs.existsSync(file(t))) fs.writeFileSync(file(t), '');
    process.stdout.write(`\r${Math.min(i + 50, todo.length)} / ${todo.length}`);
    await new Promise((r) => setTimeout(r, 2000));
  }
  if (todo.length) process.stdout.write('\n');
}
const page = (c) => (fs.existsSync(file(c)) ? fs.readFileSync(file(c), 'utf8') : '');

/** The parts of its first {{Han compound}} that marks one as the sound: [sound, meaning parts]. */
function compound(text) {
  for (const m of text.matchAll(/\{\{Han compound\|([^{}]*)\}\}/g)) {
    const args = m[1].replace(/\[\[([^\]|]*\|)?([^\]]*)\]\]/g, '$2').split('|');
    const pos = args.filter((a) => !a.includes('='));
    const named = Object.fromEntries(args.filter((a) => a.includes('=')).map((a) => [a.slice(0, a.indexOf('=')).trim(), a.slice(a.indexOf('=') + 1).trim()]));
    const sound = pos.findIndex((_, i) => named[`c${i + 1}`] === 'p');
    if (sound < 0) continue;
    return { sound: pos[sound].trim(), meaning: pos.filter((_, i) => named[`c${i + 1}`] === 's').map((s) => s.trim()) };
  }
  return null;
}
/** Its old form, when it's a shinjitai (静 → 靜). */
const oldForm = (text) => text.match(/\{\{ja-kanji\|[^}]*\bkyu=([^|}\s]+)/)?.[1] ?? null;
/** How it's built, as its entry decomposes it (⿰青争): every ids= of its {{Han char}}. */
const ids = (text) => [...(text.match(/\{\{Han char\|[^}]*\}\}/)?.[0] ?? '').matchAll(/\bids\d*=([^|}]+)/g)].map((m) => m[1]).join('');

await fetchPages(KANJI);
const olds = new Map(KANJI.map((k) => [k, oldForm(page(k))]).filter(([k, o]) => o && o !== k));
await fetchPages([...olds.values()]);
/** Old form → the table's kanji written so today (爭 → 争). */
const today = new Map([...olds].map(([k, o]) => [o, k]));

const sounds = {};
let fromOld = 0;
let hidden = 0;
for (const k of KANJI) {
  let c = compound(page(k));
  let via;
  if (!c && olds.has(k)) {
    c = compound(page(olds.get(k)));
    if (c) via = olds.get(k);
  }
  if (!c) continue;
  const sound = today.get(c.sound) ?? c.sound;
  // Only a part you can see in the kanji as written today (書 has lost 者, 正 its 丁): learning by sight.
  const built = ids(page(k));
  if (!built || !(built.includes(sound) || built.includes(c.sound))) {
    hidden++;
    continue;
  }
  if (via) fromOld++;
  sounds[k] = { sound, ...(via ? { via } : {}), meaning: c.meaning.map((m) => today.get(m) ?? m) };
}

// Families: the kanji sharing a sound part, with that part itself when it's in the table; two kanji at least.
const byPart = new Map();
for (const [k, s] of Object.entries(sounds)) byPart.set(s.sound, [...(byPart.get(s.sound) ?? []), k]);
const order = new Map(KANJI.map((k, i) => [k, i]));

// ── Each kanji's reading that the part gives (the owner's request, 9 December 2026: « même si ce n'est pas la lecture
// principale »): its table reading when it's an on reading near the part's; else, among its on readings (its {{ja-readings}} on Wiktionary: goon, kan'on…, and the JLPT list's), the one
// closest to the part's own; its table reading when none is near (the sound has drifted: 待 タイ from 寺 ジ). ──
await fetchPages([...byPart.keys()]);
const toKata = (s) => s.replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));
/** Its on readings as Wiktionary gives them (« じょ<ぢよ » → ジョ), kan'on (dictionaries' usual on) first, then go'on. */
function onReadings(text) {
  const out = [];
  for (const block of text.match(/\{\{ja-readings[^}]*\}\}/g) ?? [])
    for (const field of ['kanon', 'goon', 'kanyoon', 'toon', 'soon'])
      for (const m of block.matchAll(new RegExp(`\\|${field}=([^|}]*)`, 'g')))
        for (const r of m[1].split(','))
          if (r.trim()) out.push(toKata(r.trim().replace(/<.*$/, '').replace(/[^ぁ-ゖー]/g, '')));
  return [...new Set(out.filter(Boolean))];
}
const jlpt = JSON.parse(fs.readFileSync(path.join(root, 'src/data/jlpt.json'), 'utf8'));
const JLPT_ON = new Map();
for (const L of jlpt.levels) for (const [k, r] of L.kanji ?? []) JLPT_ON.set(k, (r ?? '').split(/[・、,]/).map((x) => x.trim()).filter((x) => /^[ァ-ヶー]+$/.test(x)));
const isKata = (r) => /^[ァ-ヶー]+$/.test(r ?? '');
/** A kanji's on readings, the table's first, then the JLPT list's, then Wiktionary's. */
const onsOf = (k) => [...new Set([...(isKata(READING.get(k)) ? [READING.get(k)] : []), ...(JLPT_ON.get(k) ?? []), ...onReadings(page(k))])];

// How near two on readings are: the same (voicing aside); the same kind of first consonant and the same ending; the
// same kind of consonant. Kinds: k/g; s/z/t/d (with sh, ch, ts, j); n; h/b/p/m; r; the rest (vowels, y, w).
const unvoice = (s) => s.normalize('NFD').replace(/[゙゚]/g, '').normalize('NFC');
const ROWS = [
  ['K', 'カキクケコ'],
  ['T', 'サシスセソタチツテト'],
  ['N', 'ナニヌネノ'],
  ['P', 'ハヒフヘホマミムメモ'],
  ['R', 'ラリルレロ'],
];
const kindOf = (r) => ROWS.find(([, s]) => s.includes(unvoice(r)[0]))?.[0] ?? 'V';
const endOf = (r) => (/[ウイクキツチン]$/.test(r) && r.length > 1 ? r.at(-1) : '');
const near = (a, b) => (unvoice(a) === unvoice(b) ? 3 : kindOf(a) !== kindOf(b) ? 0 : endOf(a) === endOf(b) ? 2 : 1);

const families = [...byPart]
  .map(([part, ks]) => {
    const kanji = [...new Set([...(READING.has(part) ? [part] : []), ...ks])].sort((a, b) => (a === part ? -1 : b === part ? 1 : order.get(a) - order.get(b)));
    // The part's sounds: its own on readings; none (a part that's not a kanji of its own), its family's table readings.
    const refs = onsOf(part).length ? onsOf(part) : kanji.map((k) => READING.get(k)).filter(isKata);
    const sound = new Map();
    for (const k of kanji) {
      // Its table reading when it's an on reading near the part's at all (空 クウ, 待 タイ): the one learnt first.
      if (isKata(READING.get(k)) && refs.some((x) => near(READING.get(k), x))) {
        sound.set(k, READING.get(k));
        continue;
      }
      let best = null;
      for (const r of onsOf(k)) {
        // Nearest the part's own first reading above all (工 コウ: 空 コウ rather than ク), then any of its readings.
        const score = refs.some((x) => near(r, x)) ? near(r, refs[0]) * 4 + Math.max(...refs.map((x) => near(r, x))) : 0;
        if (score && (!best || score > best.score)) best = { r, score };
      }
      sound.set(k, best?.r ?? READING.get(k));
    }
    // Its sound: the one most of the family shares (the part's own on a tie).
    const count = new Map();
    for (const k of kanji) count.set(sound.get(k), (count.get(sound.get(k)) ?? 0) + 1);
    const reading = [...count].sort((a, b) => b[1] - a[1] || (a[0] === sound.get(part) ? -1 : 1))[0][0];
    // The kanji whose sound reading isn't the one the table gives (空: コウ, the table's クウ).
    const read = Object.fromEntries(kanji.filter((k) => sound.get(k) !== READING.get(k)).map((k) => [k, sound.get(k)]));
    return { part, reading, kanji, ...(Object.keys(read).length ? { read } : {}) };
  })
  .filter((f) => f.kanji.length >= 2)
  .sort((a, b) => b.kanji.length - a.kanji.length || a.reading.localeCompare(b.reading, 'ja'));

const out = {
  about:
    "Which part of each kanji gives its sound, from the « Glyph origin » of its English Wiktionary entry (en.wiktionary.org, CC BY-SA 4.0; {{Han compound}} with the part marked phonetic); a shinjitai with none of its own takes its old form's (`via`), the part written as in Japanese today when the table has that form; only when that part is seen in the kanji as written today (the {{Han char}}'s ids=). Families: the kanji of the table sharing a sound part (two at least), the part first when it's in the table. Built by scripts/build-kanji-sounds.mjs.",
  sounds,
  families,
};
fs.writeFileSync(path.join(root, 'src/data/jlpt-kanji-sounds.json'), JSON.stringify(out) + '\n');
console.log(`${Object.keys(sounds).length} / ${KANJI.length} kanji with a sound part (${fromOld} through their old form; ${hidden} left out, the part no longer seen) · ${families.length} families · ${families.reduce((n, f) => n + f.kanji.length, 0)} kanji in them`);
console.log(families.slice(0, 12).map((f) => `${f.part}(${f.reading}) ${f.kanji.join('')}`).join('\n'));

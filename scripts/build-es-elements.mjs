// The periodic table's Spanish names (10 December 2026, the owner's request and permission: « le Wiktionary, vérifié avec
// le dictionnaire de la RAE »): the 118 names from English Wiktionary's Spanish periodic table (Template:table:periodic
// table/es, CC BY-SA 4.0), each looked up in the RAE's Diccionario de la lengua española (dle.rae.es, 24th edition,
// 10 December 2026): every one is an entry there but « ástato », which the DLE writes « astato ». The other spellings the
// DLE gives (its variants: criptón for kriptón, cinc for zinc…) are right answers too. Gender: all masculine but la plata.
//   node scripts/build-es-elements.mjs
import { writeFileSync } from 'node:fs';

const API = 'https://en.wiktionary.org/w/api.php';
const UA = { 'User-Agent': 'OmnidleSpanishBuild/1.0 (Spanish element names)' };
const url = `${API}?action=query&prop=revisions&rvprop=content&rvslots=main&titles=${encodeURIComponent('Template:table:periodic table/es')}&format=json&formatversion=2`;
const text = (await (await fetch(url, { headers: UA })).json()).query.pages[0].revisions[0].slots.main.content;
const names = new Map([...text.matchAll(/^\|(\d+)=([^|\n]+)$/gm)].map((m) => [Number(m[1]), m[2].trim()]));

/** Where the DLE writes it otherwise. */
const RAE_NAME = { 85: 'astato' };
/** The DLE's other spellings, each a variant it sends to the name. */
const RAE_VARIANTS = { 30: ['cinc'], 36: ['criptón'], 40: ['zirconio'], 74: ['volframio', 'tungsteno'], 103: ['laurencio'] };
const FEMININE = new Set([47]);

const elements = [];
for (let n = 1; n <= 118; n++) {
  const name = RAE_NAME[n] ?? names.get(n);
  if (!name) throw new Error(`${n}: no name on Wiktionary`);
  elements.push([n, FEMININE.has(n) ? 'f' : 'm', name, ...(RAE_VARIANTS[n] ?? [])]);
}
const out = {
  about: 'The 118 elements in Spanish: [number, gender, name, other spellings…].',
  source: 'Noms : Wiktionary (en.wiktionary.org, CC BY-SA 4.0), vérifiés dans le Diccionario de la lengua española de la RAE (dle.rae.es).',
  elements,
};
writeFileSync(new URL('../src/data/es-elements.json', import.meta.url), `${JSON.stringify(out)}\n`);
console.log(`${elements.length} elements: ${elements.map((e) => e.slice(2).join('/')).join(', ')}`);

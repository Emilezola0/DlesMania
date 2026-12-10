// The Spanish boss (10 December 2026, the owner's request: « fais la même chose » as for the Japanese one): la Señora Ñ,
// guardian of the language, all in French like the « Espagnol » section. Every Spanish word comes from the Instituto
// Cervantes' Plan Curricular (src/data/es-vocab.json, its lines' exclamations from its phrases, src/data/es-phrases.json);
// the French is written by AI, as everywhere in the section. Pictures are drawn by the app (src/lib/spanishArt.ts):
// "es:perro|el|chien" a word on its card, "es-emoji:🐕" a thing to name, "es-seal:Ñ" the guardian.
//   Knowledge Blitz and Name Chain: the list's words by topic (their French).
//   Radar: well-spelled words of the list against misspellings written by AI (cabesa for cabeza), each checked to be no
//          word of the list, no form of the conjugation table and no word the Wordle takes.
//   Final Blow: everyday things drawn as emoji, to name in Spanish. Signature (Hard): B1 words from their French.
// And the album's cards beyond the boss's: a card for every A1 and A2 word (src/data/es-cards.json).
//   node scripts/data/es-boss.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const at = (p) => new URL(`../../${p}`, import.meta.url);
const read = (p) => JSON.parse(readFileSync(at(p), 'utf8'));
const VOCAB = read('src/data/es-vocab.json');
const CONJ = read('src/data/es-conj.json');
const WORDLE = read('src/data/es-wordle.json');
const PHRASES = JSON.stringify(read('src/data/es-phrases.json'));

// « el agua »: the feminine nouns that take « el », as src/arcade/espanol.ts has them.
const EL_FEMININE = new Set([...readFileSync(at('src/arcade/espanol.ts'), 'utf8').match(/const EL_FEMININE = new Set\(\[([\s\S]*?)\]\)/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]));
const article = (text, g) => ({ m: 'el', f: EL_FEMININE.has(text.split(' ')[0]) ? 'el' : 'la', mf: 'el', mpl: 'los', fpl: 'las' })[g] ?? '';

/** Every word once, at its lowest level: { text, fr, theme, gender, level, art }. */
const WORDS = new Map();
for (const l of VOCAB.levels)
  for (const [text, fr, theme, gender] of l.words) if (!WORDS.has(text)) WORDS.set(text, { text, fr, theme, gender, level: l.level, art: article(text, gender) });
const word = (t) => {
  const w = WORDS.get(t);
  if (!w) throw new Error(`${t}: not in the PCIC's list`);
  return w;
};
/** Its senses, as the French gives them: « montre, horloge ; heure » → ["montre", "horloge", "heure"]. */
const senses = (fr) => fr.split(/\s*;\s*/).flatMap((s) => s.split(/,\s*(?![^()]*\))/)).map((s) => s.trim()).filter(Boolean);
/** The first two senses, for a card. */
const shortFr = (fr) => senses(fr).slice(0, 2).join(', ');
const cap = (s) => s[0].toLocaleUpperCase('es') + s.slice(1);
const withArt = (w) => (w.art ? `${w.art} ${w.text}` : w.text);
/** A word's spellings: itself, with its article (el perro), and for « el/la » nouns both. */
const spellings = (w) => [...new Set([w.text, ...(w.art ? [`${w.art} ${w.text}`] : []), ...(w.gender === 'mf' ? [`la ${w.text}`] : [])])];
const picture = (w, text = w.text) => `es:${text}|${w.art}|${shortFr(w.fr)}`;
const card = (t, image) => {
  const w = word(t);
  return { label: cap(w.text), image: image ?? picture(w), aliases: spellings(w).filter((s) => s !== cap(w.text)), reading: `${withArt(w)} — ${shortFr(w.fr)}` };
};

// ── Phase II, the Radar: words of the list, well spelled. Rarity follows what people love: « amor » won the vote for
// the most beautiful word of the language (Escuela de Escritores, 2006, 41,000 voters); then the words the
// « most beautiful words » lists keep coming back to (libertad, corazón, luna, sueño, estrella…), the everyday ones last.
const MEMBERS = ['amor', 'libertad', 'corazón', 'luna', 'sueño', 'estrella', 'mar', 'sol', 'paz', 'familia', 'fiesta', 'música', 'flor', 'cielo', 'playa', 'montaña', 'amigo', 'casa', 'agua', 'viento', 'nieve', 'isla', 'alegría', 'vida'];
const members = MEMBERS.map((t) => card(t));

// The impostors: misspellings of the list's words (written by AI), the mistakes learners make: b for v, s for z or c,
// j for g, y for ll, a forgotten or added h, a k for qu, an accent where there is none. None is Spanish: no word of
// the list, no form of the conjugation table, no word the Wordle takes (an accent alone aside: the Wordle has none).
const MISSPELT = [
  ['cabesa', 'cabeza'], ['jente', 'gente'], ['ermano', 'hermano'], ['yuvia', 'lluvia'], ['aser', 'hacer'], ['sapato', 'zapato'],
  ['yave', 'llave'], ['vonito', 'bonito'], ['aora', 'ahora'], ['uevo', 'huevo'], ['serveza', 'cerveza'], ['cavallo', 'caballo'],
  ['exámen', 'examen'], ['jóven', 'joven'], ['árvol', 'árbol'], ['sanahoria', 'zanahoria'], ['berdad', 'verdad'], ['imbierno', 'invierno'],
  ['bentana', 'ventana'], ['keso', 'queso'], ['ijo', 'hijo'], ['ospital', 'hospital'],
];
const strip = (s) => s.normalize('NFD').replace(/[̀-́̈]/g, '').normalize('NFC').toUpperCase();
const SPANISH = new Set([...WORDS.keys()]);
for (const v of CONJ.verbs) for (const x of JSON.stringify(v).match(/[a-záéíóúüñ]+/g) ?? []) SPANISH.add(x);
const WORDLE_WORDS = new Set([...Object.values(WORDLE.forms).flatMap((s) => s.split(' ')), ...WORDLE.words.split(' '), ...Object.keys(WORDLE.forms).map(strip)]);
const impostors = MISSPELT.map(([bad, good]) => {
  const w = word(good);
  if (SPANISH.has(bad)) throw new Error(`${bad} is Spanish: never an impostor`);
  if (strip(bad) !== strip(good) && WORDLE_WORDS.has(strip(bad))) throw new Error(`${bad}: the Wordle takes it`);
  return { label: `${cap(bad)} (faute)`, image: picture(w, bad), reading: `s’écrit « ${withArt(w)} » — ${shortFr(w.fr)}` };
});

// ── Phase III, the Final Blow: everyday things of the list (A1, A2) drawn as emoji, to name in Spanish. The first an
// epic find, the next three rare.
const THINGS = [
  ['guitarra', '🎸'], ['paella', '🥘'], ['caballo', '🐎'], ['bicicleta', '🚲'], ['perro', '🐕'], ['gato', '🐈'], ['vaca', '🐄'], ['cerdo', '🐖'],
  ['pájaro', '🐦'], ['pez', '🐟'], ['manzana', '🍎'], ['plátano', '🍌'], ['fresa', '🍓'], ['queso', '🧀'], ['huevo', '🥚'], ['pan', '🍞'],
  ['leche', '🥛'], ['tomate', '🍅'], ['zanahoria', '🥕'], ['café', '☕'], ['zapato', '👞'], ['sombrero', '🎩'], ['reloj', '⌚'], ['llave', '🔑'],
  ['teléfono', '📱'], ['ordenador', '💻'], ['cama', '🛏️'], ['silla', '🪑'], ['puerta', '🚪'], ['avión', '✈️'], ['barco', '⛵'], ['autobús', '🚌'],
  ['tren', '🚆'], ['coche', '🚗'], ['libro', '📖'], ['lápiz', '✏️'], ['árbol', '🌳'], ['nube', '☁️'], ['lluvia', '🌧️'], ['diente', '🦷'],
  ['nariz', '👃'], ['ojo', '👁️'], ['mano', '✋'], ['pie', '🦶'],
];
const finale = THINGS.map(([t, e]) => card(t, `es-emoji:${e}`));

// ── Knowledge Blitz and Name Chain: the list's words about one thing, found by their French (one of a word's first
// three senses is exactly one of these). Each answers to itself and with its article; a spelling two topics share
// goes to the first only.
const TOPICS = {
  Animal: 'chien, chat, cheval, vache, cochon, porc, oiseau, poisson (vivant), souris, lapin, lion, éléphant, serpent, singe, ours, tigre, loup, renard, mouton, poule, coq, canard, grenouille, tortue, baleine, dauphin, requin, abeille, fourmi, mouche, moustique, papillon, araignée, insecte, âne, chèvre, taureau, aigle, perroquet, girafe, zèbre, rat, chameau, crocodile, pigeon, cerf, écureuil, hibou, ver',
  Aliment: 'pain, riz, viande, poisson (à manger), œuf, lait, fromage, beurre, sucre, sel, poivre, huile, fruit, pomme, poire, orange, banane, fraise, raisin, citron, pêche, melon, tomate, pomme de terre, oignon, ail, carotte, salade, laitue, légume, haricot, pâtes, soupe, gâteau, chocolat, bonbon, glace, jambon, saucisse, poulet, porc, bœuf, café, thé, eau, jus, bière, vin, paella, biscuit, yaourt, céréales, sandwich, pizza, hamburger, tortilla, miel, confiture, crème',
  'Partie du corps': 'tête, visage, œil, oreille, nez, bouche, dent, langue, lèvre, cou, gorge, épaule, bras, main, doigt, ongle, jambe, pied, genou, dos, ventre, estomac, poitrine, cœur, os, peau, cheveux, poil, sang, cerveau, front, joue, coude, poignet, orteil, taille, cuisse, cheville, menton',
  'Membre de la famille': 'père, mère, parents, frère, sœur, fils, fille, enfant, bébé, grand-père, grand-mère, petit-fils, petite-fille, oncle, tante, cousin, neveu, nièce, mari, femme, épouse, époux, papa, maman, beau-père, belle-mère, gendre, belle-fille, petits-enfants, grands-parents',
  Couleur: 'rouge, bleu, vert, jaune, blanc, noir, marron, violet, rose, orange, gris, doré, argenté, beige, brun',
  Lieu: 'école, université, hôpital, gare, banque, poste, bureau de poste, bibliothèque, musée, parc, magasin, boutique, supermarché, restaurant, hôtel, maison, cuisine, salle de bains, toilettes, bureau, entreprise, usine, église, ville, village, pays, plage, montagne, forêt, rue, place, pharmacie, marché, cinéma, théâtre, aéroport, stade, piscine, café, bar, port, campagne, jardin, chambre, salon, école maternelle, collège, lycée, boulangerie, mairie, commissariat',
  'Jour ou saison': 'lundi, mardi, mercredi, jeudi, vendredi, samedi, dimanche, aujourd’hui, demain, hier, matin, midi, après-midi, soir, nuit, printemps, été, automne, hiver, week-end, semaine, mois, année, janvier, février, mars, avril, mai, juin, juillet, août, septembre, octobre, novembre, décembre',
};
const PLURAL = { Animal: 'animaux', Aliment: 'aliments ou boissons', 'Partie du corps': 'parties du corps', 'Membre de la famille': 'membres de la famille', Couleur: 'couleurs', Lieu: 'lieux', 'Jour ou saison': 'jours, moments ou saisons' };
const first3 = (fr) => senses(fr).slice(0, 3).map((s) => s.toLowerCase());
const spelled = new Set();
const key = (s) => strip(s).toLowerCase().replace(/[^a-zñ0-9]/g, '');
const words = (topic, levels = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']) => {
  const keys = new Set(TOPICS[topic].split(/,\s*/));
  const out = [];
  for (const w of WORDS.values()) {
    if (!levels.includes(w.level) || !first3(w.fr).some((s) => keys.has(s))) continue;
    const forms = spellings(w);
    if (forms.some((f) => spelled.has(key(f)))) continue;
    forms.forEach((f) => spelled.add(key(f)));
    out.push(forms.join('|'));
  }
  return out;
};
const chainTopics = ['Animal', 'Aliment', 'Lieu', 'Partie du corps', 'Couleur'];
const chainCategories = chainTopics.map((label) => ({ label, entities: words(label) }));
spelled.clear();
// The Blitz: five words of a topic, any level (A1 and A2 must give at least six).
const blitz = Object.keys(TOPICS)
  .filter((t) => words(t, ['A1', 'A2']).length >= 6 && !spelled.clear())
  .map((topic) => ({ prompt: `Nomme 5 ${PLURAL[topic]} en espagnol`, count: 5, answers: words(topic) }));

// ── Hard's Signature: B1 nouns from their French, one clear sense that no other word of the list has, and not
// one that gives the word away (golf, le golf).
const bySense = new Map();
for (const w of WORDS.values()) for (const s of senses(w.fr)) bySense.set(s, (bySense.get(s) ?? 0) + 1);
const clues = [...WORDS.values()]
  .filter((w) => w.level === 'B1' && /^(m|f)$/.test(w.gender) && senses(w.fr).length === 1 && /^[a-zàâçéèêëîïôûùüÿœ' -]{3,16}$/.test(w.fr) && !MEMBERS.includes(w.text) && bySense.get(w.fr) === 1 && !key(w.fr).includes(key(w.text).slice(0, 4)))
  .filter((_, i) => i % 7 === 0)
  .slice(0, 24)
  .map((w) => ({ text: w.fr, answer: spellings(w).join('|'), reading: withArt(w) }));

// The lines' Spanish is the PCIC's too (its phrases: ¡Hola!, ¡Muy bien!, ¡Qué bien!, ¡Enhorabuena!, Otra vez, Bien hecho).
for (const s of ['Hola', 'Muy bien', 'Qué bien', 'Enhorabuena', 'Otra vez', 'Bien hecho']) if (!PHRASES.includes(s)) throw new Error(`${s}: not in the PCIC's phrases`);
const boss = {
  id: 'espagnol',
  domain: 'anime',
  category: 'language',
  franchise: 'Espagnol',
  aliases: ['espagnol', 'español', 'spanish', 'castellano', 'pcic'],
  images: 'none',
  // Its own Final Blow only: the set's other cards show their word written (src/boss/faces.ts).
  finaleOwnOnly: true,
  boss: { name: 'Señora Ñ', title: 'Gardienne de la langue', color: '#c60b1e', image: 'es-seal:Ñ' },
  lines: {
    intro: '¡Hola, estudiante! Six niveaux, des milliers de mots, et pas un accent à sa place par hasard. Montre-moi ce que tu as appris.',
    phase2: 'Certains de ces mots sont mal écrits : un b pour un v, un h oublié, un s pour un z… Garde les bons, renvoie les fautes !',
    phase3: 'Dernier examen ! Nomme chaque chose en espagnol avant la sonnerie.',
    hit: ['¡Muy bien!', '¡Qué bien!', 'Correct. Hmm.'],
    hurt: ['¡No!', 'Faux ! Révise ton vocabulaire.', 'Attention à l’orthographe !', 'C’était une faute, estudiante.'],
    win: '¡Enhorabuena! Tu as réussi. Garde mes mots : ils sont à toi maintenant.',
    lose: 'Raté. Reprends la liste A1 et reviens demain.',
    secret: 'Une dernière leçon, sans manuel. Je dis un mot ; tu réponds par un autre de la même famille. Pas de répétition !',
    secretOk: ['¡Muy bien!', '¡Otra vez!', '¡Bien hecho!'],
    secretLost: 'Le silence ? Alors la leçon est finie.',
  },
  blitz,
  radar: { members, impostors },
  finale,
  secret: { categories: chainCategories },
  signature: { label: 'Vocabulaire B1', prompt: 'Comment dit-on en espagnol ?', clues },
};

// ── The album's cards beyond the boss's: every A1 and A2 word, named by itself (a word written two ways once).
const taken = new Set([...members, ...finale].map((c) => c.label.toLowerCase()));
const roster = [];
for (const level of ['A1', 'A2'])
  [...WORDS.values()]
    .filter((w) => w.level === level && /^[a-záéíóúüñ]/i.test(w.text))
    .forEach((w, i) => {
      const name = cap(w.text);
      if (taken.has(name.toLowerCase())) return;
      taken.add(name.toLowerCase());
      roster.push([name, w.text, w.art, shortFr(w.fr), level, level === 'A2' && i % 5 === 0 ? 'rare' : 'common']);
    });
// And what the boss's own cards say: [name, word, article, French, level].
const described = [...MEMBERS, ...THINGS.map(([t]) => t)].map((t) => word(t)).map((w) => [cap(w.text), w.text, w.art, shortFr(w.fr), w.level]);
writeFileSync(at('src/data/es-cards.json'), `${JSON.stringify({ described, roster })}\n`);

const bosses = read('src/data/bosses.json');
const i = bosses.findIndex((b) => b.id === boss.id);
if (i >= 0) bosses[i] = boss;
else bosses.push(boss);
writeFileSync(at('src/data/bosses.json'), `${JSON.stringify(bosses, null, 2)}\n`);
console.log(`espagnol: ${members.length} members, ${impostors.length} impostors, ${finale.length} final blow, ${blitz.length} blitz (${blitz.map((b) => b.answers.length).join('/')}), chain ${chainCategories.map((c) => c.entities.length).join('/')}, ${clues.length} signature clues, ${roster.length} more album cards`);

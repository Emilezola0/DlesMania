import { listSeconds } from '../gacha/economy';
import { BOSSES } from '../data/bosses';
import { GENSHIN } from '../specialist/genshin';
import { LOL } from '../specialist/lol';
import { MARVEL } from '../specialist/marvel';
import { DRAGON_BALL, HARRY_POTTER, MINECRAFT, NARUTO, STAR_WARS } from '../specialist/extra';
import { BASIC_KANA, JLPT_LEVELS, JLPT_THEMES, kanaRomaji, type JlptEntry } from './jlpt';
import { romajiSpellings, toHiragana } from '../lib/romaji';
import type { BlitzPrompt, Domain } from '../types';

/** A list to name in full against the clock. */
export interface NameList {
  id: string;
  /** "Devil Fruits", "Champions from Demacia"... */
  title: string;
  franchise: string;
  domain: Domain;
  answers: BlitzPrompt['answers'];
  /** Time allowed, in seconds. */
  seconds: number;
}

/** "Name 5 champions from Demacia" → "Champions from Demacia"; "Name the 6 Infinity Stones" → "Infinity Stones". */
const titleOf = (prompt: string) => {
  const t = prompt.replace(/^name (the )?(\d+ )?(every |all (the )?)?/i, '').trim();
  return t[0].toUpperCase() + t.slice(1);
};

/** So many seconds a name, between a floor and a ceiling: src/data/tuning/games.json. */
const timeFor = (n: number) => listSeconds(n);

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// JLPT's lists are its themes (below), not its boss's Blitz.
const fromBosses: NameList[] = BOSSES.filter((b) => b.category !== 'language').flatMap((b) =>
  b.blitz
    // A few answers make a poor list: the Blitz asks for some of them, here it's all of them.
    .filter((p) => p.answers.length >= 6)
    .map((p) => ({ id: `${b.id}-${slug(titleOf(p.prompt))}`, title: titleOf(p.prompt), franchise: b.franchise, domain: b.domain, answers: p.answers, seconds: timeFor(p.answers.length) })),
);

const roster = (id: string, title: string, franchise: string, domain: Domain, items: { name: string; aliases?: string[] }[]): NameList => ({
  id,
  title,
  franchise,
  domain,
  answers: items.map((x) => ({ name: x.name, aliases: x.aliases ?? [] })),
  seconds: timeFor(items.length),
});

/** Whole rosters from the Specialist data: the big ones. */
const rosters: NameList[] = [
  roster('lol-champions', 'Every champion', 'League of Legends', 'games', LOL.champions),
  roster('genshin-characters', 'Every playable character', 'Genshin Impact', 'games', GENSHIN.characters),
  roster('mcu-films', 'Every MCU film', 'Marvel Cinematic Universe', 'cinema', MARVEL.films),
  // From the franchises' open data (src/specialist/extra.ts): lists the bosses don't have.
  ...['Gryffindor', 'Slytherin', 'Ravenclaw', 'Hufflepuff'].map((house) => roster(`hp-${house.toLowerCase()}`, `${house}s`, 'Harry Potter', 'cinema', HARRY_POTTER.filter((c) => c.house === house))),
  roster('sw-rebels', 'Members of the Rebel Alliance', 'Star Wars', 'cinema', STAR_WARS.filter((c) => c.affiliations.includes('Alliance to Restore the Republic'))),
  roster('sw-empire', 'Servants of the Galactic Empire', 'Star Wars', 'cinema', STAR_WARS.filter((c) => c.affiliations.includes('Galactic Empire'))),
  roster('naruto-uchiha', 'Uchiha clan members', 'Naruto', 'anime', NARUTO.filter((c) => c.clan === 'Uchiha')),
  roster('naruto-hyuga', 'Hyūga clan members', 'Naruto', 'anime', NARUTO.filter((c) => /^Hy[uū]{1,2}ga$/.test(c.clan))),
  roster('naruto-jinchuriki', 'Jinchūriki', 'Naruto', 'anime', NARUTO.filter((c) => c.classification.some((x) => /^Jinch/.test(x)))),
  roster('naruto-suna', 'Sand Village ninja', 'Naruto', 'anime', NARUTO.filter((c) => c.village === 'Sunagakure')),
  roster('dbz-gods', 'Gods and Angels', 'Dragon Ball Z', 'anime', DRAGON_BALL.filter((c) => c.race === 'God' || c.race === 'Angel')),
  roster('dbz-kais', 'Kais and Supreme Kais', 'Dragon Ball Z', 'anime', DRAGON_BALL.filter((c) => c.race === 'Core Person')),
  roster('mc-hostile', 'Every hostile mob', 'Minecraft', 'games', MINECRAFT.mobs.filter((m) => m.kind === 'Hostile')),
  roster('mc-passive', 'Every passive mob', 'Minecraft', 'games', MINECRAFT.mobs.filter((m) => m.kind === 'Passive')),
  roster('mc-foods', 'Every food', 'Minecraft', 'games', MINECRAFT.foods),
].filter((l) => l.answers.length >= 6);

/**
 * JLPT themes: every word of a theme, named in Japanese — in romaji ("inu", long vowels or not), in kana or
 * in kanji. A word listed twice (two levels, two senses) counts once.
 */
/** Words to name: each once, shown with its kana and romaji, named by any of them (or in kanji). */
function wordAnswers(entries: JlptEntry[]) {
  const words = new Map<string, { jlpt: string; name: string; aliases: string[] }>();
  for (const e of entries) {
    if (words.has(e.text)) continue;
    const readings = e.reading.split(/[/／・、\s]+/).filter(Boolean);
    const forms = e.text.split(/[/／\s]+/).filter(Boolean);
    words.set(e.text, {
      jlpt: e.id,
      // The word, its kana and its romaji: every name named shows how it's read.
      name: readings[0] && readings[0] !== e.text ? `${e.text} · ${readings[0]} (${romajiSpellings(readings[0])[0]})` : `${e.text} (${romajiSpellings(e.text)[0]})`,
      aliases: [...new Set([...forms, ...readings, ...readings.map(toHiragana), ...readings.flatMap(romajiSpellings)])],
    });
  }
  return [...words.values()];
}

/** Kanji to name: by the kanji itself, or by any of its readings (on or kun, kana or romaji; a kun reading's okurigana or not). */
function kanjiAnswers(entries: JlptEntry[]) {
  const seen = new Set<string>();
  return entries.flatMap((e) => {
    if (seen.has(e.text)) return [];
    seen.add(e.text);
    const readings = e.reading
      .split(/[・、/\s]+/)
      .flatMap((r) => [r.replace(/[.\-～~]/g, ''), r.split('.')[0].replace(/[-～~]/g, '')])
      .map(toHiragana)
      .filter(Boolean);
    return [{ jlpt: e.id, name: `${e.text} · ${e.reading}`, aliases: [...new Set([e.text, ...readings, ...readings.flatMap(romajiSpellings)])] }];
  });
}

/** Grammar points to name: as the list writes them, without the ～ (and a reading in brackets as another way). */
function grammarAnswers(level: string, points: string[]) {
  return points.map((g) => {
    const bare = g.replace(/[～~]/g, '').trim();
    const inBrackets = /[（(]([^）)]+)[）)]/.exec(bare)?.[1];
    const outside = bare.replace(/[（(][^）)]*[）)]/g, '').trim();
    const kana = [outside, inBrackets].filter((x): x is string => !!x && /^[ぁ-ゖァ-ヶー\s]+$/.test(x));
    return { grammar: `${level}|${g}`, name: g, aliases: [...new Set([bare, outside, ...(inBrackets ? [inBrackets] : []), ...kana.map(toHiragana), ...kana.flatMap((k) => romajiSpellings(k.replace(/\s/g, '')))].filter(Boolean))] };
  });
}

/** What a JLPT list's answer is, to put it on a review list: its entry (a word or kanji), or its grammar point ("N4|～ばよかった"). */
export const jlptKeyOf = (a: BlitzPrompt['answers'][number]) => a as { jlpt?: string; grammar?: string };

/** Whole levels: every word, every kanji or every grammar point of N5 … N1. */
const KIND_LABEL = { vocab: 'Vocabulary', kanji: 'Kanji', grammar: 'Grammar' } as const;
const jlptLevels: NameList[] = JLPT_LEVELS.flatMap((l) =>
  (['vocab', 'kanji', 'grammar'] as const).map((kind) => {
    const deck = l.decks.find((d) => d.kind === kind);
    const answers = kind === 'grammar' ? grammarAnswers(l.level, l.grammar) : kind === 'kanji' ? kanjiAnswers(deck!.entries) : wordAnswers(deck!.entries);
    return { id: `jlpt-${l.level.toLowerCase()}-${kind}`, title: `${l.level} ${KIND_LABEL[kind]}`, franchise: 'Japanese', domain: 'anime' as Domain, answers, seconds: timeFor(answers.length) };
  }),
);

/** The kana: the 46 signs of the basic syllabary of each script, named by their romaji (or typed as kana). */
const kanaLists: NameList[] = (['hiragana', 'katakana'] as const).map((script) => {
  // ん is "nn" here (as typed on a Japanese keyboard): "n" alone would name it before "na", "ni"… are typed out.
  const romaji = (k: string) => (toHiragana(k) === 'ん' ? ['nn', "n'"] : kanaRomaji(k));
  const answers = BASIC_KANA[script].map((e) => ({ jlpt: e.id, name: `${e.text} (${toHiragana(e.text) === 'ん' ? 'nn' : e.meaning})`, aliases: [...new Set([e.text, toHiragana(e.text), ...romaji(e.text)])] }));
  return { id: `jlpt-kana-${script}`, title: script === 'hiragana' ? 'あ Hiragana' : 'ア Katakana', franchise: 'Japanese', domain: 'anime' as Domain, answers, seconds: timeFor(answers.length) };
});

const jlpt: NameList[] = [
  ...kanaLists,
  ...jlptLevels,
  ...JLPT_THEMES.map((t) => {
    const answers = wordAnswers(t.entries);
    return { id: `jlpt-${t.id.replace(/^theme-/, '')}`, title: `${t.icon} ${t.label} in Japanese`, franchise: 'Japanese', domain: 'anime' as Domain, answers, seconds: timeFor(answers.length) };
  }),
];

/** Same title in one franchise (two bosses can ask for the same thing): the first stays. */
export const NAME_LISTS: NameList[] = [...rosters, ...fromBosses, ...jlpt].filter((l, i, all) => all.findIndex((o) => o.id === l.id) === i);

export const nameList = (id: string | undefined) => NAME_LISTS.find((l) => l.id === id);

/** Lists grouped by franchise, in the order they come. */
export function listsByFranchise(): [string, NameList[]][] {
  const groups = new Map<string, NameList[]>();
  for (const l of NAME_LISTS) groups.set(l.franchise, [...(groups.get(l.franchise) ?? []), l]);
  return [...groups];
}

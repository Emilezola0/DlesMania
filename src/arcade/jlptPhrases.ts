// « Vie quotidienne – 800 expressions », the owner's Anki deck (5 December 2026, the owner's request):
// everyday phrases by theme, each with its French translation and its recording. Readings written by AI (check them).
import data from '../data/jlpt-phrases.json';
import { shuffle } from '../lib/rng';

export interface Phrase {
  id: string;
  /** The Japanese, possibly on several lines (• one way / • another). */
  text: string;
  /** Its reading in kana, line for line; empty when the phrase has no kanji (it reads as written). */
  reading: string;
  /** The French translation, as the deck gives it. */
  fr: string;
  /** Its recording, in public/audio/phrases/. */
  audio: string;
  theme: string;
}

export interface PhraseTheme {
  id: string;
  title: string;
  icon: string;
  phrases: Phrase[];
}

type Raw = {
  id: string;
  title: string;
  icon: string;
  phrases: [string, string, string, number][];
};

export const PHRASE_THEMES: PhraseTheme[] = (data.themes as Raw[]).map((t) => ({
  id: t.id,
  title: t.title,
  icon: t.icon,
  phrases: t.phrases.map(([text, reading, fr, n]) => ({
    id: `phrase:${n}`,
    text,
    reading,
    fr,
    audio: `${import.meta.env.BASE_URL}audio/phrases/${n}.mp3`,
    theme: t.id,
  })),
}));

/** Every theme at once. */
export const ALL_PHRASES: PhraseTheme = {
  id: 'all',
  title: 'Toutes les expressions',
  icon: '🗾',
  phrases: PHRASE_THEMES.flatMap((t) => t.phrases),
};

export const phraseTheme = (id: string | undefined) => (id === 'all' ? ALL_PHRASES : PHRASE_THEMES.find((t) => t.id === id));

/** Where the best streak of a theme is kept (a learning key: jlpt-…). */
export const phraseKey = (theme: string) => `jlpt-phrases:${theme}`;

export const PHRASES_SOURCE =
  'Expressions et traductions : paquet Anki « Vie quotidienne – 800 expressions Français – Japonais » (d’après le guide de conversation Lonely Planet), enregistrements Forvo. Lectures en kana écrites par l’IA, à vérifier.';

export interface PhraseQuestion {
  phrase: Phrase;
  options: string[];
}

/** A phrase not asked lately, with three other translations of its theme (never one that reads the same). */
export function phraseQuestion(theme: PhraseTheme, recent: Set<string>): PhraseQuestion {
  const fresh = theme.phrases.filter((p) => !recent.has(p.id));
  const pool = fresh.length ? fresh : theme.phrases;
  const phrase = pool[Math.floor(Math.random() * pool.length)];
  // In "all", the wrong answers come from the phrase's own theme: closer, so harder.
  const home = PHRASE_THEMES.find((t) => t.id === phrase.theme)!;
  const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  const taken = new Set([norm(phrase.fr)]);
  const wrong: string[] = [];
  for (const p of shuffle(home.phrases, Math.random)) {
    if (wrong.length >= 3) break;
    if (p.text === phrase.text || taken.has(norm(p.fr))) continue;
    taken.add(norm(p.fr));
    wrong.push(p.fr);
  }
  return { phrase, options: shuffle([phrase.fr, ...wrong], Math.random) };
}

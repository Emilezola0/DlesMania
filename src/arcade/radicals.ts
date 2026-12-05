// The 214 kanji radicals of the owner's « Tableau des kanjis » (src/data/jlpt-radicals.json): on their own, light, for
// the radicals' card set (src/gacha/cards.ts) as well as the kanji table's games (src/arcade/kanjiKeys.ts).
import data from '../data/jlpt-radicals.json';

export interface Radical {
  number: number;
  char: string;
  /** Its other shape inside a kanji (氵 for 水), if it has one. */
  variant: string;
  /** Its names in kana (ひと・にんべん). */
  names: string[];
  meaning: string;
  strokes: number;
  colour: string;
}

type RawRadical = [number, string, string, string, string, number, string];

export const RADICALS: Radical[] = (data.radicals as RawRadical[]).map(([number, char, variant, names, meaning, strokes, colour]) => ({
  number,
  char,
  variant,
  names: names.split('・'),
  meaning,
  strokes,
  colour,
}));

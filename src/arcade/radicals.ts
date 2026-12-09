// The 214 kanji radicals of the owner's « Tableau des kanjis » (src/data/jlpt-radicals.json): on their own, light, for
// the radicals' card set (src/gacha/cards.ts) as well as the kanji table's games (src/arcade/kanjiKeys.ts).
import data from '../data/jlpt-radicals.json';

/** Where a radical sits in a kanji: へん left, つくり right, かんむり top, あし bottom, たれ upper left, にょう lower left, かまえ around. */
export type Place = 'hen' | 'tsukuri' | 'kanmuri' | 'ashi' | 'tare' | 'nyou' | 'kamae';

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
  /** Its names by place (にんべん: へん, 亻), from JMdict; `place` empty when the name doesn't say. */
  places: { name: string; place: Place | ''; shape?: string }[];
}

type RawRadical = [number, string, string, string, string, number, string, [string, string, string?][]?];

export const RADICALS: Radical[] = (data.radicals as RawRadical[]).map(([number, char, variant, names, meaning, strokes, colour, places = []]) => ({
  number,
  char,
  variant,
  names: names.split('・'),
  meaning,
  strokes,
  colour,
  places: places.map(([name, place, shape]) => ({ name, place: place as Place | '', ...(shape ? { shape } : {}) })),
}));

/** All of a radical's names: its own, then those it takes by place (ひと, にんべん, ひとやね…). Each is a right answer. */
export const radicalNames = (r: Radical): string[] => [...new Set([...r.names, ...r.places.map((p) => p.name)])];

/** Every shape a radical takes (人 亻; 水 氵 氺; 攴 攵), its own first. */
export const radicalForms = (r: Radical): string[] => [...new Set([r.char, ...r.variant.split(/s+/), ...r.places.map((p) => p.shape ?? '')].filter(Boolean))];

/** The place a radical's first name by place says (人: へん, for にんべん); '' when none does. */
export const mainPlace = (r: Radical): Place | '' => r.places.find((p) => p.place)?.place ?? '';

/** The seven places, in French: where each sits, its name in Japanese and kanji built so: [the radical, the rest, the kanji], each kanji under that radical in the table. */
export const PLACES: { place: Place; name: string; kanji: string; fr: string; examples: [string, string, string][] }[] = [
  { place: 'hen', name: 'へん', kanji: '偏', fr: 'à gauche', examples: [['亻', '木', '休'], ['氵', '毎', '海'], ['言', '舌', '話']] },
  { place: 'tsukuri', name: 'つくり', kanji: '旁', fr: 'à droite', examples: [['刂', '歹', '列'], ['阝', '者', '都'], ['頁', '豆', '頭']] },
  { place: 'kanmuri', name: 'かんむり', kanji: '冠', fr: 'en haut', examples: [['艹', '化', '花'], ['宀', '女', '安'], ['雨', '田', '雷']] },
  { place: 'ashi', name: 'あし', kanji: '脚', fr: 'en bas', examples: [['儿', '口', '兄'], ['灬', '占', '点'], ['心', '田', '思']] },
  { place: 'tare', name: 'たれ', kanji: '垂', fr: 'en haut à gauche', examples: [['广', '占', '店'], ['疒', '丙', '病'], ['尸', '由', '届']] },
  { place: 'nyou', name: 'にょう', kanji: '繞', fr: 'en bas à gauche', examples: [['辶', '首', '道'], ['走', '己', '起'], ['廴', '正', '延']] },
  { place: 'kamae', name: 'かまえ', kanji: '構', fr: 'autour', examples: [['門', '日', '間'], ['囗', '玉', '国'], ['匸', '矢', '医']] },
];
export const PLACE = new Map(PLACES.map((p) => [p.place, p]));

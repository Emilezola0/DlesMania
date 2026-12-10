export type Domain = 'games' | 'anime' | 'cinema' | 'music';

export type GameType =
  | 'classic'
  | 'quote'
  | 'audio'
  | 'voice'
  | 'emoji'
  | 'visual'
  | 'timeline'
  | 'item'
  | 'location'
  | 'tiles'
  | 'connections'
  /** Music only: the song's first notes, from 0.5 s. */
  | 'intro'
  /** Music only: a passage from anywhere in the song, a different spot each round. */
  | 'needle'
  /** Music only: five songs, one try each. */
  | 'blindtest';

/** An image that can be blurred/pixelated. `image` is resolved from `wiki` by scripts/enrich-media.mjs. */
export interface MediaRef {
  /** English Wikipedia article title used to look up an image. */
  wiki?: string;
  /** Direct image URL (resolved or hand-picked). */
  image?: string;
}

export interface Clue extends MediaRef {
  name: string;
  description: string;
  /** Where the Location round zooms in from, as [x%, y%] of the image (default: centre). */
  focus?: [number, number];
  /**
   * Image source for scripts/enrich-media.mjs when `wiki` isn't enough:
   * "fandom:<wiki>:<Title>", "fandom:<wiki>" (searches the work's wiki for `name`), "wp:<Title>" or a URL.
   */
  src?: string;
}

/**
 * A single guessable work: a game, anime, film or album.
 * The JSON shape is documented in schema/work.schema.json.
 */
export interface Work {
  id: string;
  name: string;
  /** French release title when it differs; accepted as an answer like `name`. */
  nameFr?: string;
  /** Disambiguation shown in autocomplete (artist for albums, etc.). */
  subtitle?: string;
  /**
   * The first day (YYYY-MM-DD) the dailies may draw it: a work added later stays out of the days before, so they keep
   * the rounds they had (each day depends on all those before it). Free Play has it at once.
   */
  from?: string;
  aliases?: string[];
  domain: Domain;
  year: number;
  genres: string[];
  /** Studio, developer, publisher or record label. */
  studio: string;
  /** Primary creator: director, lead designer, mangaka or artist. */
  creator: string;
  origin: string;
  /** Games: platform family. Anime: TV / Film. Cinema: Live-action / Animated. Music: release type. */
  format: string;
  /** Anime only: Manga / Original / Light Novel... */
  source?: string;
  /** Games only: platforms it shipped on (partial matches in Classic). */
  platforms?: string[];
  characters?: string[];
  themes?: string[];
  /** Credit lines; the first is used as a hint. */
  credits: string[];
  /** Fandom wiki slug for the work (e.g. "zelda"), used to find item and location images. */
  fandom?: string;
  /** Cover art / poster, used by the Pixelated mini-game. */
  cover?: MediaRef;
  quote?: { text: string; speaker?: string };
  /** Music only: notable track titles, revealed one by one in the Quote mini-game. */
  tracks?: string[];
  /** Music (songs): written clues, vaguest first — where it's from, then who made it; one more per miss in the Quote round. */
  facts?: string[];
  audio?: {
    /** Text description, shown when no clip is available and as a hint. */
    clue: string;
    youtubeId?: string;
    /** Second the snippet starts at. */
    start?: number;
    /** Search query used by scripts/enrich-media.mjs to find a clip. */
    query?: string;
  };
  /** Voice game: a character's original voice acting — no openings, endings or soundtrack. */
  /** `lang: 'fr'` marks a French dub (VF), used when no clip in the original Japanese was found. */
  voice?: { speaker: string; youtubeId?: string; start?: number; query?: string; lang?: 'fr' };
  emoji?: string;
  item?: Clue;
  location?: Clue;
  visual?: { icon: string; colors: [string, string] };
}

/** Yellow (straightforward) → Purple (trickiest), as in NYT Connections. */
export type ConnectionsLevel = 0 | 1 | 2 | 3;

export interface ConnectionsTile {
  label: string;
  /** Resolved by scripts/enrich-connections.mjs. */
  image?: string;
}

export interface ConnectionsPuzzle {
  id: string;
  /** Domain whose daily can use it; 'mixed' puzzles appear in free play only. */
  domain: Domain | 'mixed';
  /** Optional universe the whole grid is about, e.g. "Final Fantasy". */
  theme?: string;
  groups: { label: string; level: ConnectionsLevel; items: ConnectionsTile[] }[];
  /** The first day (YYYY-MM-DD) the dailies may draw it: a grid added later leaves the days before as they were. */
  from?: string;
}

/** Everything needed to deterministically render one round. */
export interface RoundSpec {
  type: GameType;
  domain: Domain | 'mixed';
  /** Deterministic per-round seed (tile shuffles, timeline order...). */
  seed: number;
  targetId?: string;
  workIds?: string[];
  puzzleId?: string;
}

export type RoundStatus = 'playing' | 'won' | 'lost';

/** Persisted gameplay state of one round. Each game derives its view from `guesses`. */
export interface RoundRecord {
  status: RoundStatus;
  guesses: string[];
  score: number;
}

export interface GameProps {
  spec: RoundSpec;
  record: RoundRecord;
  onChange: (record: RoundRecord) => void;
}

export const EMPTY_RECORD: RoundRecord = { status: 'playing', guesses: [], score: 0 };

// ---------------------------------------------------------------- Boss Battle

/** A picture card in a boss fight. `image` is resolved by scripts/enrich-bosses.mjs. */
export interface BossCard {
  label: string;
  image?: string;
  /** Other accepted spellings when the card has to be named (Final Blow). */
  aliases?: string[];
  /** The French name, when it differs (also among the aliases): shown when names are in French. */
  fr?: string;
  /** JLPT: the kanji's readings, shown once the card is answered (the games are there to learn). */
  reading?: string;
  /** Shown whole (zoomed out, not cropped to the square): wide pictures such as weapons. */
  whole?: boolean;
}

/** Phase 1: "Name 5 champions from Demacia". */
export interface BlitzPrompt {
  prompt: string;
  /** How many valid answers win the phase. */
  count: number;
  answers: { name: string; aliases: string[] }[];
}

export interface Boss {
  id: string;
  domain: Domain;
  /** "other": shown under Boss Battle's Other tab instead of its domain's (Unreal Engine Blueprints…). */
  category?: 'other' | 'language';
  franchise: string;
  aliases: string[];
  boss: { name: string; title: string; image?: string; color: string };
  lines: {
    intro: string;
    /** Said when phase 2 / phase 3 begins. */
    phase2: string;
    phase3: string;
    /** Random reactions when the player lands a blow / takes damage. */
    hit: string[];
    hurt: string[];
    win: string;
    lose: string;
    /** The secret phase after the life bar (Medium's Name Chain, Hard's Signature): its opening, a good answer, the losing one. */
    secret?: string;
    secretOk?: string[];
    secretLost?: string;
  };
  blitz: BlitzPrompt[];
  /** Phase 2: cards that belong to the franchise, and look-alikes from elsewhere. */
  radar: { members: BossCard[]; impostors: BossCard[] };
  /** Radar members kept out of the fight (no drawn art for them), by label: they keep their cards. */
  radarSkip?: string[];
  /** Every Radar member, the skipped ones too: what the cards are made from (when some are skipped). */
  cardMembers?: BossCard[];
  /** Phase 3: rare items and secondary characters to name under pressure. */
  finale: BossCard[];
  /**
   * Medium's secret phase, the Name Chain: what the boss can name, by category (each entity belongs to
   * exactly one). Any of src/data/difficulties.json's `secret` settings can be overridden here.
   */
  /** The Name Chain for this boss: its categories, overrides of the difficulty's settings, and `turnScale` (its clock × this). */
  secret?: Partial<SecretSettings> & { categories: SecretCategory[]; turnScale?: number };
  /** Hard's secret phase, the Signature: clues on one very specific side of the franchise. */
  signature?: Signature;
  /** Faces kept out of the Final Blow (too obscure to name), though their cards stay. */
  finaleSkip?: string[];
  /** The Final Blow adds the franchise's cards from this rarity up only (its own lists stay whole): 'epic' leaves its rares out. */
  finaleCardsFrom?: 'epic';
  /** The Final Blow keeps to its own list, none of the set's other cards (the Spanish words: their cards show them written). */
  finaleOwnOnly?: boolean;
  /** Final Blow faces shown whole rather than cropped to the square (wide pictures: weapons), by name. */
  wholeFaces?: string[];
  /** Boss Battle shows drawn art only (no 3D models): Final Blow takes no card pictures (scripts/data/boss-2d-art.mjs). */
  drawnOnly?: boolean;
  /**
   * Drawn pictures of the faces whose cards show 3D models, by name: the games show these instead
   * (League of Legends: scripts/data/lol-2d-art.mjs). The cards keep their own.
   */
  faceArt?: Record<string, string>;
  /**
   * The pictures the fight itself shows (radar and Final Blow), by name, in place of the faces' own: Smash's
   * 3D models from Ultimate, as in the game (the owner's call). The cards keep their drawn pictures.
   */
  gameArt?: Record<string, string>;
  /** Its phase IV is a quiz instead of the Name Chain: who was snapped (Marvel: Thanos's snap, the owner's call). */
  snapQuiz?: { name: string; snapped: boolean }[];
  /** Its pictures are pixel art, drawn without smoothing. */
  pixelArt?: boolean;
  /** Its fight in French (src/data/bosses-fr.json): shown when the game is in French (`bossIn`). */
  fr?: BossFrench;
}

/** A boss's fight in French: the boss's title and lines, and every other text and name, English → French. */
export interface BossFrench {
  title?: string;
  lines?: Partial<Boss['lines']>;
  /** Blitz prompts, list titles, Name Chain categories, the Signature's label, question and clues, Connections words. */
  texts?: Record<string, string>;
  /** The names the fight shows (its answers), where the French one differs: also accepted as answers. */
  names?: Record<string, string>;
}

/**
 * A franchise's Signature challenge ("Whose laugh is this?", "Which item has these stats?"): a few
 * of the clues are drawn, and they must all be answered in a row.
 */
export interface Signature {
  /** What the clues are ("Laugh", "Item"). */
  label: string;
  /** The question asked for each clue. */
  prompt: string;
  clues: SignatureClue[];
  /** Seconds per clue for this boss, instead of the difficulty's. */
  seconds?: number;
  /** Hints that come one by one as the clock runs down (each clue's own `hints`). */
  hints?: boolean;
}

export interface SignatureClue {
  /** A written clue (stats, a technique's name...). */
  text?: string;
  /** A line under the text (an item's effect, words trimmed). */
  effect?: string;
  /** Hints shown one by one as the clock runs down (LoL: other stats, who buys it, its parts, its passive last). */
  hints?: string[];
  /** Or a picture (an item's icon) to name. */
  image?: string;
  /** Or a recipe: its ingredients, shown side by side (ARC Raiders: what does it make?). */
  ingredients?: string[];
  /** Or a sound: a clip played in full. */
  audio?: { youtubeId: string; start?: number };
  answer: { name: string; aliases: string[] };
  /** JLPT: the kanji's readings, shown once the clue is answered. */
  reading?: string;
}

/** Hard's Signature balancing (src/data/difficulties.json). */
export interface SignatureSettings {
  /** Right answers needed (Hard: one). */
  toWin: number;
  /** Tries in all: a wrong answer takes every heart, and the next clue is the last chance. */
  chances: number;
  /** Seconds per clue; running out loses. */
  seconds: number;
  /** Points added (before the multiplier) for winning it. */
  bonus: number;
}

/** How a phase ended, reported by the phase component to the battle. */
export interface PhaseResult {
  won: boolean;
  correct: number;
  wrong: number;
  /** Answers the player missed, shown on the phase transition. */
  missed?: string[];
  /** Why the round was lost, when there is no list of missed answers (Name Chain). */
  reason?: string;
  /** What the player got wrong: the names typed that didn't count, or the cards misjudged. */
  tries?: string[];
}

/** One kind of thing in the Name Chain ("Character", "Planet", "Spell"...). */
export interface SecretCategory {
  label: string;
  entities: { name: string; aliases: string[] }[];
}

/** Name Chain balancing: src/data/difficulties.json (Medium), overridable per boss. */
export interface SecretSettings {
  /** Good answers needed to win (lowered automatically when the categories can't allow that many). */
  picksToWin: number;
  /** Seconds per answer; running out loses. */
  turnSeconds: number;
  /** Points added (before the multiplier) for winning it. */
  bonus: number;
}

// What a cloud save holds, and how two saves (this device's and the account's) become one.
// Nothing played is ever lost: days and rounds, bosses and bests are combined, keeping the better of
// each. The balances and the cards add up what each side gained or spent since they last agreed (SyncBase);
// the rest that can go down as well as up — the Expedition run, what's equipped — follows the save changed last. The first time a device joins an account that already has a save, the account's
// coins, cards and everything bought or won with them stay as they are: the device's aren't added (they
// could have been farmed without an account, or copied in from another account). A brand-new account
// takes the device's save whole.
import { mergeRanks } from '../gacha/ranks';
import { clampGolden, clampPity } from '../gacha/economy';
import type { Economy, PeriodBook } from '../gacha/economy';
import type { useProgress } from '../store/progress';
import type { RoundRecord, RoundSpec } from '../types';

type Progress = ReturnType<typeof useProgress.getState>;

/** The synced part of the progress (sound, volumes, theme and recency lists stay per device). */
export const SYNCED = [
  'days',
  'specs',
  'special',
  'freePlay',
  'bosses',
  'bossDifficulty',
  'whosThat',
  'bests',
  'rogueRun',
  'coins',
  'coinPeak',
  'coinsSpent',
  'cards',
  'seeds',
  'seedsFound',
  'seedLog',
  'island',
  'islandItems',
  'dungeon',
  'crafted',
  'weaponWear',
  'swordStone',
  'econ',
  'bossWeek',
  'packsOpened',
  'hotGame',
  'quests',
  'pity',
  'golden',
  'nameLang',
  'avatar',
  'backdrop',
  'rotation',
  'cardReactions',
  'omniAura',
  'voiceLines',
  'cardMotion',
  'uiTheme',
  'companions',
  'grades',
  'gradesPaid',
  'engraved',
  'elements',
  'cardRanks',
  'starShards',
  'genesis',
  'bondCards',
  'bondClaimed',
  'missionBooks',
  'redeemed',
  'favorites',
  'pulledAt',
  'groups',
  'jlptReview',
  'jlptCustom',
  'jlptGrammarReview',
  'esReview',
  'esGrammarReview',
  'frames',
  'frame',
  'frameCopies',
  'cosmetics',
  'ascendFrom',
  'nameStyle',
  'wrapper',
  'title',
  'casinoMeter',
  'capsuleTokens',
  'freeBalls',
  'chips',
  'chipCoins',
  'cardShop',
  'scratch',
  'claw',
  'freePacks',
  'rouletteStreak',
  'omniPity',
  'shownPlush',
  'doodle',
  'tradeLock',
  'cardVolume',
  'commune',
  'kanjiRecall',
  'reviewPaid',
  'companionSets',
  'companionMode',
] as const;
export type SaveData = Pick<Progress, (typeof SYNCED)[number]>;

/** The keys kept month by month, in their own documents (they grow every day). */
export const BY_MONTH = ['days', 'special', 'specs'] as const;
/** "games:2026-10-18", "rank-lol:2026-10-18" → "2026-10". */
export const monthOf = (key: string) => key.slice(-10, -3);

type Recall = SaveData['kanjiRecall'];
/** "Do you remember?" from two saves: each kanji's answers found on either side, the more misses, revealed on either. */
function mergeRecall(a: Recall, b: Recall): Recall {
  const out: NonNullable<Recall> = { ...(a ?? {}) };
  for (const [k, r] of Object.entries(b ?? {})) {
    const o = out[k];
    out[k] = o ? { found: [...new Set([...o.found, ...r.found])], miss: Math.max(o.miss, r.miss), over: !!(o.over || r.over) } : r;
  }
  return out;
}

type ReviewPaid = SaveData['reviewPaid'];
/** The review rewards paid from two saves: the later day's; on the same day, what either side paid. */
function mergeReviewPaid(a: ReviewPaid, b: ReviewPaid): ReviewPaid {
  const ok = (p: ReviewPaid) => (p && typeof p.day === 'string' && Array.isArray(p.vocab) && Array.isArray(p.grammar) ? p : undefined);
  const [x, y] = [ok(a), ok(b)];
  if (!x || !y) return x ?? y;
  if (x.day !== y.day) return x.day > y.day ? x : y;
  return {
    day: x.day,
    vocab: [...new Set([...x.vocab, ...y.vocab])],
    grammar: [...new Set([...x.grammar, ...y.grammar])],
    es: [...new Set([...(x.es ?? []), ...(y.es ?? [])])],
    esGrammar: [...new Set([...(x.esGrammar ?? []), ...(y.esGrammar ?? [])])],
    whole: [...new Set([...(x.whole ?? []), ...(y.whole ?? [])])],
  };
}

/** Two counts by key: the larger of each. */
const mergeMax = (a: Record<string, number> | undefined, b: Record<string, number> | undefined) => {
  const out = { ...(a ?? {}) };
  for (const [k, v] of Object.entries(b ?? {})) out[k] = Math.max(out[k] ?? 0, v);
  return out;
};

export const pickSave = (s: Progress): SaveData => Object.fromEntries(SYNCED.map((k) => [k, s[k]])) as SaveData;

type DayRounds = Record<number, RoundRecord>;

/** A round finished beats one still being played; between two finished ones, the one played further. */
function betterRound(a: RoundRecord | undefined, b: RoundRecord | undefined): RoundRecord | undefined {
  if (!a) return b;
  if (!b) return a;
  const done = (r: RoundRecord) => r.status !== 'playing';
  if (done(a) !== done(b)) return done(a) ? a : b;
  return (b.guesses?.length ?? 0) > (a.guesses?.length ?? 0) ? b : a;
}

function mergeDays(a: Record<string, DayRounds> = {}, b: Record<string, DayRounds> = {}): Record<string, DayRounds> {
  const out: Record<string, DayRounds> = { ...a };
  for (const [key, rounds] of Object.entries(b)) {
    const mine = out[key] ?? {};
    const merged: DayRounds = { ...mine };
    for (const [i, r] of Object.entries(rounds)) merged[Number(i)] = betterRound(mine[Number(i)], r)!;
    out[key] = merged;
  }
  return out;
}

const finishedIn = (rounds: DayRounds | undefined) => Object.values(rounds ?? {}).filter((r) => r.status !== 'playing').length;

/** A day's rounds as first drawn: the side that played that day further keeps its draw (the guesses refer to it). */
function mergeSpecs(local: SaveData, cloud: SaveData): Record<string, RoundSpec[]> {
  const out: Record<string, RoundSpec[]> = { ...(cloud.specs ?? {}) };
  for (const [key, spec] of Object.entries(local.specs ?? {})) {
    if (!out[key] || finishedIn(local.days?.[key]) >= finishedIn(cloud.days?.[key])) out[key] = spec;
  }
  return out;
}

const maxBy = (a: Record<string, number> = {}, b: Record<string, number> = {}) => {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = Math.max(out[k] ?? 0, v);
  return out;
};
/** Found on either side: the earlier day. */
const mergeFound = (a: Record<string, string> = {}, b: Record<string, string> = {}) => {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) if (!out[k] || v < out[k]) out[k] = v;
  return out;
};
/** Each key at its lowest (a start: the earliest wins). */
const minBy = (a: Record<string, number> = {}, b: Record<string, number> = {}) => {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = Math.min(out[k] ?? v, v);
  return out;
};

function mergeGenesis(a: SaveData['genesis'] = {}, b: SaveData['genesis'] = {}): SaveData['genesis'] {
  const out = { ...a };
  for (const [k, r] of Object.entries(b)) {
    const m = out[k];
    out[k] = !m ? r : { ...m, ...r, begun: m.begun < r.begun ? m.begun : r.begun, ...(m.forged || r.forged ? { forged: [m.forged, r.forged].filter(Boolean).sort()[0] } : {}) };
  }
  return out;
}

function mergeBosses(a: SaveData['bosses'] = {}, b: SaveData['bosses'] = {}): SaveData['bosses'] {
  const out = { ...a };
  for (const [k, r] of Object.entries(b)) {
    const m = out[k];
    if (!m) {
      out[k] = r;
      continue;
    }
    const times = [m.bestTime, r.bestTime].filter((t): t is number => typeof t === 'number');
    const flawlessAt = [m.flawlessAt, r.flawlessAt].filter(Boolean).sort().at(-1);
    out[k] = { plays: Math.max(m.plays, r.plays), wins: Math.max(m.wins, r.wins), bestScore: Math.max(m.bestScore, r.bestScore), bestTime: times.length ? Math.min(...times) : null, ...(flawlessAt ? { flawlessAt } : {}) };
  }
  return out;
}

/** The same day's books: the most of each, both lists combined. Different days: the later one. */
function mergeEcon(a: Economy | undefined, b: Economy | undefined): Economy | undefined {
  if (!a) return b;
  if (!b) return a;
  if (a.date !== b.date) return a.date > b.date ? a : b;
  const counters = { ...a.counters };
  for (const [k, v] of Object.entries(b.counters)) counters[k as keyof typeof counters] = Math.max(counters[k as keyof typeof counters] ?? 0, v ?? 0);
  return {
    date: a.date,
    arcade: Math.max(a.arcade, b.arcade),
    expedition: Math.max(a.expedition ?? 0, b.expedition ?? 0),
    streak: Math.max(a.streak ?? 0, b.streak ?? 0),
    spins: Math.max(a.spins ?? 0, b.spins ?? 0),
    slots: Math.max(a.slots ?? 0, b.slots ?? 0),
    balls: Math.max(a.balls ?? 0, b.balls ?? 0),
    bosses: [...new Set([...a.bosses, ...b.bosses])],
    counters,
    claimed: [...new Set([...a.claimed, ...b.claimed])],
    earned: Math.max(a.earned, b.earned),
  };
}

/** A week's or month's missions: the same period, the most of each and both claims; else the later one. */
function mergeBook(a: PeriodBook | undefined, b: PeriodBook | undefined): PeriodBook | undefined {
  if (!a) return b;
  if (!b) return a;
  if (a.period !== b.period) return a.period > b.period ? a : b;
  const counters = { ...a.counters };
  for (const [k, v] of Object.entries(b.counters)) counters[k as keyof typeof counters] = Math.max(counters[k as keyof typeof counters] ?? 0, v ?? 0);
  return { period: a.period, counters, claimed: [...new Set([...a.claimed, ...b.claimed])] };
}

/**
 * One save from two. `firstLink`: this device has never synced with this account (its coins were
 * earned apart, so they add up). `cloudNewer`: the account's save changed after this device's.
 */
function laterHot(a: SaveData['hotGame'], b: SaveData['hotGame']): SaveData['hotGame'] {
  if (!a || !b) return a ?? b;
  if (a.date !== b.date) return a.date > b.date ? a : b;
  return a.moves * 100 + a.played >= b.moves * 100 + b.played ? a : b;
}

function laterQuests(a: SaveData['quests'], b: SaveData['quests']): SaveData['quests'] {
  if (!a || !b) return a ?? b;
  if (a.date !== b.date) return a.date > b.date ? a : b;
  const sum = (q: NonNullable<SaveData['quests']>) => q.done.easy + q.done.medium + q.done.hard;
  return sum(a) >= sum(b) ? a : b;
}

/** The balances that go up and down: merged by what each side gained or spent since they last agreed. */
export const COUNTED = ['coins', 'chips', 'freePacks', 'capsuleTokens', 'freeBalls', 'starShards'] as const;
type Counted = (typeof COUNTED)[number];

/**
 * What this save and the account's last agreed on (written with the save, after every pull and push): the
 * balances and the cards. Two sessions open at once (two tabs, a phone and a computer) each earn and spend
 * from it; on the next merge, the account's balance gets this side's gains and spendings on top, instead of
 * the save changed last replacing the other's (which lost a session's coins while its paid rewards stayed paid).
 */
export interface SyncBase {
  uid: string;
  n: Partial<Record<Counted, number>>;
  cards: Record<string, number>;
  /** The Island's seeds, counted like the cards (older bases have none). */
  seeds?: Record<string, number>;
}

export const baseOf = (uid: string, d: SaveData): SyncBase => ({
  uid,
  n: Object.fromEntries(COUNTED.map((k) => [k, Number(d[k] ?? 0)])),
  cards: { ...(d.cards ?? {}) },
  seeds: { ...(d.seeds ?? {}) },
});

/** The account's counts, with what this side gained or spent since `base`. */
function withGains(local: SaveData, cloud: SaveData, base: SyncBase) {
  const n = Object.fromEntries(COUNTED.map((k) => [k, Math.max(0, Number(cloud[k] ?? 0) + Number(local[k] ?? 0) - (base.n[k] ?? 0))])) as Record<Counted, number>;
  const cards: Record<string, number> = {};
  for (const id of new Set([...Object.keys(cloud.cards ?? {}), ...Object.keys(local.cards ?? {}), ...Object.keys(base.cards)])) {
    const c = (cloud.cards?.[id] ?? 0) + (local.cards?.[id] ?? 0) - (base.cards[id] ?? 0);
    if (c > 0) cards[id] = c;
  }
  const seeds: Record<string, number> = {};
  const was = base.seeds ?? {};
  for (const id of new Set([...Object.keys(cloud.seeds ?? {}), ...Object.keys(local.seeds ?? {}), ...Object.keys(was)])) {
    const c = (cloud.seeds?.[id] ?? 0) + (local.seeds?.[id] ?? 0) - (was[id] ?? 0);
    if (c > 0) seeds[id] = c;
  }
  return { ...n, cards, ...(base.seeds ? { seeds } : {}) };
}

export function mergeSaves(local: SaveData, cloud: SaveData | null, { firstLink, cloudNewer, base }: { firstLink: boolean; cloudNewer: boolean; base?: SyncBase | null }): SaveData {
  if (!cloud) return local;
  // Joining an account (firstLink): the account's save is the one that counts for all that can be spent.
  const latest = firstLink || cloudNewer ? cloud : local;
  const merged = mergeLatest(local, cloud, firstLink, latest);
  return !firstLink && base ? { ...merged, ...withGains(local, cloud, base) } : merged;
}

function mergeLatest(local: SaveData, cloud: SaveData, firstLink: boolean, latest: SaveData): SaveData {
  return {
    days: mergeDays(local.days, cloud.days),
    special: mergeDays(local.special, cloud.special),
    specs: mergeSpecs(local, cloud),
    freePlay: {
      played: Math.max(local.freePlay?.played ?? 0, cloud.freePlay?.played ?? 0),
      won: Math.max(local.freePlay?.won ?? 0, cloud.freePlay?.won ?? 0),
      points: Math.max(local.freePlay?.points ?? 0, cloud.freePlay?.points ?? 0),
    },
    bosses: mergeBosses(local.bosses, cloud.bosses),
    whosThat: maxBy(local.whosThat, cloud.whosThat),
    bests: maxBy(local.bests, cloud.bests),
    // The latest save's cards (the account's on a first link: cards also go — traded, exchanged for coins —
    // so the higher count isn't the true one), and their grades with them.
    cards: latest.cards ?? {},
    // The Island's seeds: the latest save's (like the cards); a seed found on either side stays found (the
    // earlier day); today's seed book, the latest's.
    seeds: latest.seeds ?? {},
    seedsFound: mergeFound(local.seedsFound, cloud.seedsFound),
    seedLog: latest.seedLog ?? local.seedLog,
    // The Island and what's grown for it: the save changed last (it's built, moved, taken apart).
    island: latest.island ?? local.island,
    islandItems: latest.islandItems ?? local.islandItems ?? {},
    // The week's dungeon (chests opened, ore mined): the latest save's; a recipe made on either side stays known.
    dungeon: latest.dungeon ?? local.dungeon,
    crafted: [...new Set([...(local.crafted ?? []), ...(cloud.crafted ?? [])])],
    // A weapon's wear goes with the bag (the latest save's); the sword in the stone drawn on either side stays drawn (the later day).
    weaponWear: latest.weaponWear ?? local.weaponWear,
    swordStone: [local.swordStone, cloud.swordStone].filter(Boolean).sort().at(-1),
    grades: latest.grades ?? {},
    // A grade paid on either side stays paid (never twice).
    gradesPaid: maxBy(local.gradesPaid, cloud.gradesPaid),
    engraved: { ...cloud.engraved, ...local.engraved },
    // Elements go with the grades (and can be changed): the latest save's.
    elements: latest.elements ?? {},
    // Special rarities (src/gacha/ranks.ts): earned on either side stays earned, the higher one per card.
    cardRanks: firstLink ? (cloud.cardRanks ?? {}) : mergeRanks(local.cardRanks, cloud.cardRanks),
    starShards: latest.starShards ?? 0,
    // Genesis rituals: begun on either side stays begun (the earlier day), forged on either side stays forged.
    genesis: mergeGenesis(local.genesis, cloud.genesis),
    // Bond packs taken on either side stay taken; a card linked on either side stays linked (the first link).
    bondCards: { ...(local.bondCards ?? {}), ...(cloud.bondCards ?? {}) },
    bondClaimed: [...new Set([...(cloud.bondClaimed ?? []), ...(local.bondClaimed ?? [])])].slice(-200),
    econ: mergeEcon(local.econ, cloud.econ)!,
    missionBooks: {
      week: mergeBook(local.missionBooks?.week, cloud.missionBooks?.week)!,
      month: mergeBook(local.missionBooks?.month, cloud.missionBooks?.month)!,
    },
    // A code redeemed on either side stays redeemed.
    redeemed: [...new Set([...(local.redeemed ?? []), ...(cloud.redeemed ?? [])])],
    // Starred cards: both sides' on a first link; then the latest (a star taken off stays off).
    favorites: firstLink ? { ...(cloud.favorites ?? {}), ...(local.favorites ?? {}) } : (latest.favorites ?? local.favorites ?? {}),
    // When each card was last pulled: the later of the two.
    pulledAt: maxBy(local.pulledAt, cloud.pulledAt),
    // Group codes made or joined on either side.
    groups: { ...(cloud.groups ?? {}), ...(local.groups ?? {}) },
    // The same week: every boss paid on either side stays paid. Different weeks: the later one.
    bossWeek:
      !local.bossWeek || !cloud.bossWeek
        ? (local.bossWeek ?? cloud.bossWeek)
        : local.bossWeek.week === cloud.bossWeek.week
          ? { week: local.bossWeek.week, keys: [...new Set([...local.bossWeek.keys, ...cloud.bossWeek.keys])] }
          : local.bossWeek.week > cloud.bossWeek.week
            ? local.bossWeek
            : cloud.bossWeek,
    coins: latest.coins ?? 0,
    // The most ever held and all ever spent: the higher of the two (each only grows).
    coinPeak: Math.max(local.coinPeak ?? 0, cloud.coinPeak ?? 0),
    coinsSpent: Math.max(local.coinsSpent ?? 0, cloud.coinsSpent ?? 0),
    // The luck and the golden pack's counter of the latest save.
    pity: clampPity(latest.pity),
    golden: clampGolden(latest.golden),
    // The same day: the further along of the two. Otherwise the later day's.
    hotGame: laterHot(local.hotGame, cloud.hotGame),
    // Today's quests: the book further on (more claimed), else the latest save's.
    quests: laterQuests(local.quests, cloud.quests),
    packsOpened: firstLink ? (cloud.packsOpened ?? 0) : Math.max(local.packsOpened ?? 0, cloud.packsOpened ?? 0),
    // A run in progress: the latest one (on a first link, the account's if it has one).
    rogueRun: firstLink ? (cloud.rogueRun ?? local.rogueRun) : latest.rogueRun,
    bossDifficulty: (firstLink ? cloud : latest).bossDifficulty ?? local.bossDifficulty,
    nameLang: (firstLink ? cloud : latest).nameLang ?? local.nameLang,
    // The icon and background: the account's on a first link (when it has them), else the latest.
    avatar: (firstLink ? cloud.avatar ?? local.avatar : latest.avatar) ?? null,
    backdrop: (firstLink ? cloud.backdrop ?? local.backdrop : latest.backdrop) ?? null,
    rotation: (firstLink ? cloud.rotation ?? local.rotation : latest.rotation) ?? undefined,
    cardReactions: (firstLink ? cloud : latest).cardReactions ?? local.cardReactions ?? true,
    omniAura: (firstLink ? cloud : latest).omniAura ?? local.omniAura ?? true,
    voiceLines: (firstLink ? cloud : latest).voiceLines ?? local.voiceLines ?? true,
    cardMotion: (firstLink ? cloud : latest).cardMotion ?? local.cardMotion ?? true,
    uiTheme: (firstLink ? cloud : latest).uiTheme ?? local.uiTheme ?? 'icon',
    companions: (firstLink ? cloud : latest).companions ?? local.companions ?? true,
    // The JLPT review list: both lists on a first link; then the latest (words learned leave it).
    jlptReview: firstLink ? { ...(cloud.jlptReview ?? {}), ...(local.jlptReview ?? {}) } : (latest.jlptReview ?? local.jlptReview ?? {}),
    // The player's own words: every one either side has (a word is never changed, only added or taken off).
    jlptGrammarReview: firstLink ? { ...(cloud.jlptGrammarReview ?? {}), ...(local.jlptGrammarReview ?? {}) } : (latest.jlptGrammarReview ?? local.jlptGrammarReview ?? {}),
    // The Spanish review lists: as the Japanese ones.
    esReview: firstLink ? { ...(cloud.esReview ?? {}), ...(local.esReview ?? {}) } : (latest.esReview ?? local.esReview ?? {}),
    esGrammarReview: firstLink ? { ...(cloud.esGrammarReview ?? {}), ...(local.esGrammarReview ?? {}) } : (latest.esGrammarReview ?? local.esGrammarReview ?? {}),
    jlptCustom: firstLink ? { ...(cloud.jlptCustom ?? {}), ...(local.jlptCustom ?? {}) } : (latest.jlptCustom ?? local.jlptCustom ?? {}),
    // Icon frames won on either side stay won; the one worn, the meter and free capsules: the latest save's.
    // (On a first link, the account's: they're bought or won with coins.)
    frames: firstLink ? (cloud.frames ?? []) : [...new Set([...(local.frames ?? []), ...(cloud.frames ?? [])])],
    frame: latest.frame ?? null,
    // A frame's copies won again (its Ascendant evolution): the most either side has.
    frameCopies: firstLink ? (cloud.frameCopies ?? {}) : maxBy(local.frameCopies, cloud.frameCopies),
    // Cosmetics bought on either side stay bought; the ones in use, and the title: the latest save's.
    cosmetics: firstLink ? (cloud.cosmetics ?? []) : [...new Set([...(local.cosmetics ?? []), ...(cloud.cosmetics ?? [])])],
    // An evolving cosmetic counts from the first time it was bought, on either side.
    ascendFrom: firstLink ? (cloud.ascendFrom ?? {}) : minBy(local.ascendFrom, cloud.ascendFrom),
    nameStyle: latest.nameStyle ?? null,
    wrapper: latest.wrapper ?? null,
    title: latest.title ?? null,
    casinoMeter: latest.casinoMeter ?? 0,
    capsuleTokens: latest.capsuleTokens ?? 0,
    freeBalls: latest.freeBalls ?? 0,
    // Casino tokens and the day's shop purchases: the latest save's.
    chips: latest.chips ?? 0,
    chipCoins: latest.chipCoins ?? 0,
    cardShop: latest.cardShop ?? { day: '', bought: [] },
    // Scratch cards: the latest save's day and card being scratched; the best win either side has.
    scratch: { ...(latest.scratch ?? { day: '', bought: {}, pending: null }), best: Math.max(local.scratch?.best ?? 0, cloud.scratch?.best ?? 0) },
    // The claw: the latest save's day, tries and box; the plushies won either side, each at the most won.
    claw: firstLink ? cloud.claw : latest.claw ? { ...latest.claw, plush: mergeMax(local.claw?.plush, cloud.claw?.plush), wins: Math.max(local.claw?.wins ?? 0, cloud.claw?.wins ?? 0) } : (local.claw ?? cloud.claw),
    freePacks: latest.freePacks ?? 0,
    rouletteStreak: latest.rouletteStreak ?? 0,
    omniPity: latest.omniPity ?? 0,
    shownPlush: latest.shownPlush ?? null,
    // The Daily Doodle's rewards paid on either side stay paid.
    doodle: mergeMax(local.doodle, cloud.doodle),
    // What was earned without an account stays locked: the latest save's, with its cards.
    tradeLock: latest.tradeLock ?? { cards: {}, coins: 0 },
    // Each card's own volumes: as last set (with the save changed last).
    cardVolume: latest.cardVolume ?? local.cardVolume ?? {},
    // The commune: with the coins it moved (the latest save's), so its share isn't paid twice.
    commune: latest.commune,
    // "Do you remember?": an answer paid on either side stays paid, the misses and the reveal too.
    kanjiRecall: mergeRecall(local.kanjiRecall, cloud.kanjiRecall),
    // The review lists' daily rewards: the later day's, what was paid that day on either side (so nothing is paid twice).
    reviewPaid: mergeReviewPaid(local.reviewPaid, cloud.reviewPaid),
    // The companions' franchises: as last set.
    companionSets: latest.companionSets ?? local.companionSets,
    companionMode: latest.companionMode ?? local.companionMode,
  };
}

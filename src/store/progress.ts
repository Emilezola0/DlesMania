import { isBossRound } from '../lib/difficulty';
import type { AnomalyId } from '../gacha/anomalies';
import { create } from 'zustand';
import { canGradeUp, ELEMENT_GRADE, ELEMENT_SWITCH_COST, gradeOf, gradeReward, gradeRewards, GRADE_COST, HELL_GRADE, isElement, type ElementId, type Engraving } from '../gacha/grades';
import type { Rarity } from '../gacha/cards';
import { RETIRED } from '../gacha/retired';
import { UPGRADES } from '../gacha/upgrades';
// Genesis's numbers only: the ritual itself (src/gacha/genesis.ts) reads the card catalogue, which the store doesn't.
import GENESIS_T from '../data/tuning/genesis.json';
import { APEX_COPIES, APEX_REWARD, ECLIPSE_RARITIES, ECLIPSE_SHARDS, RELIC_REWARD, relicOfSet, type BondLink, type CardRank } from '../gacha/ranks';
import { persist } from 'zustand/middleware';
import { fgAt, newIsland, upgradeIsland, type Bag, type Change, type Island } from '../island/island';
import type { Catch } from '../island/fishing';
import { canCraft, RECIPE_BY_OUT } from '../island/crafting';
import { dungeonFgOf, dungeonIsland, rollLoot, type Loot } from '../island/dungeon';
import { BOSS, drawStoneSword, WEAPONS } from '../island/combat';
import { arcadeSeeds, bossSeeds, roundSeeds, SEED, seedLogNow, seedOfTheDay, withSeeds, type SeedLog } from '../island/seeds';
import { isCustomId, newCustomId, setCustomWords, type CustomWord } from '../arcade/jlptCustom';
import type { RunState } from '../rogue/run';
import { addDays, now as realNow, ROUNDS_PER_DAY, todayKey } from '../lib/date';
import type { Domain, RoundRecord, RoundSpec } from '../types';
import {
  clampGolden,
  clampOmniPity,
  clampPity,
  ARCADE_AFTER_CAP,
  ARCADE_BEST_BONUS,
  arcadeCoins,
  payHot,
  type HotBook,
  bestCounts,
  countsAsPlayed,
  type ArcadeResult,
  ARCADE_CAP,
  clearReward,
  clearRepeatReward,
  EXPEDITION_AFTER_CAP,
  EXPEDITION_CAP,
  ARCADE_SPACING_MS,
  BOSS_LOSS,
  BOSS_WEEKLY,
  BOSS_WIN,
  CATEGORY_BONUS,
  DAILY_COMPLETE,
  dailyCompleteCoins,
  MISSIONS,
  freshEconomy,
  missionsFor,
  roundCoins,
  weekOf,
  type BossWeek,
  type Economy,
  type MissionKind,
  isLearnKey,
  isStreakKey,
  streakCoins,
  STREAK_DAILY_CAP,
  questAt,
  questReward,
  questsNow,
  type QuestBook,
  type QuestCounter,
  type QuestTier,
  freshBook,
  LONG_MISSIONS,
  longMissionsFor,
  periodOf,
  type LongKind,
  type Period,
  type PeriodBooks,
  ROULETTE,
  rouletteChain,
  rouletteLuck,
  roulettePay,
  rouletteWins,
  type RoulettePrize,
} from '../gacha/economy';
import { codeExpired, giftFor, normalizeCode } from '../gacha/codes';
import { rollScratch, SCRATCH_BY_ID, type ScratchTicket } from '../casino/scratchCards';
import type { ClawItem } from '../casino/clawMachine';
import { PLUSH_BY_ID, PLUSH_RARITY } from '../casino/plushies';
import CASINO_T from '../data/tuning/casino.json';
import { CAPSULES, PACHINKO, SLOTS, dropBall, rollCapsule, rollSlots, slotCost, tokensFor, type Ball, type SlotResult } from '../casino/casino';
import { ascendLevel, type Frame } from '../casino/frames';
import type { SyncBase } from '../cloud/merge';
import { setFrNow } from '../lib/langNow';

type DayRounds = Record<number, RoundRecord>;

/** Lifetime results against one boss. Times are in milliseconds, for victories only. */
export interface BossRecord {
  plays: number;
  wins: number;
  bestScore: number;
  bestTime: number | null;
  /** The last day it was beaten without losing a heart (Genesis's trial, on Hell: src/gacha/genesis.ts). */
  flawlessAt?: string;
}

export const EMPTY_BOSS_RECORD: BossRecord = { plays: 0, wins: 0, bestScore: 0, bestTime: null };

export type BossDifficulty = 'easy' | 'medium' | 'hard' | 'hell';
/** The difficulties, easiest first: a win at one validates every one before it. */
export const DIFFICULTY_ORDER: BossDifficulty[] = ['easy', 'medium', 'hard', 'hell'];

/** What a boss fight paid: one line per difficulty it validated (the one fought last), and the total. */
export interface BossPay {
  total: number;
  lines: { difficulty: BossDifficulty; win: number; weekly: number; loss?: boolean }[];
}

/** Records are kept per boss and difficulty; Easy keeps the plain id that records had before difficulties. */
export const bossKey = (id: string, difficulty: BossDifficulty) => (difficulty === 'easy' ? id : `${id}:${difficulty}`);

/** 'system' follows the OS; the others force a theme. */
export type ThemeChoice = 'system' | 'light' | 'dark';
/** Naming language for games that need one spelling. */
export type NameLang = 'en' | 'fr';
/** Where the companions come from: the theme's franchise, the franchises picked, or every franchise owned. */
export type CompanionMode = 'theme' | 'picked' | 'owned';

/** Storage key for one category's daily on one date, e.g. "anime:2026-10-18". */
export const dayKey = (domain: Domain, date: string) => `${domain}:${date}`;

interface ProgressState {
  /** dayKey(domain, date) -> round index -> record */
  days: Record<string, DayRounds>;
  /**
   * Rounds of each daily as first generated. Adding works to the dataset changes what
   * buildDaily() draws, so a day that was already opened keeps its original rounds.
   */
  specs: Record<string, RoundSpec[]>;
  freePlay: { played: number; won: number; points: number };
  /** bossKey(id, difficulty) -> record. */
  bosses: Record<string, BossRecord>;
  /** Difficulty picked last on a boss intro. */
  bossDifficulty: BossDifficulty;
  /** "Who's That?": best score per series id or "all-<domain>". */
  whosThat: Record<string, number>;
  /** Best scores in the arcade games (Higher or Lower, Name Them All, Guess the Year), by "<game>:<mode>". */
  bests: Record<string, number>;
  /** DleCoins, to spend on card packs (src/gacha). */
  coins: number;
  /** The most DleCoins ever held at once (titles: src/casino/unlocks.ts). */
  coinPeak?: number;
  /** Every DleCoin ever spent (or traded away), all told (titles). */
  coinsSpent?: number;
  /** Cards collected: card id -> how many times it was pulled. */
  cards: Record<string, number>;
  /** The Island's seeds (src/island/seeds.ts): seed id -> how many in the bag. */
  seeds?: Record<string, number>;
  /** Each seed ever found, and the day it first was (the Seed Book). */
  seedsFound?: Record<string, string>;
  /** Today's capped seeds (boss, arcade, JLPT) and the Seed of the Day. */
  seedLog?: SeedLog;
  /** The player's Island (src/island/island.ts), and the things grown for it, not placed yet. */
  island?: Island;
  islandItems?: Bag;
  /** Applies an Island move (place, pick up, dig, plant, harvest, show a card): null, or why it can't be done. */
  islandAct: (move: (island: Island, items: Bag, seeds: Bag) => Change) => string | null;
  /** A move made on an island online (src/cloud/islands.ts): what it took from or added to your bags. */
  islandBags: (c: Change) => void;
  /** A seed for watering a friend's plot (SEED.perDay a day): whether it came. */
  helpReward: (seed: string) => boolean;
  /** A catch from fishing on the Island (src/island/fishing.ts): what you actually got (a sardine when the seed or coins are capped today). */
  fishReward: (c: Catch) => Catch;
  /** This week's dungeon (src/island/dungeon.ts): what this player changed in it (mined, chests opened). A new week, a new dungeon. */
  dungeon?: { week: string; fg: Record<string, string>; boss?: boolean; v?: number };
  /** A move in the dungeon (mining): like islandAct. */
  dungeonAct: (move: (island: Island, items: Bag, seeds: Bag) => Change) => string | null;
  /** Opens a dungeon chest: what was in it, or null (already open, not a chest). */
  openChest: (cell: number) => Loot | null;
  /** Makes a recipe (src/island/crafting.ts) from the bag: false if something's missing. */
  craft: (out: string) => boolean;
  /** The weapons' wear (src/island/combat.ts): hits left in the one of each kind being used (none: a fresh one). */
  weaponWear?: Record<string, number>;
  /** A hit landed with a weapon: one less use; at none, it breaks (one fewer in the bag). Whether it broke, and the uses left. */
  wearWeapon: (id: string) => { broke: boolean; left: number };
  /** The day the sword in the stone was last drawn (once a day). */
  swordStone?: string;
  /** Draws the sword in the stone: the sword it gives (its rarity at random), or null if drawn today already. */
  drawSword: () => string | null;
  /** What a mob dropped, into the bag. */
  mobLoot: (items: string[]) => void;
  /** The week's boss beaten: what it paid (Dle Coins, ore), or null if it was already beaten this week. */
  beatBoss: () => { coins: number; items: string[] } | null;
  /** Recipes made at least once (the Seed Book shows the others hidden). */
  crafted?: string[];
  /** Today's earnings book: capped coins, missions (see src/gacha/economy.ts). */
  econ: Economy;
  /** This week's boss bonuses already paid. */
  bossWeek: BossWeek;
  packsOpened: number;
  /** Where the player is in the day's Hot Games (src/gacha/economy.ts). */
  hotGame?: HotBook;
  /** Today's quests (an Easy, a Medium, a Hard; see src/gacha/economy.ts). */
  quests?: QuestBook;
  /** The quest of a tier claimed, if done: its coins, and the next one comes up. False if it isn't done. */
  claimQuest: (tier: QuestTier) => number | false;
  /** Packs opened since the last Legendary or better: the luck that raises their odds (see pityLuck). */
  pity: number;
  /** Packs opened since the last golden one: at GOLDEN.packs - 1, the next pack is golden (see GOLDEN). */
  golden?: number;
  /** A card shown as the player's icon (any card they own). */
  avatar: string | null;
  /** A card shown behind the pages (Rare or better). */
  backdrop: string | null;
  /** Icons and backgrounds taking turns (src/gacha/Rotation.tsx): the cards, when and in what order. */
  rotation?: Rotation;
  /** Legendary and Mythic icons and backgrounds react to the play (on unless turned off). */
  cardReactions: boolean;
  setCardReactions: (on: boolean) => void;
  /** An equipped Omni card restyles the whole site (on unless turned off). */
  omniAura: boolean;
  setOmniAura: (on: boolean) => void;
  /** Mythics' voice lines, heard (on unless turned off; the card still shows them). */
  voiceLines: boolean;
  /** Light animations (GIF art, small clips) run all the time on cards; off: still pictures, except up close. */
  cardMotion: boolean;
  /** The site's look: 'icon' follows the icon's franchise, a set id that franchise's theme, 'off' none. */
  uiTheme: string;
  setUiTheme: (theme: string) => void;
  /** The franchise's other owned characters pop up to talk. */
  companions: boolean;
  /**
   * The franchises the companions come from, together (a player's ask, Discord ticket "Personnalisation"). Empty or
   * missing: the theme's franchise, as before.
   */
  companionSets?: string[];
  /**
   * Where the companions come from (the owner's call): the theme's franchise (default), the franchises picked
   * (`companionSets`), or every franchise the player owns cards from. Missing: picked if some are, else the theme's.
   */
  companionMode?: CompanionMode;
  setCompanions: (on: boolean) => void;
  setCardMotion: (on: boolean) => void;
  /** A Mythic's or Omni's own volumes, by card id, in percent (100: as it comes; up to 200): its voice line, and its video's sound behind a win. */
  cardVolume?: Record<string, { voice?: number; clip?: number }>;
  setCardVolume: (id: string, kind: 'voice' | 'clip', percent: number) => void;
  setVoiceLines: (on: boolean) => void;
  /** Five spare copies of one rarity traded for one new card of it (card id -> copies given). */
  renewCards: (spent: Record<string, number>, gained: string) => void;
  /** Each card's grade, I to VII (1 when missing). */
  grades: Record<string, number>;
  /** The highest grade already paid for, per card (grades reached before the rewards existed are paid once, later). */
  gradesPaid: Record<string, number>;
  /** The cards taken to the last grade: who by (`by`, when signed in) and when. */
  engraved: Record<string, Engraving>;
  /** The element picked for each card at the element grade (src/gacha/grades.ts), by card id. */
  elements: Record<string, ElementId>;
  /** A card's element changed, for ELEMENT_SWITCH_COST coins: false if it can't (not at the element grade, too few coins). */
  switchElement: (id: string, element: ElementId) => boolean;
  /** Special rarities (src/gacha/ranks.ts: Apex, Relic, Eclipse), by card id: which, when, who by. */
  cardRanks?: Record<string, CardRank>;
  /** Star shards: one for each star a black hole swallowed that didn't come back eclipsed. */
  starShards?: number;
  /** An Omni to Apex: APEX_COPIES copies (the card and the rest as spares); pays APEX_REWARD once. False if it can't. */
  riseApex: (id: string, rarity: Rarity, by?: string) => boolean;
  /** A card of a complete set, its boss beaten on Hell, made the set's Relic (one per set). False if it can't. */
  makeRelic: (id: string, setComplete: boolean, by?: string) => boolean;
  /** A Mythic or Omni eclipsed (never a lower rarity): `shards` true pays ECLIPSE_SHARDS star shards (else the black hole's gift). */
  eclipseCard: (id: string, rarity: string, shards: boolean) => boolean;
  addStarShards: (n: number) => void;
  /** Genesis rituals (src/gacha/genesis.ts), by set id: the day of the offering, the day the card was forged. */
  genesis?: Record<string, { begun: string; forged?: string; by?: string }>;
  /**
   * A set's Genesis offering (`ready`: the ritual says it can be made, canOffer): a spare of the Omni `omniId` and the
   * star shards. False if it can't.
   */
  beginGenesis: (set: string, omniId: string, ready: boolean) => boolean;
  /** A set's Genesis card `cardId` forged (`ready`: the trial passed, canForge): the card and its DleCoins. False if it can't. */
  forgeGenesis: (set: string, cardId: string, ready: boolean, by?: string) => boolean;
  /** Cards from a Bond pack, linked to the friend it was opened with (src/cloud/bonds.ts), by card id. */
  bondCards?: Record<string, BondLink>;
  /** The Bond packs already taken into this save (their seeds), so a pack is never added twice. */
  bondClaimed?: string[];
  /** A Bond pack's cards added (once per seed), its Bond card linked to the friend: false if it was taken already. */
  claimBondPack: (seed: string, cardIds: string[], bond: { id: string; with: string; uid: string } | null) => boolean;
  /** Cards that came back from a black hole with an anomaly (src/gacha/anomalies.ts), by card id. */
  anomalies: Record<string, AnomalyId>;
  /** Set (null: removed for good). One it replaces is kept among the card's other anomalies, to switch back to in the Album. */
  setAnomaly: (cardId: string, anomaly: AnomalyId | null) => void;
  /** Anomalies a card got from a black hole but doesn't wear (skipped past, or replaced): the Album can switch to one. */
  anomalyOptions?: Record<string, AnomalyId[]>;
  addAnomalyOption: (cardId: string, anomaly: AnomalyId) => void;
  /** Cards starred in the Album. */
  favorites: Record<string, true>;
  toggleFavorite: (cardId: string) => void;
  /** When each card was last pulled (a pack, Renew, a trade), by card id: the Album's "Newest" sort. */
  pulledAt: Record<string, number>;
  /** `times` roulette spins at once (×1, ×5, ×25): each one's prize, or null if it can't (too few coins or spins left today). */
  /** Each paid spin lands on `chain` in turn (free spins set it off again by themselves); the last landing pays. */
  spinRoulette: (times?: number) => { prize: RoulettePrize; chain: RoulettePrize[]; coins: number }[] | null;
  /** A slot spin at a bet (×1, ×5…): what came up and what it paid, or null if it can't (coins, spins left today). */
  /** A spin of 1, 5 or 10 machines at once, at a bet and a luck level (an index into SLOT_LUCK): each machine's result, or null if it can't. */
  playSlots: (bet: number, luck?: number, machines?: number) => SlotResult[] | null;
  /** `n` pachinko balls: each one's way down and pay, or null if it can't. Fills the meter (a free capsule when full). */
  dropBalls: (n: number) => Ball[] | null;
  /** DleCoins played at the pachinko towards its meter's next free capsule. */
  casinoMeter: number;
  /** Free capsules waiting (from the pachinko meter). */
  capsuleTokens: number;
  /** Free pachinko balls waiting (PACHINKO.freeBalls each time the meter fills), dropped before paid ones. */
  freeBalls?: number;
  /** Casino tokens, one per CARD_SHOP.coinsPerToken DleCoins paid into the casino: spent in the Daily Card Shop and the Boutique. */
  chips: number;
  /** DleCoins paid into the casino towards the next token. */
  chipCoins: number;
  /** The Daily Card Shop: the day, and the cards bought from it that day. */
  cardShop: { day: string; bought: string[] };
  /** Scratch cards (src/casino/scratchCards.ts): the day and how many of each were bought that day, the one being scratched, the best win. */
  scratch?: { day: string; bought: Record<string, number>; pending: ScratchTicket | null; best: number; free?: string[] };
  /** The claw machine (src/casino/clawMachine.ts): the day, tries played that day, tries paid for, the meter (tries without a win), the box, the plushies won, prizes won in all. */
  claw?: { day: string; tries: number; credits: number; meter: number; box: ClawItem[]; plush: Record<string, number>; wins: number };
  /** Free card packs (won at the claw or the roulette), opened in the Shop for nothing. */
  freePacks?: number;
  /** Packs opened since the last Omni from one (each raises the Omni odds a little: omniLuck in src/gacha/economy.ts). */
  omniPity?: number;
  /** The roulette's lucky streak: empty landings in a row (each raises the next spin's odds), 0 after a win. */
  rouletteStreak?: number;
  /** The plush shown next to the player's name for friends (src/casino/plushies.ts); null: the best one. */
  shownPlush?: string | null;
  /**
   * The Daily Doodle's rewards paid (src/friends/Doodle.tsx): "g:<drawing>" a guess paid (its coins), "a:<drawing>" the
   * friends who guessed one of this player's drawings, paid for. The other Friends games' rewards too (payFriendGame).
   */
  doodle?: Record<string, number>;
  /**
   * What this save earned while no account was signed in on this device: those copies and coins stay the player's,
   * but can't be traded (src/cloud/trades.ts, the Black Market) — so a save farmed without an account can't be
   * linked to a throwaway account and handed over. Kept up to date below the store; undefined until first set.
   */
  tradeLock?: TradeLock;
  /** What this save and the account's last agreed on (src/cloud/merge.ts): kept with the save, never synced. */
  syncBase?: SyncBase | null;
  /** A right guess at a friend's drawing: `coins` once per drawing. What was paid (0 if it was already). */
  rewardDoodleGuess: (id: string, coins: number) => number;
  /** This player's drawing guessed by `solvers` friends: `each` coins for every one not paid for yet. What was paid. */
  rewardDoodleArt: (id: string, solvers: number, each: number) => number;
  /**
   * Another Friends game's reward (Read the Room, the Raid Boss, Telephone, the Weekly League), paid once per `key`
   * (kept with the Doodle's, so it must end with a YYYY-MM-DD day: "raid:2026-11-09"). What was paid (0 if it was already).
   */
  payFriendGame: (key: string, coins: number) => number;
  setShownPlush: (id: string | null) => void;
  /** The day's claw box, set the first time the machine is opened that day (the tries start again). */
  clawDay: (day: string, box: ClawItem[]) => void;
  /** A whole new box in the claw (`box`, drawn by rerollBox) for CLAW.rerollCost DleCoins: false without the coins. */
  rerollClaw: (box: ClawItem[]) => boolean;
  /** Tries for the claw, in casino tokens: one, or the bundle. False if it can't (too few tokens, past the day's tries). */
  buyClaw: (bundle: boolean) => boolean;
  /** A try starts: one paid try used. False if there's none. */
  startClaw: () => boolean;
  /** A try ends: the box as it now lies and, if something was won, the prize (and the card, for a capsule). What a plush won again paid. */
  endClaw: (box: ClawItem[], prize: string | null, cardId?: string) => { duplicate: number };
  /** A free pack used: false if there's none. */
  useFreePack: () => boolean;
  /** Buys a scratch card: the ticket, or null if it can't (too few coins, none left today, one still being scratched). */
  buyScratch: (id: string) => ScratchTicket | null;
  /** Cashes in the card being scratched: what it won (paid in DleCoins), or null if there's none. */
  claimScratch: () => number | null;
  /** A card from today's Daily Card Shop for `price` tokens: false if it can't (too few tokens, bought already today). */
  buyShopCard: (id: string, price: number) => boolean;
  /** A capsule from the machine (a free one first, if any): the frame inside, or null if it can't. */
  openCapsule: () => { frame: Frame; duplicate: boolean; coins: number; free: boolean; level?: number; up?: boolean } | null;
  /** Up to 10 capsules at once (free ones first, then DleCoins): as many as it could, each with what came out. */
  openCapsules: (n: number) => { frame: Frame; duplicate: boolean; coins: number; free: boolean; level?: number; up?: boolean }[];
  /** Copies of each machine frame won again: its Ascendant evolution (src/casino/frames.ts ascendLevel). */
  frameCopies?: Record<string, number>;
  /** Icon frames won (src/casino/frames.ts), and the one worn around the icon. */
  frames: string[];
  frame: string | null;
  setFrame: (frame: string | null) => void;
  /** The Boutique's cosmetics bought (src/casino/cosmetics.ts: name styles, pack wrappers), and the ones in use. */
  cosmetics: string[];
  nameStyle: string | null;
  wrapper: string | null;
  /** The title shown under the player's name (src/casino/unlocks.ts TITLES). */
  title: string | null;
  setNameStyle: (id: string | null) => void;
  setWrapper: (id: string | null) => void;
  setTitle: (id: string | null) => void;
  /** An evolving cosmetic's start (src/casino/cosmetics.ts `evolve`): the dailies played when it was bought. */
  ascendFrom?: Record<string, number>;
  /** Buys a cosmetic for `price` DleCoins, or `price` casino tokens with `inTokens` (and puts it on): false if it can't (too few, owned already). An evolving one starts counting. */
  buyCosmetic: (id: string, price: number, inTokens?: boolean, evolves?: boolean) => boolean;
  /** Five copies of a card into one a grade higher (the card and four spares); pays the grade's reward. The element grade needs its element. */
  gradeUp: (id: string, rarity: Rarity, by?: string, element?: ElementId) => boolean;
  /**
   * Many cards graded up at once (the Album's Grade up all), each as far as `to`, by the same rules as gradeUp:
   * one change to the store (one save, one redraw) however many grades. What it did.
   */
  gradeUpMany: (plan: { id: string; rarity: Rarity; to: number }[], by?: string, element?: ElementId) => { cards: number; grades: number; coins: number };
  /** Pays every grade reached and not paid for yet (rarityOf: a card id's rarity): the coins and grades paid. */
  payGradeBacklog: (rarityOf: (id: string) => Rarity | undefined) => { coins: number; grades: number };
  /** Folds the copies of retired cards into the cards that replace them (see RETIRED): what was folded, and the coins. */
  foldRetiredCards: () => { folded: { name: string; intoName: string; copies: number }[]; coins: number };
  /**
   * A vaulted card raised to its new rarity (see UPGRADES) for its price in DleCoins, paid once: every copy, the
   * grade, element, anomaly and star go over to the new card. False (and nothing done) without the card or the coins.
   */
  upgradeCard: (id: string) => boolean;
  setAvatar: (cardId: string | null) => void;
  setBackdrop: (cardId: string | null) => void;
  /** Changes how the icon or the background takes turns (the cards, when, the order). */
  setRotation: (slot: RotationSlot, patch: Partial<RotationPlan>) => void;
  /** Puts a card in, or takes it out of, the icon's or the background's turns. */
  toggleInRotation: (slot: RotationSlot, cardId: string) => void;
  /** Pays for a pack and adds its cards; false (and nothing done) when the coins aren't there. */
  /** `packs`: how many packs that was (five opened at once count as five). */
  openPack: (cost: number, cardIds: string[], packs?: number, pity?: number, golden?: number, omniPity?: number) => boolean;
  claimMission: (kind: MissionKind) => void;
  /** This week's and this month's missions (see src/gacha/economy.ts). */
  missionBooks: PeriodBooks;
  claimLongMission: (period: Period, kind: LongKind) => void;
  /** Dailies shared by a group code (src/cloud/groups.ts), by dayKey: the code this player made, or the one they joined. */
  groups: Record<string, { code: string; role: 'host' | 'joined'; host?: string }>;
  setGroup: (key: string, group: { code: string; role: 'host' | 'joined'; host?: string }) => void;
  /** Gift codes already redeemed (normalized). */
  redeemed: string[];
  /** A gift code typed in the Shop: its coins, once per player. */
  redeemCode: (code: string) => { ok: true; coins: number; note: string } | { ok: false; reason: 'used' | 'unknown' | 'expired' };
  /**
   * The commune (src/cloud/commune.ts): the day this player last joined, their balance put in the pot (doubled), and
   * how far their coins have been moved toward the day's average so far.
   */
  commune?: { day: string; balance: number; settled: number };
  /** The commune code redeemed today (its pot joined with `balance`, the coins doubled): the coins set to it. */
  joinCommune: (code: string, day: string, balance: number) => void;
  /** The commune's average moved this player's share to `target` (average − their balance): the rest is paid or taken. */
  settleCommune: (day: string, target: number) => void;
  /**
   * "Do you remember?" (the kanji of the day typed back, src/pages/Jlpt.tsx): by "<day played>:<kanji's day>", the
   * answers found (each paid once), the misses, and whether it's over (revealed). Only the last days are kept.
   */
  kanjiRecall?: Record<string, { found: string[]; miss: number; over?: boolean }>;
  /** The review lists' daily reward (REVIEW_DAY_COINS for each word or grammar point): the ones paid today, by list. */
  reviewPaid?: { day: string; vocab: string[]; grammar: string[]; es?: string[]; esGrammar?: string[]; whole?: ReviewList[] };
  /**
   * A right answer in a review list: this word's (or point's) reward for today if it isn't paid yet, and once every
   * word on the list is, the whole list's bonus (REVIEW_DAY_COINS × the words revised, once a day). What was paid.
   */
  payReviewDay: (list: ReviewList, id: string) => number;
  /** A right answer found: kept, and `coins` paid (nothing if it was found already). */
  recallFound: (key: string, id: string, coins: number) => void;
  /** A wrong answer, or the kanji revealed (`over`). */
  recallMiss: (key: string, over: boolean) => void;
  /** Coins earned outside the capped games (an Expedition room or boss): paid in full. */
  /** An Expedition's coins, through its own daily amount: what was really paid. */
  earnExpedition: (amount: number) => number;
  /** Spare copies traded in for coins: card id -> how many (one copy of each always stays), and the coins they're worth. */
  exchangeCards: (copies: Record<string, number>, coins: number) => void;
  /** A card bought off a friend's Black Market stall (src/casino/BlackMarket.tsx): false if there aren't enough coins. */
  buyStallCard: (id: string, price: number) => boolean;
  /** Cards in or out by trading (src/cloud/trades.ts): card id -> +1 or -1. */
  moveCards: (delta: Record<string, number>) => void;
  /** The Expedition run in progress (src/rogue/run.ts), kept across refreshes. */
  rogueRun: RunState | null;
  setRogueRun: (run: RunState | null) => void;
  /** Specialist dailies: "<universe>:<date>" -> round index -> record. */
  special: Record<string, DayRounds>;
  sound: boolean;
  /** Volume of the synthesized sound effects, 0–200 (above 100 boosts them). */
  sfxVolume: number;
  /** Volume of the YouTube clips (soundtracks, voices, laughs), 0–100: YouTube's player can't go louder. */
  clipVolume: number;
  theme: ThemeChoice;
  /** Which names games ask for when only one will do (Franchise Wordle): English or French. */
  nameLang: NameLang;
  setNameLang: (lang: NameLang) => void;
  /**
   * What came up recently outside the dailies, most recent first, by scope ("boss:<id>:faces",
   * "free:<domain>", "practice:<universe>:<type>"...), so new games draw something not seen lately.
   */
  seen: Record<string, string[]>;
  markSeen: (scope: string, ids: string[]) => void;
  /**
   * The JLPT words and kanji the player keeps for review (missed ones go in by themselves), by entry id
   * ("N3:vocab:12") -> right answers in a row in Review; JLPT_LEARNED in a row and it leaves the list.
   */
  jlptReview: Record<string, number>;
  /** Puts entries on the list (`keep`: added by hand — a right answer elsewhere doesn't count against it). */
  addJlptReview: (ids: string[]) => void;
  removeJlptReview: (id: string) => void;
  /** The words the player added to the list themselves (src/arcade/jlptCustom.ts), by their id ("Custom:word:…"). */
  jlptCustom: Record<string, CustomWord>;
  /** A word of the player's own, put on the review list: its id. */
  addJlptCustom: (w: Omit<CustomWord, 'at'>) => string;
  /** A Review answer: right ones add up (until it's learned and leaves), a wrong one starts over. */
  reviewJlpt: (id: string, right: boolean) => void;
  /**
   * The grammar points kept for review, their own list: "N4|～ばよかった" (level and pattern, as the list
   * writes it) -> right answers in a row in Grammar Review; JLPT_LEARNED in a row and it leaves the list.
   */
  jlptGrammarReview: Record<string, number>;
  addJlptGrammarReview: (keys: string[]) => void;
  removeJlptGrammarReview: (key: string) => void;
  reviewJlptGrammar: (key: string, right: boolean) => void;
  /**
   * The Spanish words kept for review (src/arcade/espanol.ts; missed ones go in by themselves), by id ("A2:es:41") ->
   * right answers in a row in its Review; JLPT_LEARNED in a row and it leaves the list, as the Japanese one.
   */
  esReview: Record<string, number>;
  addEsReview: (ids: string[]) => void;
  removeEsReview: (id: string) => void;
  reviewEs: (id: string, right: boolean) => void;
  /** The Spanish grammar points kept for review, by point id -> right answers in a row. */
  esGrammarReview: Record<string, number>;
  addEsGrammarReview: (ids: string[]) => void;
  removeEsGrammarReview: (id: string) => void;
  reviewEsGrammar: (id: string, right: boolean) => void;
  /** Records a fight and pays it; returns what it paid, line by line (the end screen lists them). */
  /** `flawless`: won without losing a heart (kept for Genesis's trial). */
  recordBoss: (key: string, result: { won: boolean; score: number; time: number; flawless?: boolean }) => BossPay;
  setBossDifficulty: (d: BossDifficulty) => void;
  /** A finished run's score, and how it went (src/gacha/economy.ts' ArcadeResult): what it pays. */
  recordWhosThat: (key: string, score: number, result: ArcadeResult) => void;
  /** A whole list cleared: clearReward the first time today, a token after. Returns what was paid. */
  payCleared: (key: string, answers: number, seconds?: number) => number;
  recordBest: (key: string, score: number, result: ArcadeResult) => void;
  setSpecialRound: (key: string, index: number, record: RoundRecord) => void;
  setRound: (domain: Domain, date: string, index: number, record: RoundRecord) => void;
  saveSpecs: (domain: Domain, date: string, specs: RoundSpec[]) => void;
  recordFreePlay: (record: RoundRecord) => void;
  toggleSound: () => void;
  setVolume: (kind: 'sfxVolume' | 'clipVolume', value: number) => void;
  cycleTheme: () => void;
  resetAll: () => void;
}

/** Today's earnings book (a new one each day). */
const CLAW_T = CASINO_T.claw;

/** The Daily Doodle's paid rewards, keeping only the last two weeks' (a key ends with its drawing's day). */
/**
 * The Friends games' rewards paid, the last two weeks' only: by the day in each key, wherever it sits ("phone:<uid>_<day>",
 * "clue-right:<day>:<uid>"). It used to read the key's last 10 characters: a Clue Grid key ends with a friend's uid, which
 * then sorted below the cut-off and was dropped at once — and the reward paid again on every visit.
 */
function pruneDoodle(d: Record<string, number>): Record<string, number> {
  const keep = addDays(todayKey(), -14);
  return Object.fromEntries(Object.entries(d).filter(([k]) => (k.match(/\d{4}-\d{2}-\d{2}/)?.[0] ?? k.slice(-10)) >= keep));
}

export const econToday = (e: Economy | undefined) => (e && e.date === todayKey() ? e : freshEconomy(todayKey()));

/** This week's and this month's missions books (new ones each Monday and each 1st). */
export const booksNow = (b: PeriodBooks | undefined): PeriodBooks => {
  const today = todayKey();
  const now = (p: Period) => (b?.[p] && b[p].period === periodOf(p, today) ? b[p] : freshBook(p, today));
  return { week: now('week'), month: now('month') };
};

/** The books with a few more done (`count`: kind -> how many). */
function countLong(b: PeriodBooks | undefined, count: Partial<Record<LongKind, number>>): PeriodBooks {
  const books = booksNow(b);
  const bump = (p: Period) => {
    const counters = { ...books[p].counters };
    for (const [k, n] of Object.entries(count)) if (n) counters[k as LongKind] = (counters[k as LongKind] ?? 0) + n;
    return { ...books[p], counters };
  };
  return { week: bump('week'), month: bump('month') };
}

/** This week's boss book (a new one each Monday). */
export const bossWeekNow = (b: BossWeek | undefined): BossWeek => (b && b.week === weekOf(todayKey()) ? b : { week: weekOf(todayKey()), keys: [] });

/**
 * Coins earned, written into the day's book: a game's coins (`arcade`: its key) come in full up to
 * the daily amount, then as a token; a game that saves as it goes pays once per spacing. Mission
 * counters move on.
 */
/** Cards just pulled, marked with the time (the Album's "Newest" sort). */
/** What a casino payment of `paid` DleCoins adds to the tokens. */
function paidIn(s: { chips?: number; chipCoins?: number }, paid: number) {
  const [tokens, left] = tokensFor(paid, s.chipCoins ?? 0);
  return { chips: (s.chips ?? 0) + tokens, chipCoins: left };
}

function stamp(pulledAt: Record<string, number> | undefined, ids: string[]): Record<string, number> {
  const now = Date.now();
  const out = { ...(pulledAt ?? {}) };
  for (const id of ids) out[id] = now;
  return out;
}

function earn(
  s: Pick<ProgressState, 'coins' | 'econ' | 'missionBooks'>,
  amount: number,
  opts: { arcade?: string; count?: Partial<Record<QuestCounter, number>>; boss?: string; uncapped?: boolean } = {},
): Partial<Pick<ProgressState, 'coins' | 'econ' | 'missionBooks'>> {
  const e = econToday(s.econ);
  const now = realNow();
  if (opts.arcade && now - (e.lastPaid?.[opts.arcade] ?? 0) < ARCADE_SPACING_MS) return {};
  const left = ARCADE_CAP - e.arcade;
  // Past the daily amount, half: what remains of it in full, the rest at half (not for an uncapped game: in full).
  const capped = opts.arcade && !opts.uncapped;
  const paid = capped ? (left >= amount ? amount : Math.max(1, Math.max(0, left) + Math.round((amount - Math.max(0, left)) * ARCADE_AFTER_CAP))) : amount;
  const counters = { ...e.counters };
  for (const [k, n] of Object.entries(opts.count ?? {})) counters[k as QuestCounter] = (counters[k as QuestCounter] ?? 0) + (n ?? 0);
  return {
    coins: (s.coins ?? 0) + paid,
    ...(opts.count ? { missionBooks: countLong(s.missionBooks, opts.count as Partial<Record<LongKind, number>>) } : {}),
    econ: {
      ...e,
      arcade: e.arcade + (capped ? paid : 0),
      bosses: opts.boss ? [...e.bosses, opts.boss] : e.bosses,
      lastPaid: opts.arcade ? { ...e.lastPaid, [opts.arcade]: now } : e.lastPaid,
      counters,
      earned: e.earned + paid,
    },
  };
}

/** A round that just finished (it was still being played, or not there yet). */
/** Seeds from a source capped a day: boss fights, the arcade, the JLPT games (SEED.gamesPerDay); the others (SEED.perDay). */
function cappedSeeds(s: Pick<ProgressState, 'seeds' | 'seedsFound' | 'seedLog'>, source: 'boss' | 'arcade' | 'jlpt' | 'help' | 'fish' | 'dungeon', ids?: string[]) {
  const log = seedLogNow(s.seedLog);
  if ((log.n[source] ?? 0) >= (source === 'boss' || source === 'arcade' || source === 'jlpt' ? SEED.gamesPerDay : SEED.perDay)) return {};
  return { ...withSeeds(s, ids ?? arcadeSeeds(source as 'arcade' | 'jlpt')), seedLog: { ...log, n: { ...log.n, [source]: (log.n[source] ?? 0) + 1 } } };
}

const justFinished = (before: RoundRecord | undefined, after: RoundRecord) => after.status !== 'playing' && (!before || before.status === 'playing');

/** How much history each "seen" scope keeps. */
const SEEN_LIMIT = 300;

/**
 * The part of a scope's history to avoid when drawing `needed` items out of `poolSize`: the most
 * recent ones, leaving the least recently seen (or never seen) available. Once everything has come
 * up, the oldest come back first.
 */
/** Right answers in a row in JLPT Review for a word to count as learned and leave the list. */
export const JLPT_LEARNED = 3;

export function recentlySeen(seen: string[] | undefined, poolSize: number, needed = 1): string[] {
  return (seen ?? []).slice(0, Math.max(0, poolSize - needed));
}

/** A scope's history as recency ranks (higher = seen more recently), the shape `leastRecent` reads. */
export function seenOrder(seen: string[] | undefined): Map<string, number> {
  const list = seen ?? [];
  return new Map(list.map((id, i) => [id, list.length - i]));
}

/** The Review list's and the Grammar Review list's reward: each word or grammar point on them, once a day, at its first right answer (the owner's call). */
export const REVIEW_DAY_COINS = 100;
/** The review lists paid each day: the Japanese words and grammar, the Spanish words and grammar. */
export type ReviewList = 'vocab' | 'grammar' | 'es' | 'esGrammar';

/** "Do you remember?"'s record, its days played more than 10 days ago left out (keys start "YYYY-MM-DD:"). */
function recallKept(r: ProgressState['kanjiRecall']): NonNullable<ProgressState['kanjiRecall']> {
  const from = new Date(Date.now() - 10 * 86_400_000).toISOString().slice(0, 10);
  return Object.fromEntries(Object.entries(r ?? {}).filter(([k]) => k.slice(0, 10) >= from));
}

export const useProgress = create<ProgressState>()(
  persist(
    (set, get) => ({
      days: {},
      specs: {},
      freePlay: { played: 0, won: 0, points: 0 },
      bosses: {},
      bossDifficulty: 'easy',
      whosThat: {},
      bests: {},
      coins: 0,
      coinPeak: 0,
      coinsSpent: 0,
      cards: {},
      seeds: {},
      seedsFound: {},
      islandAct: (move) => {
        const s = get();
        try {
          const c = move(upgradeIsland(s.island ?? newIsland()), s.islandItems ?? {}, s.seeds ?? {});
          // A seed new to the Seed Book (a hybrid from a harvest): found today.
          const fresh = Object.keys(c.seeds ?? {}).filter((id) => !s.seedsFound?.[id]);
          set({
            island: c.island,
            ...(c.items ? { islandItems: c.items } : {}),
            ...(c.seeds ? { seeds: c.seeds } : {}),
            ...(fresh.length ? { seedsFound: { ...s.seedsFound, ...Object.fromEntries(fresh.map((id) => [id, todayKey()])) } } : {}),
          });
          return null;
        } catch (e) {
          return e instanceof Error ? e.message : 'That didn’t work.';
        }
      },
      islandBags: (c) =>
        set((s) => {
          const fresh = Object.keys(c.seeds ?? {}).filter((id) => !s.seedsFound?.[id]);
          return {
            ...(c.items ? { islandItems: c.items } : {}),
            ...(c.seeds ? { seeds: c.seeds } : {}),
            ...(fresh.length ? { seedsFound: { ...s.seedsFound, ...Object.fromEntries(fresh.map((id) => [id, todayKey()])) } } : {}),
          };
        }),
      dungeonAct: (move) => {
        const s = get();
        const week = weekOf(todayKey());
        try {
          const c = move(dungeonIsland(week, dungeonFgOf(s.dungeon, week)), s.islandItems ?? {}, s.seeds ?? {});
          set({ dungeon: { ...(s.dungeon?.week === week ? s.dungeon : {}), week, fg: c.island.fg, v: 3 }, ...(c.items ? { islandItems: c.items } : {}), ...(c.seeds ? { seeds: c.seeds } : {}) });
          return null;
        } catch (e) {
          return e instanceof Error ? e.message : 'That didn’t work.';
        }
      },
      openChest: (cell) => {
        const s = get();
        const week = weekOf(todayKey());
        const fg = dungeonFgOf(s.dungeon, week);
        if (fgAt(dungeonIsland(week, fg), cell) !== 'dungeon-chest') return null;
        const loot = rollLoot();
        const bag = { ...(s.islandItems ?? {}) };
        for (const id of loot.items) bag[id] = (bag[id] ?? 0) + 1;
        const seed = loot.seed ? cappedSeeds(s, 'dungeon', [loot.seed]) : {};
        set({ ...earn(s, loot.coins), ...seed, islandItems: bag, dungeon: { ...(s.dungeon?.week === week ? s.dungeon : {}), week, fg: { ...fg, [cell]: 'dungeon-chest-open' }, v: 3 } } as Partial<ProgressState>);
        return { ...loot, seed: 'seedLog' in seed ? loot.seed : null };
      },
      craft: (out) => {
        const s = get();
        const r = RECIPE_BY_OUT.get(out);
        const bag = { ...(s.islandItems ?? {}) };
        if (!r || !canCraft(r, bag)) return false;
        for (const [id, n] of Object.entries(r.needs)) {
          bag[id] -= n;
          if (!bag[id]) delete bag[id];
        }
        bag[out] = (bag[out] ?? 0) + (r.n ?? 1);
        set({ islandItems: bag, crafted: [...new Set([...(s.crafted ?? []), out])] });
        return true;
      },
      wearWeapon: (id) => {
        const s = get();
        const w = WEAPONS[id];
        const bag = { ...(s.islandItems ?? {}) };
        if (!w || !bag[id]) return { broke: false, left: 0 };
        const left = (s.weaponWear?.[id] ?? w.durability) - 1;
        const wear = { ...(s.weaponWear ?? {}) };
        if (left > 0) {
          wear[id] = left;
          set({ weaponWear: wear });
          return { broke: false, left };
        }
        delete wear[id];
        bag[id] -= 1;
        if (!bag[id]) delete bag[id];
        set({ weaponWear: wear, islandItems: bag });
        return { broke: true, left: 0 };
      },
      drawSword: () => {
        const s = get();
        if (s.swordStone === todayKey()) return null;
        const id = drawStoneSword();
        set({ swordStone: todayKey(), islandItems: { ...(s.islandItems ?? {}), [id]: (s.islandItems?.[id] ?? 0) + 1 } });
        return id;
      },
      beatBoss: () => {
        const s = get();
        const week = weekOf(todayKey());
        if (s.dungeon?.week === week && s.dungeon.boss) return null;
        const bag = { ...(s.islandItems ?? {}) };
        for (const id of BOSS.items) bag[id] = (bag[id] ?? 0) + 1;
        set({ ...earn(s, BOSS.coins), islandItems: bag, dungeon: { ...(s.dungeon?.week === week ? s.dungeon : {}), week, fg: dungeonFgOf(s.dungeon, week), v: 3, boss: true } } as Partial<ProgressState>);
        return { coins: BOSS.coins, items: BOSS.items };
      },
      mobLoot: (items) => {
        if (!items.length) return;
        const bag = { ...(get().islandItems ?? {}) };
        for (const id of items) bag[id] = (bag[id] ?? 0) + 1;
        set({ islandItems: bag });
      },
      fishReward: (c) => {
        const s = get();
        const fish = (item: string): Catch => {
          set({ islandItems: { ...(get().islandItems ?? {}), [item]: (get().islandItems?.[item] ?? 0) + 1 } });
          return { kind: 'fish', item };
        };
        if (c.kind === 'fish') return fish(c.item);
        if (c.kind === 'seed') {
          const got = cappedSeeds(s, 'fish', [c.seed]);
          if (!('seedLog' in got)) return fish('fish-sardine');
          set(got as Partial<ProgressState>);
          return c;
        }
        const paid = earn(s, c.coins, { arcade: 'island-fish' });
        if (paid.coins === undefined) return fish('fish-sardine');
        set(paid);
        return { kind: 'coins', coins: paid.coins - (s.coins ?? 0) };
      },
      helpReward: (seed) => {
        const s = get();
        const got = cappedSeeds(s, 'help', [seed]);
        if (!('seedLog' in got)) return false;
        set(got as Partial<ProgressState>);
        return true;
      },
      econ: freshEconomy(todayKey()),
      bossWeek: { week: weekOf(todayKey()), keys: [] },
      packsOpened: 0,
      pity: 0,
      golden: 0,
      missionBooks: booksNow(undefined),
      redeemed: [],
      groups: {},
      setGroup: (key, group) => set((s) => ({ groups: { ...(s.groups ?? {}), [key]: group } })),
      avatar: null,
      backdrop: null,
      cardReactions: true,
      setCardReactions: (cardReactions) => set({ cardReactions }),
      omniAura: true,
      setOmniAura: (omniAura) => set({ omniAura }),
      voiceLines: true,
      cardMotion: true,
      uiTheme: 'icon',
      setUiTheme: (uiTheme) => set({ uiTheme }),
      companions: true,
      setCompanions: (companions) => set({ companions }),
      setCardMotion: (cardMotion) => set({ cardMotion }),
      setCardVolume: (id, kind, percent) =>
        set((s) => ({ cardVolume: { ...s.cardVolume, [id]: { ...s.cardVolume?.[id], [kind]: Math.max(0, Math.min(200, Math.round(percent))) } } })),
      setVoiceLines: (voiceLines) => set({ voiceLines }),
      renewCards: (spent, gained) =>
        set((s) => {
          const cards = { ...s.cards };
          // Only spare copies go: one of each card always stays.
          for (const [id, n] of Object.entries(spent)) cards[id] = Math.max(1, (cards[id] ?? 0) - n);
          cards[gained] = (cards[gained] ?? 0) + 1;
          return { cards, pulledAt: stamp(s.pulledAt, [gained]) };
        }),
      grades: {},
      gradesPaid: {},
      engraved: {},
      elements: {},
      anomalies: {},
      favorites: {},
      pulledAt: {},
      playSlots: (bet, luck = 0, machines = 1) => {
        const s = get();
        const e = econToday(s.econ);
        const spins = e.slots ?? 0;
        // Each machine is a spin of its own: its cost, and one of the day's spins.
        const cost = slotCost(bet, luck) * machines;
        if (!SLOTS.bets.includes(bet) || !SLOTS.luck[luck] || !SLOTS.machines.includes(machines) || s.coins < cost || spins + machines > SLOTS.dailySpins) return null;
        const rs = Array.from({ length: machines }, () => rollSlots(bet, luck));
        const won = rs.reduce((t, r) => t + r.coins, 0);
        set({ coins: s.coins - cost + won, econ: { ...e, slots: spins + machines, earned: e.earned + won }, ...paidIn(s, cost) });
        return rs;
      },
      casinoMeter: 0,
      capsuleTokens: 0,
      chips: 0,
      chipCoins: 0,
      cardShop: { day: '', bought: [] },
      scratch: { day: '', bought: {}, pending: null, best: 0 },
      buyScratch: (id) => {
        const s = get();
        const card = SCRATCH_BY_ID.get(id);
        const day = todayKey();
        const sc = s.scratch ?? { day: '', bought: {}, pending: null, best: 0 };
        const bought = sc.day === day ? sc.bought : {};
        const free = sc.free ?? [];
        // A free card (won at the claw): no coins, and the day's limit untouched.
        if (card && !sc.pending && free.includes(id)) {
          const ticket = rollScratch(card);
          const rest = [...free];
          rest.splice(rest.indexOf(id), 1);
          set({ scratch: { ...sc, day, bought, free: rest, pending: ticket } });
          return ticket;
        }
        if (!card || sc.pending || s.coins < card.cost || (bought[id] ?? 0) >= card.perDay) return null;
        const ticket = rollScratch(card);
        set({ coins: s.coins - card.cost, scratch: { ...sc, day, bought: { ...bought, [id]: (bought[id] ?? 0) + 1 }, pending: ticket } });
        return ticket;
      },
      claw: undefined,
      freePacks: 0,
      shownPlush: null,
      doodle: {},
      rewardDoodleGuess: (id, coins) => {
        const s = get();
        const d = s.doodle ?? {};
        if (d[`g:${id}`] !== undefined || coins <= 0) return 0;
        set({ coins: s.coins + coins, doodle: pruneDoodle({ ...d, [`g:${id}`]: coins }) });
        return coins;
      },
      rewardDoodleArt: (id, solvers, each) => {
        const s = get();
        const d = s.doodle ?? {};
        const fresh = solvers - (d[`a:${id}`] ?? 0);
        if (fresh <= 0) return 0;
        set({ coins: s.coins + fresh * each, doodle: pruneDoodle({ ...d, [`a:${id}`]: solvers }) });
        return fresh * each;
      },
      payFriendGame: (key, coins) => {
        const s = get();
        const d = s.doodle ?? {};
        if (d[key] !== undefined || coins <= 0) return 0;
        set({ coins: s.coins + coins, doodle: pruneDoodle({ ...d, [key]: coins }) });
        return coins;
      },
      setShownPlush: (shownPlush) => set({ shownPlush }),
      clawDay: (day, box) => {
        const c = get().claw;
        if (c?.day === day) return;
        set({ claw: { credits: 0, meter: 0, plush: {}, wins: 0, ...c, day, tries: 0, box } });
      },
      rerollClaw: (box) => {
        const s = get();
        const cost = CLAW_T.rerollCost;
        if (!s.claw || s.coins < cost) return false;
        set({ coins: s.coins - cost, claw: { ...s.claw, box }, ...paidIn(s, cost) });
        return true;
      },
      buyClaw: (bundle) => {
        const s = get();
        const c = s.claw;
        if (!c) return false;
        const n = bundle ? CLAW_T.bundle.tries : 1;
        const cost = bundle ? CLAW_T.bundle.cost : CLAW_T.cost;
        if ((s.chips ?? 0) < cost || c.tries + c.credits + n > CLAW_T.dailyTries) return false;
        set({ chips: s.chips - cost, claw: { ...c, credits: c.credits + n } });
        return true;
      },
      startClaw: () => {
        const c = get().claw;
        if (!c || c.credits <= 0) return false;
        set({ claw: { ...c, credits: c.credits - 1, tries: c.tries + 1 } });
        return true;
      },
      endClaw: (box, prize, cardId) => {
        const s = get();
        const c = s.claw;
        if (!c) return { duplicate: 0 };
        const claw = { ...c, box, meter: prize ? 0 : Math.min(CLAW_T.meter, c.meter + 1), wins: c.wins + (prize ? 1 : 0) };
        if (!prize) {
          set({ claw });
          return { duplicate: 0 };
        }
        const [kind, ...rest] = prize.split(':');
        const arg = rest.join(':');
        let duplicate = 0;
        const more: Partial<ProgressState> = {};
        if (kind === 'plush') {
          const had = c.plush?.[arg] ?? 0;
          if (had) duplicate = PLUSH_RARITY[PLUSH_BY_ID.get(arg)?.rarity ?? 'common'].duplicate;
          claw.plush = { ...(c.plush ?? {}), [arg]: had + 1 };
        } else if (kind === 'coins') more.coins = s.coins + Number(arg);
        else if (kind === 'tokens') more.chips = (s.chips ?? 0) + Number(arg);
        else if (kind === 'pack') more.freePacks = (s.freePacks ?? 0) + 1;
        else if (kind === 'scratch') {
          const sc = s.scratch ?? { day: '', bought: {}, pending: null, best: 0 };
          more.scratch = { ...sc, free: [...(sc.free ?? []), 'chest'] };
        } else if (kind === 'capsule' && cardId) {
          more.cards = { ...s.cards, [cardId]: (s.cards[cardId] ?? 0) + 1 };
          more.pulledAt = stamp(s.pulledAt, [cardId]);
        } else if (kind === 'cosmetic') {
          const owned = s.cosmetics ?? [];
          if (owned.includes(arg)) duplicate = 500;
          else more.cosmetics = [...owned, arg];
        }
        if (duplicate) more.coins = (more.coins ?? s.coins) + duplicate;
        set({ ...more, claw });
        return { duplicate };
      },
      useFreePack: () => {
        const n = get().freePacks ?? 0;
        if (n <= 0) return false;
        set({ freePacks: n - 1 });
        return true;
      },
      claimScratch: () => {
        const s = get();
        const sc = s.scratch;
        if (!sc?.pending) return null;
        const won = sc.pending.prize;
        set({ coins: s.coins + won, scratch: { ...sc, pending: null, best: Math.max(sc.best ?? 0, won) } });
        return won;
      },
      buyShopCard: (id, price) => {
        const s = get();
        const day = todayKey();
        const bought = s.cardShop?.day === day ? s.cardShop.bought : [];
        if (bought.includes(id) || (s.chips ?? 0) < price || price <= 0) return false;
        set({ chips: s.chips - price, cards: { ...s.cards, [id]: (s.cards[id] ?? 0) + 1 }, pulledAt: stamp(s.pulledAt, [id]), cardShop: { day, bought: [...bought, id] } });
        return true;
      },
      dropBalls: (n) => {
        const s = get();
        const e = econToday(s.econ);
        const balls = e.balls ?? 0;
        // Free balls first: they cost nothing, fill no meter, earn no tokens and don't count against the day's balls.
        const free = Math.min(n, Math.max(0, s.freeBalls ?? 0));
        const paid = n - free;
        const cost = PACHINKO.cost * paid;
        if (n < 1 || s.coins < cost || balls + paid > PACHINKO.dailyBalls) return null;
        const out = Array.from({ length: n }, dropBall);
        const won = out.reduce((t, b) => t + b.coins, 0);
        const meter = (s.casinoMeter ?? 0) + cost;
        const fills = Math.floor(meter / PACHINKO.meter);
        set({
          coins: s.coins - cost + won,
          econ: { ...e, balls: balls + paid, earned: e.earned + won },
          casinoMeter: meter % PACHINKO.meter,
          capsuleTokens: (s.capsuleTokens ?? 0) + fills,
          freeBalls: (s.freeBalls ?? 0) - free + fills * PACHINKO.freeBalls,
          ...paidIn(s, cost),
        });
        return out;
      },
      frames: [],
      frame: null,
      setFrame: (frame) => set({ frame }),
      cosmetics: [],
      nameStyle: null,
      wrapper: null,
      title: null,
      setNameStyle: (nameStyle) => set({ nameStyle }),
      setWrapper: (wrapper) => set({ wrapper }),
      setTitle: (title) => set({ title }),
      buyCosmetic: (id, price, inTokens = false, evolves = false) => {
        const s = get();
        const owned = s.cosmetics ?? [];
        const have = inTokens ? (s.chips ?? 0) : s.coins;
        if (owned.includes(id) || !(price > 0) || have < price) return false;
        const kind = id.split(':')[0];
        set({
          ...(inTokens ? { chips: have - price } : { coins: s.coins - price }),
          cosmetics: [...owned, id],
          ...(evolves ? { ascendFrom: { ...(s.ascendFrom ?? {}), [id]: Object.keys(s.days ?? {}).length } } : {}),
          ...(kind === 'name' ? { nameStyle: id } : kind === 'wrap' ? { wrapper: id } : kind === 'title' ? { title: id.slice('title:'.length) } : {}),
        });
        return true;
      },
      openCapsule: () => get().openCapsules(1)[0] ?? null,
      openCapsules: (n) => {
        const s = get();
        let tokens = s.capsuleTokens ?? 0;
        let coins = s.coins;
        let paid = 0;
        const owned = [...(s.frames ?? [])];
        const copies = { ...(s.frameCopies ?? {}) };
        const got: { frame: Frame; duplicate: boolean; coins: number; free: boolean; level?: number; up?: boolean }[] = [];
        // One after another, so a frame won in the first counts as owned for the next.
        for (let k = 0; k < Math.min(1000, Math.max(1, Math.floor(n))); k++) {
          const free = tokens > 0;
          if (!free && coins < CAPSULES.cost) break;
          if (free) tokens--;
          else (coins -= CAPSULES.cost), (paid += CAPSULES.cost);
          const r = rollCapsule(owned);
          coins += r.coins;
          if (!r.duplicate) {
            owned.push(r.frame.id);
            got.push({ ...r, free });
            continue;
          }
          // Won again: a step towards its next evolution (Ascendant).
          const before = ascendLevel(r.frame, copies[r.frame.id]);
          copies[r.frame.id] = (copies[r.frame.id] ?? 0) + 1;
          const level = ascendLevel(r.frame, copies[r.frame.id]);
          got.push({ ...r, free, level, up: level > before });
        }
        if (got.length) set({ coins, capsuleTokens: tokens, frames: owned, frameCopies: copies, ...paidIn(s, paid) });
        return got;
      },
      spinRoulette: (times = 1) => {
        const s = get();
        const e = econToday(s.econ);
        const spins = e.spins ?? 0;
        const n = Math.max(1, Math.floor(times));
        if (s.coins < ROULETTE.cost * n || spins + n > ROULETTE.dailySpins) return null;
        // The lucky streak: each spin's odds rise with the empty landings before it, back to normal after a win.
        let streak = s.rouletteStreak ?? 0;
        const results = Array.from({ length: n }, () => {
          const chain = rouletteChain(Math.random, rouletteLuck(streak));
          const prize = chain[chain.length - 1];
          streak = rouletteWins(prize) ? 0 : streak + 1;
          return { prize, chain, coins: roulettePay(prize) };
        });
        const won = results.reduce((t, r) => t + r.coins, 0);
        const packs = results.filter((r) => r.prize === 'pack').length;
        set({ coins: s.coins - ROULETTE.cost * n + won, econ: { ...e, spins: spins + n, earned: e.earned + won }, rouletteStreak: streak, ...(packs ? { freePacks: (s.freePacks ?? 0) + packs } : {}), ...paidIn(s, ROULETTE.cost * n) });
        return results;
      },
      toggleFavorite: (cardId) =>
        set((s) => {
          const { [cardId]: was, ...rest } = s.favorites ?? {};
          return { favorites: was ? rest : { ...rest, [cardId]: true } };
        }),
      setAnomaly: (cardId, anomaly) =>
        set((s) => {
          const { [cardId]: was, ...rest } = s.anomalies ?? {};
          // Switching: the one it wore goes among its others; the one it now wears leaves them. Removing: gone for good.
          const others = (s.anomalyOptions?.[cardId] ?? []).filter((a) => a !== anomaly);
          const options = anomaly && was && was !== anomaly && !others.includes(was) ? [...others, was] : others;
          const { [cardId]: _, ...otherCards } = s.anomalyOptions ?? {};
          return { anomalies: anomaly ? { ...rest, [cardId]: anomaly } : rest, anomalyOptions: options.length ? { ...otherCards, [cardId]: options } : otherCards };
        }),
      addAnomalyOption: (cardId, anomaly) =>
        set((s) => {
          const have = s.anomalyOptions?.[cardId] ?? [];
          if (s.anomalies?.[cardId] === anomaly || have.includes(anomaly)) return {};
          return { anomalyOptions: { ...(s.anomalyOptions ?? {}), [cardId]: [...have, anomaly] } };
        }),
      gradeUp: (id, rarity, by, element) => {
        const s = get();
        const grade = gradeOf(s.grades, id);
        if (grade + 1 === ELEMENT_GRADE && !isElement(element)) return false;
        // A card's id starts with its franchise.
        const hellBeaten = (s.bosses[bossKey(id.split(':')[0], 'hell')]?.wins ?? 0) > 0;
        if (!canGradeUp(s.cards[id] ?? 0, grade, hellBeaten, rarity)) return false;
        // A grade pays once, even if the card was traded away and graded again.
        const paid = s.gradesPaid?.[id] ?? 1;
        const coins = grade + 1 > paid ? gradeReward(rarity, grade + 1) : 0;
        set({
          cards: { ...s.cards, [id]: s.cards[id] - GRADE_COST },
          grades: { ...s.grades, [id]: grade + 1 },
          gradesPaid: { ...s.gradesPaid, [id]: Math.max(paid, grade + 1) },
          ...(grade + 1 === HELL_GRADE ? { engraved: { ...s.engraved, [id]: { by, date: todayKey() } } } : {}),
          ...(grade + 1 === ELEMENT_GRADE && element ? { elements: { ...s.elements, [id]: element } } : {}),
          ...(coins ? earn(s, coins) : {}),
        });
        return true;
      },
      gradeUpMany: (plan, by, element) => {
        const s = get();
        const cards = { ...s.cards };
        const grades = { ...s.grades };
        const gradesPaid = { ...s.gradesPaid };
        const engraved = { ...s.engraved };
        const elements = { ...s.elements };
        let coins = 0;
        let ups = 0;
        let touched = 0;
        let tagged = false;
        let elemental = false;
        for (const { id, rarity, to } of plan) {
          const hellBeaten = (s.bosses[bossKey(id.split(':')[0], 'hell')]?.wins ?? 0) > 0;
          let any = false;
          for (let grade = gradeOf(grades, id); grade < to; grade++) {
            if (grade + 1 === ELEMENT_GRADE && !isElement(element)) break;
            if (!canGradeUp(cards[id] ?? 0, grade, hellBeaten, rarity)) break;
            const paid = gradesPaid[id] ?? 1;
            if (grade + 1 > paid) coins += gradeReward(rarity, grade + 1);
            cards[id] -= GRADE_COST;
            grades[id] = grade + 1;
            gradesPaid[id] = Math.max(paid, grade + 1);
            if (grade + 1 === HELL_GRADE) (engraved[id] = { by, date: todayKey() }), (tagged = true);
            if (grade + 1 === ELEMENT_GRADE && element) (elements[id] = element), (elemental = true);
            ups++;
            any = true;
          }
          if (any) touched++;
        }
        if (!ups) return { cards: 0, grades: 0, coins: 0 };
        set({ cards, grades, gradesPaid, ...(tagged ? { engraved } : {}), ...(elemental ? { elements } : {}), ...(coins ? earn(s, coins) : {}) });
        return { cards: touched, grades: ups, coins };
      },
      riseApex: (id, rarity, by) => {
        const s = get();
        const rank = s.cardRanks?.[id];
        if (rarity !== 'omni' || rank?.kind === 'apex' || (s.cards[id] ?? 0) < APEX_COPIES) return false;
        // Apex is for good (an Eclipse it wore gives way), so it pays once.
        set({
          cards: { ...s.cards, [id]: s.cards[id] - (APEX_COPIES - 1) },
          cardRanks: { ...s.cardRanks, [id]: { kind: 'apex', date: todayKey(), by } },
          ...earn(s, APEX_REWARD),
        });
        return true;
      },
      makeRelic: (id, setComplete, by) => {
        const s = get();
        const set_ = id.split(':')[0];
        const hell = (s.bosses[bossKey(set_, 'hell')]?.wins ?? 0) > 0;
        if (!setComplete || !hell || !s.cards[id] || s.cardRanks?.[id] || relicOfSet(s.cardRanks, set_)) return false;
        set({ cardRanks: { ...s.cardRanks, [id]: { kind: 'relic', date: todayKey(), by } }, ...earn(s, RELIC_REWARD) });
        return true;
      },
      eclipseCard: (id, rarity, shards) => {
        const s = get();
        if (!(ECLIPSE_RARITIES as string[]).includes(rarity) || s.cardRanks?.[id] || (shards && (s.starShards ?? 0) < ECLIPSE_SHARDS)) return false;
        set({ cardRanks: { ...s.cardRanks, [id]: { kind: 'eclipse', date: todayKey() } }, ...(shards ? { starShards: (s.starShards ?? 0) - ECLIPSE_SHARDS } : {}) });
        return true;
      },
      beginGenesis: (set_, omniId, ready) => {
        const s = get();
        if (!ready || s.genesis?.[set_] || !omniId.startsWith(`${set_}:`) || (s.cards[omniId] ?? 0) < 2 || (s.starShards ?? 0) < GENESIS_T.shards) return false;
        set({
          cards: { ...s.cards, [omniId]: s.cards[omniId] - 1 },
          starShards: (s.starShards ?? 0) - GENESIS_T.shards,
          genesis: { ...s.genesis, [set_]: { begun: todayKey() } },
        });
        return true;
      },
      forgeGenesis: (set_, cardId, ready, by) => {
        const s = get();
        const rite = s.genesis?.[set_];
        if (!ready || !rite || rite.forged || cardId !== `${set_}:genesis` || s.cards[cardId]) return false;
        set({
          cards: { ...s.cards, [cardId]: 1 },
          pulledAt: { ...s.pulledAt, [cardId]: Date.now() },
          genesis: { ...s.genesis, [set_]: { ...rite, forged: todayKey(), ...(by ? { by } : {}) } },
          ...earn(s, GENESIS_T.reward),
        });
        return true;
      },
      claimBondPack: (seed, cardIds, bond) => {
        const s = get();
        if (s.bondClaimed?.includes(seed)) return false;
        const cards = { ...s.cards };
        for (const id of cardIds) cards[id] = (cards[id] ?? 0) + 1;
        set({
          cards,
          pulledAt: stamp(s.pulledAt, cardIds),
          packsOpened: (s.packsOpened ?? 0) + 1,
          bondClaimed: [...(s.bondClaimed ?? []), seed].slice(-200),
          // A card linked once stays linked to that friend.
          ...(bond && !s.bondCards?.[bond.id] ? { bondCards: { ...s.bondCards, [bond.id]: { with: bond.with, uid: bond.uid, date: todayKey() } } } : {}),
        });
        return true;
      },
      addStarShards: (n) => set((s) => ({ starShards: Math.max(0, (s.starShards ?? 0) + n) })),
      switchElement: (id, element) => {
        const s = get();
        if (gradeOf(s.grades, id) < ELEMENT_GRADE || !isElement(element) || s.elements?.[id] === element || s.coins < ELEMENT_SWITCH_COST) return false;
        set({ coins: s.coins - ELEMENT_SWITCH_COST, elements: { ...s.elements, [id]: element } });
        return true;
      },
      upgradeCard: (id) => {
        const s = get();
        const up = UPGRADES[id];
        const copies = s.cards[id] ?? 0;
        if (!up || !copies || s.coins < up.coins) return false;
        const into = up.into;
        const cards = { ...s.cards, [into]: (s.cards[into] ?? 0) + copies };
        delete cards[id];
        const grades = { ...s.grades };
        const gradesPaid = { ...s.gradesPaid };
        const elements = { ...s.elements };
        const anomalies = { ...s.anomalies };
        const favorites = { ...s.favorites };
        // The better grade of the two stays, and is never paid again.
        if (grades[id]) grades[into] = Math.max(grades[into] ?? 1, grades[id]);
        if (gradesPaid[id]) gradesPaid[into] = Math.max(gradesPaid[into] ?? 1, gradesPaid[id]);
        if (elements[id] && !elements[into]) elements[into] = elements[id];
        if (anomalies[id] && !anomalies[into]) anomalies[into] = anomalies[id];
        if (favorites[id]) favorites[into] = true;
        for (const x of [grades, gradesPaid, elements, anomalies, favorites]) delete x[id];
        set({
          coins: s.coins - up.coins,
          cards,
          grades,
          gradesPaid,
          elements,
          anomalies,
          favorites,
          pulledAt: stamp(s.pulledAt, [into]),
          avatar: s.avatar === id ? into : s.avatar,
          backdrop: s.backdrop === id ? into : s.backdrop,
          ...(s.rotation ? { rotation: renameInRotation(s.rotation, id, into) } : {}),
        });
        return true;
      },
      foldRetiredCards: () => {
        const s = get();
        const cards = { ...s.cards };
        const grades = { ...s.grades };
        const gradesPaid = { ...s.gradesPaid };
        const elements = { ...s.elements };
        let { avatar, backdrop } = s;
        let coins = 0;
        const folded: { name: string; intoName: string; copies: number }[] = [];
        for (const [id, r] of Object.entries(RETIRED)) {
          const copies = cards[id] ?? 0;
          if (!copies) continue;
          cards[r.into] = (cards[r.into] ?? 0) + copies;
          delete cards[id];
          // The better grade of the two stays, and is never paid again.
          if (grades[id]) grades[r.into] = Math.max(grades[r.into] ?? 1, grades[id]);
          if (gradesPaid[id]) gradesPaid[r.into] = Math.max(gradesPaid[r.into] ?? 1, gradesPaid[id]);
          if (elements[id] && !elements[r.into]) elements[r.into] = elements[id];
          delete grades[id];
          delete gradesPaid[id];
          delete elements[id];
          if (avatar === id) avatar = r.into;
          if (backdrop === id) backdrop = r.into;
          coins += copies * r.coins;
          folded.push({ name: r.name, intoName: r.intoName, copies });
        }
        if (folded.length) set({ cards, grades, gradesPaid, elements, avatar, backdrop, ...(coins ? earn(s, coins) : {}) });
        return { folded, coins };
      },
      payGradeBacklog: (rarityOf) => {
        const s = get();
        let coins = 0;
        let count = 0;
        const gradesPaid = { ...s.gradesPaid };
        for (const [id, g] of Object.entries(s.grades ?? {})) {
          const paid = gradesPaid[id] ?? 1;
          const rarity = rarityOf(id);
          if (!rarity || g <= paid) continue;
          coins += gradeRewards(rarity, paid, g);
          count += g - paid;
          gradesPaid[id] = g;
        }
        if (count) set({ gradesPaid, ...(coins ? earn(s, coins) : {}) });
        return { coins, grades: count };
      },
      setAvatar: (avatar) => set({ avatar }),
      setBackdrop: (backdrop) => set({ backdrop }),
      setRotation: (slot, patch) => set((s) => ({ rotation: { ...rotationOf(s), [slot]: { ...rotationOf(s)[slot], ...patch } } })),
      toggleInRotation: (slot, cardId) =>
        set((s) => {
          const plan = rotationOf(s)[slot];
          const cards = plan.cards.includes(cardId) ? plan.cards.filter((c) => c !== cardId) : [...plan.cards, cardId];
          return { rotation: { ...rotationOf(s), [slot]: { ...plan, cards } } };
        }),
      openPack: (cost, cardIds, packs = 1, pity, golden, omniPity) => {
        if (get().coins < cost) return false;
        set((s) => {
          const cards = { ...s.cards };
          for (const id of cardIds) cards[id] = (cards[id] ?? 0) + 1;
          return { coins: s.coins - cost, cards, pulledAt: stamp(s.pulledAt, cardIds), packsOpened: (s.packsOpened ?? 0) + packs, missionBooks: countLong(s.missionBooks, { packs }), ...(pity !== undefined ? { pity: clampPity(pity) } : {}), ...(golden !== undefined ? { golden: clampGolden(golden) } : {}), ...(omniPity !== undefined ? { omniPity: clampOmniPity(omniPity) } : {}) };
        });
        return true;
      },
      exchangeCards: (copies, coins) =>
        set((s) => {
          const cards = { ...s.cards };
          for (const [id, n] of Object.entries(copies)) cards[id] = Math.max(1, (cards[id] ?? 0) - n);
          return { cards, coins: (s.coins ?? 0) + coins };
        }),
      buyStallCard: (id, price) => {
        const s = get();
        if (price <= 0 || s.coins < price) return false;
        set({ coins: s.coins - price, cards: { ...s.cards, [id]: (s.cards[id] ?? 0) + 1 }, pulledAt: stamp(s.pulledAt, [id]) });
        return true;
      },
      moveCards: (delta) =>
        set((s) => {
          const cards = { ...s.cards };
          for (const [id, n] of Object.entries(delta)) {
            const left = (cards[id] ?? 0) + n;
            if (left > 0) cards[id] = left;
            else delete cards[id];
          }
          const got = Object.entries(delta).filter(([, n]) => n > 0).map(([id]) => id);
          // A card traded away for good takes its grade with it.
          const grades = { ...(s.grades ?? {}) };
          for (const id of Object.keys(grades)) if (!cards[id]) delete grades[id];
          return { cards, grades, ...(got.length ? { pulledAt: stamp(s.pulledAt, got) } : {}) };
        }),
      earnExpedition: (amount) => {
        const s = get();
        const done = econToday(s.econ).expedition ?? 0;
        const left = Math.max(0, EXPEDITION_CAP - done);
        const paid = amount <= left ? amount : Math.max(1, left + Math.round((amount - left) * EXPEDITION_AFTER_CAP));
        const earned = earn(s, paid);
        set({ ...earned, econ: { ...earned.econ!, expedition: done + paid } });
        return paid;
      },
      claimLongMission: (p, kind) =>
        set((s) => {
          const books = booksNow(s.missionBooks);
          const book = books[p];
          const m = LONG_MISSIONS[p][kind];
          if (book.claimed.includes(kind) || !longMissionsFor(p, book.period).includes(kind) || (book.counters[kind] ?? 0) < m.need) return {};
          const e = econToday(s.econ);
          return {
            coins: (s.coins ?? 0) + m.reward,
            econ: { ...e, earned: e.earned + m.reward },
            missionBooks: { ...books, [p]: { ...book, claimed: [...book.claimed, kind] } },
          };
        }),
      redeemCode: (raw) => {
        const code = normalizeCode(raw);
        const gift = giftFor(code);
        if (!gift) return { ok: false, reason: 'unknown' };
        // A one-day code works on its day only.
        if (codeExpired(gift, todayKey())) return { ok: false, reason: 'expired' };
        const s = get();
        // A daily code is kept with the day it was redeemed: it works again tomorrow.
        const mark = gift.daily ? `${code}@${todayKey()}` : code;
        if ((s.redeemed ?? []).includes(mark)) return { ok: false, reason: 'used' };
        set({ coins: (s.coins ?? 0) + gift.coins, redeemed: [...(s.redeemed ?? []).filter((r) => !r.startsWith(`${code}@`)), mark] });
        return { ok: true, coins: gift.coins, note: gift.note };
      },
      joinCommune: (raw, day, balance) => {
        const code = normalizeCode(raw);
        const s = get();
        set({
          coins: balance,
          coinPeak: Math.max(s.coinPeak ?? 0, balance),
          commune: { day, balance, settled: 0 },
          redeemed: [...(s.redeemed ?? []).filter((r) => !r.startsWith(`${code}@`)), `${code}@${day}`],
        });
      },
      payReviewDay: (list, id) => {
        const s = get();
        const day = todayKey();
        // A new day: nothing paid yet. (An older save kept a day per list: started over as well.)
        const paid = s.reviewPaid?.day === day && Array.isArray(s.reviewPaid.vocab) ? s.reviewPaid : { day, vocab: [], grammar: [] };
        if ((paid[list] ?? []).includes(id)) return 0;
        const done = [...(paid[list] ?? []), id];
        // The whole list revised today (every word still on it, the learned ones gone): the bonus, once a day.
        const onList = Object.keys({ vocab: s.jlptReview, grammar: s.jlptGrammarReview, es: s.esReview, esGrammar: s.esGrammarReview }[list] ?? {});
        const whole = !(paid.whole ?? []).includes(list) && onList.every((k) => done.includes(k));
        const pay = REVIEW_DAY_COINS + (whole ? REVIEW_DAY_COINS * done.length : 0);
        const coins = (s.coins ?? 0) + pay;
        set({
          coins,
          coinPeak: Math.max(s.coinPeak ?? 0, coins),
          reviewPaid: { ...paid, [list]: done, ...(whole ? { whole: [...(paid.whole ?? []), list] } : {}) },
        });
        return pay;
      },
      recallFound: (key, id, coins) => {
        const s = get();
        const all = recallKept(s.kanjiRecall);
        const r = all[key] ?? { found: [], miss: 0 };
        if (r.over || r.found.includes(id)) return;
        const total = (s.coins ?? 0) + Math.max(0, coins);
        set({ coins: total, coinPeak: Math.max(s.coinPeak ?? 0, total), kanjiRecall: { ...all, [key]: { ...r, found: [...r.found, id] } } });
      },
      recallMiss: (key, over) => {
        const all = recallKept(get().kanjiRecall);
        const r = all[key] ?? { found: [], miss: 0 };
        if (r.over) return;
        set({ kanjiRecall: { ...all, [key]: over ? { ...r, over: true } : { ...r, miss: r.miss + 1 } } });
      },
      settleCommune: (day, target) => {
        const s = get();
        const c = s.commune;
        if (!c || c.day !== day || target === c.settled) return;
        const coins = Math.max(0, (s.coins ?? 0) + target - c.settled);
        set({ coins, coinPeak: Math.max(s.coinPeak ?? 0, coins), commune: { ...c, settled: target } });
      },
      claimQuest: (tier) => {
        const s = get();
        const e = econToday(s.econ);
        const book = questsNow(s.quests, e.date);
        const slot = book.slots[tier];
        const q = questAt(e.date, tier, slot.n);
        const counter = (k: QuestCounter) => e.counters[k] ?? 0;
        if (counter(q.kind) - slot.start < q.need) return false;
        const coins = questReward(q, book.done[tier]);
        const next = questAt(e.date, tier, slot.n + 1);
        set({
          coins: (s.coins ?? 0) + coins,
          econ: { ...e, earned: e.earned + coins },
          quests: { ...book, slots: { ...book.slots, [tier]: { n: slot.n + 1, start: counter(next.kind) } }, done: { ...book.done, [tier]: book.done[tier] + 1 } },
        });
        return coins;
      },
      claimMission: (kind) =>
        set((s) => {
          const e = econToday(s.econ);
          const m = MISSIONS[kind];
          if (e.claimed.includes(kind) || !missionsFor(e.date).includes(kind) || (e.counters[kind] ?? 0) < m.need) return {};
          return { coins: (s.coins ?? 0) + m.reward, econ: { ...e, claimed: [...e.claimed, kind], earned: e.earned + m.reward } };
        }),
      rogueRun: null,
      setRogueRun: (rogueRun) => set({ rogueRun }),
      special: {},
      sound: true,
      sfxVolume: 100,
      clipVolume: 80,
      theme: 'system',
      nameLang: 'en',
      setNameLang: (nameLang) => set({ nameLang }),
      jlptReview: {},
      addJlptReview: (ids) => set((s) => ({ jlptReview: { ...s.jlptReview, ...Object.fromEntries(ids.map((id) => [id, 0])) } })),
      removeJlptReview: (id) =>
        set((s) => {
          const { [id]: _, ...rest } = s.jlptReview;
          // A word of the player's own taken off the list goes with it.
          if (!isCustomId(id)) return { jlptReview: rest };
          const { [id]: __, ...words } = s.jlptCustom;
          return { jlptReview: rest, jlptCustom: words };
        }),
      jlptCustom: {},
      addJlptCustom: (w) => {
        const id = newCustomId();
        set((s) => ({ jlptCustom: { ...s.jlptCustom, [id]: { ...w, at: Date.now() } }, jlptReview: { ...s.jlptReview, [id]: 0 } }));
        return id;
      },
      reviewJlpt: (id, right) =>
        set((s) => {
          if (!(id in s.jlptReview)) return {};
          const n = right ? s.jlptReview[id] + 1 : 0;
          if (n < JLPT_LEARNED) return { jlptReview: { ...s.jlptReview, [id]: n } };
          const { [id]: _, ...rest } = s.jlptReview;
          return { jlptReview: rest };
        }),
      jlptGrammarReview: {},
      addJlptGrammarReview: (keys) => set((s) => ({ jlptGrammarReview: { ...s.jlptGrammarReview, ...Object.fromEntries(keys.filter((k) => !(k in s.jlptGrammarReview)).map((k) => [k, 0])) } })),
      removeJlptGrammarReview: (key) =>
        set((s) => {
          const { [key]: _, ...rest } = s.jlptGrammarReview;
          return { jlptGrammarReview: rest };
        }),
      reviewJlptGrammar: (key, right) =>
        set((s) => {
          if (!(key in s.jlptGrammarReview)) return {};
          const n = right ? s.jlptGrammarReview[key] + 1 : 0;
          if (n < JLPT_LEARNED) return { jlptGrammarReview: { ...s.jlptGrammarReview, [key]: n } };
          const { [key]: _, ...rest } = s.jlptGrammarReview;
          return { jlptGrammarReview: rest };
        }),
      esReview: {},
      addEsReview: (ids) => set((s) => ({ esReview: { ...s.esReview, ...Object.fromEntries(ids.filter((id) => !(id in s.esReview)).map((id) => [id, 0])) } })),
      removeEsReview: (id) =>
        set((s) => {
          const { [id]: _, ...rest } = s.esReview;
          return { esReview: rest };
        }),
      reviewEs: (id, right) =>
        set((s) => {
          if (!(id in s.esReview)) return {};
          const n = right ? s.esReview[id] + 1 : 0;
          if (n < JLPT_LEARNED) return { esReview: { ...s.esReview, [id]: n } };
          const { [id]: _, ...rest } = s.esReview;
          return { esReview: rest };
        }),
      esGrammarReview: {},
      addEsGrammarReview: (ids) => set((s) => ({ esGrammarReview: { ...s.esGrammarReview, ...Object.fromEntries(ids.filter((id) => !(id in s.esGrammarReview)).map((id) => [id, 0])) } })),
      removeEsGrammarReview: (id) =>
        set((s) => {
          const { [id]: _, ...rest } = s.esGrammarReview;
          return { esGrammarReview: rest };
        }),
      reviewEsGrammar: (id, right) =>
        set((s) => {
          if (!(id in s.esGrammarReview)) return {};
          const n = right ? s.esGrammarReview[id] + 1 : 0;
          if (n < JLPT_LEARNED) return { esGrammarReview: { ...s.esGrammarReview, [id]: n } };
          const { [id]: _, ...rest } = s.esGrammarReview;
          return { esGrammarReview: rest };
        }),
      seen: {},
      markSeen: (scope, ids) =>
        set((s) => {
          const old = (s.seen[scope] ?? []).filter((x) => !ids.includes(x));
          return { seen: { ...s.seen, [scope]: [...ids, ...old].slice(0, SEEN_LIMIT) } };
        }),
      setRound: (domain, date, index, record) =>
        set((s) => {
          const key = dayKey(domain, date);
          const day = { ...s.days[key], [index]: record };
          const update = { days: { ...s.days, [key]: day } };
          if (!justFinished(s.days[key]?.[index], record)) return update;
          // Coins for the round, and a bonus once all ten are played: today's, by its score (and more once all
          // four of today's are done); a past day's (the Archive), a small one.
          const won = record.status === 'won';
          const boss = isBossRound(date, index);
          const complete = summarizeDay(day).finished >= ROUNDS_PER_DAY && summarizeDay(s.days[key]).finished < ROUNDS_PER_DAY;
          let bonus = 0;
          if (complete && date === todayKey()) {
            bonus = dailyCompleteCoins(summarizeDay(day).score);
            const days = update.days;
            if (DAILY_DOMAINS.every((d) => summarizeDay(days[dayKey(d, date)]).complete)) bonus += DAILY_COMPLETE.allFour;
          } else if (complete) bonus = CATEGORY_BONUS;
          // Seeds (src/island/seeds.ts): today's rounds only; all ten of a category today, the Seed of the Day.
          let seeded = {};
          if (date === todayKey()) {
            const log = seedLogNow(s.seedLog);
            const sotd = complete && !log.sotd;
            // The Boss round (src/lib/difficulty.ts) won: its rare seed for sure.
            const ids = [...roundSeeds(s.specs[key]?.[index]?.type ?? '', won, record.score, boss ? () => 0 : Math.random), ...(sotd ? [seedOfTheDay().id] : [])];
            seeded = { ...withSeeds(s, ids), ...(sotd ? { seedLog: { ...log, sotd: true } } : {}) };
          }
          // The Boss round won: its coins twice over.
          const coins = roundCoins(won, record.score) * (boss && won ? 2 : 1);
          return { ...update, ...seeded, ...earn(s, coins + bonus, { count: { rounds: won ? 1 : 0, category: complete ? 1 : 0 } }) };
        }),
      saveSpecs: (domain, date, specs) => set((s) => ({ specs: { ...s.specs, [dayKey(domain, date)]: specs } })),
      recordFreePlay: (record) =>
        set((s) => ({
          ...earn(s, arcadeCoins({ won: record.status === 'won' }), { arcade: 'freeplay', count: { freeplay: record.status === 'won' ? 1 : 0 } }),
          freePlay: {
            played: s.freePlay.played + 1,
            won: s.freePlay.won + (record.status === 'won' ? 1 : 0),
            points: s.freePlay.points + record.score,
          },
        })),
      setBossDifficulty: (bossDifficulty) => set({ bossDifficulty }),
      recordBest: (key, score, result) =>
        set((s) => {
          const bests = { ...s.bests, [key]: Math.max(s.bests[key] ?? 0, score) };
          // A best kept mid-run: nothing paid, nothing counted (the run's end will).
          if ('save' in result) return { bests };
          const bonus = bestCounts(result) && score > 0 && score > (s.bests[key] ?? 0) ? ARCADE_BEST_BONUS : 0;
          // A JLPT level's endless game: 1 × 1.1^x for x right answers, up to STREAK_DAILY_CAP a day for all of them (isStreakKey).
          const streak = isStreakKey(key);
          const streakLeft = Math.max(0, STREAK_DAILY_CAP - (econToday(s.econ).streak ?? 0));
          const hot = payHot(s.hotGame, todayKey(), key, streak ? Math.min(streakLeft, streakCoins(score) + bonus) : arcadeCoins(result) + bonus);
          // The games to learn with pay, but don't count for the missions or the quests.
          const paid = earn(s, hot.amount, { arcade: key, ...(streak ? { uncapped: true } : {}), ...(isLearnKey(key) || !countsAsPlayed(result) ? {} : { count: { arcade: 1 } }) });
          // What it paid goes towards the day's 50,000.
          if (streak && paid.econ) paid.econ = { ...paid.econ, streak: (paid.econ.streak ?? 0) + hot.amount };
          // A game too soon after the last pays nothing, and doesn't count for the Hot Game either.
          return { bests, ...paid, ...(paid.coins !== undefined ? { hotGame: hot.book } : {}), ...(countsAsPlayed(result) ? cappedSeeds(s, isLearnKey(key) ? 'jlpt' : 'arcade') : {}) };
        }),
      payCleared: (key, answers, seconds) => {
        const s = get();
        const e = econToday(s.econ);
        const full = clearReward(answers, seconds);
        if (full <= 0) return 0;
        // Again today: only a token.
        const again = !!e.cleared?.includes(key);
        const amount = again ? clearRepeatReward(full) : full;
        const paid = earn(s, amount);
        set({ ...paid, econ: { ...paid.econ!, cleared: again ? (e.cleared ?? []) : [...(e.cleared ?? []), key] } });
        return amount;
      },
      recordWhosThat: (key, score, result) =>
        set((s) => {
          const bonus = bestCounts(result) && score > 0 && score > (s.whosThat[key] ?? 0) ? ARCADE_BEST_BONUS : 0;
          const hot = payHot(s.hotGame, todayKey(), `whos:${key}`, arcadeCoins(result) + bonus);
          // A run lost at once pays its token but counts for no quest or mission.
          const paid = earn(s, hot.amount, { arcade: `whos:${key}`, ...(countsAsPlayed(result) ? { count: { whos: 1 } } : {}) });
          return {
            ...(countsAsPlayed(result) ? cappedSeeds(s, 'arcade') : {}),
            whosThat: { ...s.whosThat, [key]: Math.max(s.whosThat[key] ?? 0, score) },
            ...paid,
            ...(paid.coins !== undefined ? { hotGame: hot.book } : {}),
          };
        }),
      setSpecialRound: (key, index, record) =>
        set((s) => {
          const update = { special: { ...s.special, [key]: { ...s.special[key], [index]: record } } };
          if (!justFinished(s.special[key]?.[index], record)) return update;
          const won = record.status === 'won';
          return { ...update, ...earn(s, roundCoins(won, record.score), { count: { special: won ? 1 : 0 } }) };
        }),
      recordBoss: (key, { won, score, time, flawless }) => {
        let pay: BossPay = { total: 0, lines: [] };
        set((s) => {
          const r = s.bosses[key] ?? EMPTY_BOSS_RECORD;
          // Every fight pays: a win by difficulty (plus the week's first win over this boss at this difficulty), a loss a token.
          const difficulty = (key.split(':')[1] ?? 'easy') as BossDifficulty;
          const week = bossWeekNow(s.bossWeek);
          // A win at a difficulty validates every one below it: each one never beaten counts as beaten now and pays
          // its own win (what it unlocks, a franchise pack, an awakening, comes with it), and each pays its first win
          // of the week if not yet taken. A difficulty beaten before pays no win again.
          const id = key.split(':')[0];
          const below = won ? DIFFICULTY_ORDER.slice(0, DIFFICULTY_ORDER.indexOf(difficulty)) : [];
          const fresh = below.filter((d) => (s.bosses[bossKey(id, d)]?.wins ?? 0) === 0);
          const weeklyKeys = won ? [...below.map((d) => bossKey(id, d)), key].filter((k) => !week.keys.includes(k)) : [];
          const weeklyOf = (d: BossDifficulty) => (weeklyKeys.includes(bossKey(id, d)) ? BOSS_WEEKLY[d] : 0);
          const lines: BossPay['lines'] = won
            ? [
                ...below.map((d) => ({ difficulty: d, win: fresh.includes(d) ? BOSS_WIN[d] : 0, weekly: weeklyOf(d) })).filter((l) => l.win + l.weekly > 0),
                { difficulty, win: BOSS_WIN[difficulty], weekly: weeklyOf(difficulty) },
              ]
            : [{ difficulty, win: BOSS_LOSS, weekly: 0, loss: true }];
          const total = lines.reduce((n, l) => n + l.win + l.weekly, 0);
          pay = { total, lines };
          const coins = earn(s, total, { count: { boss: won ? 1 : 0 } });
          const seeded = cappedSeeds(s, 'boss', bossSeeds(won, difficulty));
          const lower = Object.fromEntries(
            fresh.map((d) => {
              const k = bossKey(id, d);
              const x = s.bosses[k] ?? EMPTY_BOSS_RECORD;
              return [k, { ...x, plays: x.plays + 1, wins: x.wins + 1 }];
            }),
          );
          return {
            ...coins,
            ...seeded,
            bossWeek: weeklyKeys.length ? { ...week, keys: [...week.keys, ...weeklyKeys] } : week,
            bosses: {
              ...s.bosses,
              ...lower,
              [key]: {
                plays: r.plays + 1,
                wins: r.wins + (won ? 1 : 0),
                bestScore: Math.max(r.bestScore, score),
                bestTime: won ? Math.min(r.bestTime ?? Infinity, time) : r.bestTime,
                ...(won && flawless ? { flawlessAt: todayKey() } : r.flawlessAt ? { flawlessAt: r.flawlessAt } : {}),
              },
            },
          };
        });
        return pay;
      },
      toggleSound: () => set((s) => ({ sound: !s.sound })),
      setVolume: (kind, value) => set({ [kind]: Math.max(0, Math.min(kind === 'sfxVolume' ? 200 : 100, Math.round(value))) }),
      cycleTheme: () => set((s) => ({ theme: s.theme === 'system' ? 'light' : s.theme === 'light' ? 'dark' : 'system' })),
      resetAll: () =>
        set({ days: {}, specs: {}, freePlay: { played: 0, won: 0, points: 0 }, bosses: {}, whosThat: {}, bests: {}, rogueRun: null, special: {}, seen: {}, coins: 0, cards: {}, seeds: {}, seedsFound: {}, seedLog: undefined, island: undefined, islandItems: {}, econ: freshEconomy(todayKey()), bossWeek: { week: weekOf(todayKey()), keys: [] }, packsOpened: 0, missionBooks: booksNow(undefined), avatar: null, backdrop: null, pulledAt: {}, frames: [], frame: null, cosmetics: [], nameStyle: null, wrapper: null, title: null, casinoMeter: 0, capsuleTokens: 0, freeBalls: 0, chips: 0, chipCoins: 0, cardShop: { day: '', bought: [] }, scratch: { day: '', bought: {}, pending: null, best: 0 }, claw: undefined, freePacks: 0, shownPlush: null, doodle: {}, quests: undefined }),
    }),
    {
      name: 'omnidle-progress',
      version: 4,
      // v1 had a single mixed daily keyed by date; its rounds don't map onto per-category dailies.
      migrate: (persisted, version) => {
        const s = persisted as Partial<ProgressState>;
        if (version < 2) return { ...s, days: {}, specs: {}, sound: true } as ProgressState;
        // v3 added round snapshots; days played before it simply get one on next open.
        const specs = { ...(s.specs ?? {}) };
        const days = { ...(s.days ?? {}) };
        if (version < 4) {
          // v4 replaced the Credits mini-game with Cover Puzzle: regenerate days that contained it.
          for (const [key, list] of Object.entries(specs)) {
            if (list.some((r) => (r.type as string) === 'creator')) {
              delete specs[key];
              delete days[key];
            }
          }
        }
        return { ...s, specs, days } as ProgressState;
      },
    },
  ),
);
// The language flag the data modules read (src/lib/langNow.ts), kept in step with the setting.
setFrNow(useProgress.getState().nameLang === 'fr');
useProgress.subscribe((s) => setFrNow(s.nameLang === 'fr'));

// The player's own JLPT words, known to the JLPT data as they are now and whenever they change.
setCustomWords(useProgress.getState().jlptCustom);

// ── The trade lock (tradeLock above) ─────────────────────────────────────
export type RotationSlot = 'avatar' | 'backdrop';
/** When the next card comes: never, after some wins, once a win's clip has played, each time Omnidle is opened. */
export type RotationWhen = 'off' | 'win' | 'clip' | 'visit';
export interface RotationPlan {
  /** The cards taking turns (the ones no longer owned are skipped). */
  cards: string[];
  /** The first of `whens` ('off' when none): what older saves and code read. */
  when: RotationWhen;
  /**
   * Every moment the next card comes, together (a player's ask, Discord ticket "Personnalisation": after every win
   * and each time Omnidle opens, say). Missing in older saves: `when` alone.
   */
  whens?: Exclude<RotationWhen, 'off'>[];
  /** In the list's order, or at random. */
  order: 'order' | 'random';
  /** With `when: 'win'`: how many wins between two changes. */
  every: number;
}
export interface Rotation {
  avatar: RotationPlan;
  backdrop: RotationPlan;
  /** Both at random: the icon and the background change together, to the same card (a player's ask, Discord ticket "Personalisation"). */
  sync?: boolean;
}
const NO_PLAN: RotationPlan = { cards: [], when: 'off', order: 'order', every: 1 };
export const rotationOf = (s: { rotation?: Rotation }): Rotation => ({
  avatar: { ...NO_PLAN, ...s.rotation?.avatar },
  backdrop: { ...NO_PLAN, ...s.rotation?.backdrop },
  sync: !!s.rotation?.sync,
});
/** Every moment a slot's next card comes (none: it stays as it is). */
export const whensOf = (p: RotationPlan): Exclude<RotationWhen, 'off'>[] => p.whens ?? (p.when === 'off' ? [] : [p.when]);
/** The icon and the background turn together: switched on, and both at random. */
export const rotationSynced = (r: Rotation) => !!r.sync && r.avatar.order === 'random' && r.backdrop.order === 'random';
/** A card upgraded into another: the new one takes its place in the turns. */
const renameInRotation = (r: Rotation, id: string, into: string): Rotation => {
  const ren = (p: RotationPlan) => ({ ...p, cards: [...new Set(p.cards.map((c) => (c === id ? into : c)))] });
  return { avatar: ren({ ...NO_PLAN, ...r.avatar }), backdrop: ren({ ...NO_PLAN, ...r.backdrop }), sync: !!r.sync };
};

export interface TradeLock {
  cards: Record<string, number>;
  coins: number;
}
const flagOf = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
/** An account is signed in on this device (src/cloud/state.ts SIGNED_IN_FLAG, kept here so the store stays light). */
const accountHere = () => flagOf('omnidle:cloud') === '1';
/** Copies of a card the player can trade: those not earned before their account was linked. */
export const tradableCopies = (s: Pick<ProgressState, 'cards' | 'tradeLock'>, id: string) => Math.max(0, (s.cards[id] ?? 0) - (s.tradeLock?.cards[id] ?? 0));
/** DleCoins the player can trade. */
export const tradableCoins = (s: Pick<ProgressState, 'coins' | 'tradeLock'>) => Math.max(0, (s.coins ?? 0) - (s.tradeLock?.coins ?? 0));
/** How many copies and coins are locked (only what the player still has). */
export function lockedCount(s: Pick<ProgressState, 'cards' | 'coins' | 'tradeLock'>) {
  let cards = 0;
  for (const [id, n] of Object.entries(s.tradeLock?.cards ?? {})) cards += Math.min(n, s.cards[id] ?? 0);
  return { cards, coins: Math.min(s.tradeLock?.coins ?? 0, s.coins ?? 0) };
}
// First time: a save that never had an account on this device is locked whole; one that did starts free.
if (!useProgress.getState().tradeLock) {
  const s = useProgress.getState();
  const linked = accountHere() || !!flagOf('omnidle:cloud:linked');
  useProgress.setState({ tradeLock: linked ? { cards: {}, coins: 0 } : { cards: { ...s.cards }, coins: s.coins ?? 0 } });
}
// Then: what comes in with no account signed in is locked; what goes out leaves the lock no bigger than what's left.
useProgress.subscribe((s, before) => {
  if (s.cards === before.cards && s.coins === before.coins) return;
  const lock = s.tradeLock ?? { cards: {}, coins: 0 };
  const away = !accountHere();
  const cards = { ...lock.cards };
  let changed = false;
  for (const id of new Set([...Object.keys(s.cards), ...Object.keys(before.cards), ...Object.keys(cards)])) {
    const now = s.cards[id] ?? 0;
    const was = before.cards[id] ?? 0;
    let n = cards[id] ?? 0;
    if (away && now > was) n += now - was;
    n = Math.min(n, now);
    if (n !== (cards[id] ?? 0)) {
      changed = true;
      if (n > 0) cards[id] = n;
      else delete cards[id];
    }
  }
  let coins = lock.coins;
  if (away && s.coins > before.coins) coins += s.coins - before.coins;
  coins = Math.max(0, Math.min(coins, s.coins ?? 0));
  if (coins !== lock.coins) changed = true;
  if (changed) useProgress.setState({ tradeLock: { cards, coins } });
});
useProgress.subscribe((s, before) => s.jlptCustom !== before.jlptCustom && setCustomWords(s.jlptCustom));

/** Set while the cloud puts a save in place (src/cloud/engine.ts): its coins coming or going aren't earned or spent here. */
export const coinWatch = { paused: false };
// The most ever held, and all that was spent: kept from every change of the balance (titles).
useProgress.subscribe((s, before) => {
  if (s.coins === before.coins && s.coinPeak === before.coinPeak) return;
  const peak = Math.max(s.coinPeak ?? 0, s.coins ?? 0);
  const spent = !coinWatch.paused && s.coins < before.coins ? (s.coinsSpent ?? 0) + (before.coins - s.coins) : (s.coinsSpent ?? 0);
  if (peak !== (s.coinPeak ?? 0) || spent !== (s.coinsSpent ?? 0)) useProgress.setState({ coinPeak: peak, coinsSpent: spent });
});
// A save from before these counters: its balance is the peak so far.
if ((useProgress.getState().coinPeak ?? 0) < useProgress.getState().coins) useProgress.setState({ coinPeak: useProgress.getState().coins });

/** The four category dailies (as in src/data DOMAINS, kept here so the store stays light). */
export const DAILY_DOMAINS: Domain[] = ['games', 'anime', 'cinema', 'music'];

export interface DaySummary {
  finished: number;
  won: number;
  score: number;
  complete: boolean;
}

export function summarizeDay(rounds: DayRounds | undefined): DaySummary {
  const done = Object.values(rounds ?? {}).filter((r) => r.status !== 'playing');
  return {
    finished: done.length,
    won: done.filter((r) => r.status === 'won').length,
    score: done.reduce((sum, r) => sum + r.score, 0),
    complete: done.length >= ROUNDS_PER_DAY,
  };
}

/**
 * Consecutive completed days ending today (or yesterday, if today is still in progress).
 * With a domain: that category's daily. Without: any category completed counts for the day.
 */
export function computeStreak(days: ProgressState['days'], domain?: Domain): { current: number; best: number } {
  const completeOn = (date: string) =>
    domain
      ? summarizeDay(days[dayKey(domain, date)]).complete
      : Object.keys(days).some((k) => k.endsWith(`:${date}`) && summarizeDay(days[k]).complete);

  let cursor = todayKey();
  if (!completeOn(cursor)) cursor = addDays(cursor, -1);
  let current = 0;
  while (completeOn(cursor)) {
    current++;
    cursor = addDays(cursor, -1);
  }

  const dates = [...new Set(Object.keys(days).map((k) => k.split(':')[1]))].filter(completeOn).sort();
  let best = 0;
  let run = 0;
  let prev = '';
  for (const d of dates) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return { current, best: Math.max(best, current) };
}

/**
 * Consecutive Specialist dailies completed (all `rounds` rounds played) for one universe, ending
 * today or yesterday.
 */
export function specialStreak(special: ProgressState['special'], universe: string, rounds: number): number {
  const done = (date: string) => Object.values(special[`${universe}:${date}`] ?? {}).filter((r) => r.status !== 'playing').length >= rounds;
  let cursor = todayKey();
  if (!done(cursor)) cursor = addDays(cursor, -1);
  let n = 0;
  while (done(cursor)) {
    n++;
    cursor = addDays(cursor, -1);
  }
  return n;
}

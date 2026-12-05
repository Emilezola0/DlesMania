import { useEffect, useMemo, useState } from 'react';
import { codeExpired, codeId, giftFor, normalizeCode } from '../gacha/codes';
import { Link } from 'react-router-dom';
import { Coins, DleCoin } from '../components/DleCoin';
import { COLLECTIBLE, RARITIES, RARITY_INFO, RARITY_LIGHT, SETS, type Card, type Rarity } from '../gacha/cards';
import { CLEAR_PER_ANSWER, HOT_BONUS, HOT_PLAYS, hotNow, EXPEDITION_BOSS_MAX, EXPEDITION_CAP, EXPEDITION_ROOM_MAX, ARCADE_BEST_BONUS, ARCADE_CAP, ARCADE_LOSS, ARCADE_RUN_MAX, ARCADE_SET_MAX, ARCADE_WIN, BOSS_LOSS, BOSS_WEEKLY, BOSS_WIN, CATEGORY_BONUS, DAILY_COMPLETE, ROUND, LONG_MISSIONS, longMissionsFor, MISSIONS, missionsFor, type Period, clampOmniPity, OMNI_PITY, STREAK_DAILY_CAP } from '../gacha/economy';
import { ELEMENT_GRADE, ELEMENT_SWITCH_COST, GRADE_REWARD_SHARE, gradeReward, RESALE_BONUS } from '../gacha/grades';
import { addDays, todayKey } from '../lib/date';
import { celebrate } from '../lib/fx';
import { PackArt } from '../gacha/PackArt';
import { BulkOpening } from '../gacha/BulkOpening';
import { PackOpening } from '../gacha/PackOpening';
import { BOOST, GOLDEN, PACK_SIZE, PITY_MAX, PITY_STEP, TOP_CAP, bossBest, clampGolden, clampPity, goldenNext, lastCardOdds, oddsWith, packsFor, pityLuck, pullPacks, type CosmicEvent, type Pack } from '../gacha/packs';
import { sfx } from '../lib/sfx';
import { SIGNED_IN_FLAG, useCloud } from '../cloud/state';
import { booksNow, bossWeekNow, econToday, useProgress } from '../store/progress';
import { Quests } from '../gacha/Quests';
import { tr, useT } from '../lib/i18n';

const PACKS = packsFor(SETS);
const DIFF_NAME = { easy: 'Easy', medium: 'Medium', hard: 'Hard', hell: 'Hell' } as const;
/**
 * Packs opened at once (the owner's call): Max goes up to MAX_OPEN, with its show (src/gacha/PackOpening.tsx,
 * HUGE_OPENING); typed by hand in the field (or + after it), up to TYPED_OPEN, the haul without a show
 * (src/gacha/BulkOpening.tsx). firestore.rules (luck/{uid}) takes an opening of up to TYPED_OPEN: raise both together.
 */
const MAX_OPEN = 1000;
const TYPED_OPEN = 100_000;

/** Days until a period's missions change: next Monday, or the 1st of next month. */
function daysLeft(p: Period): number {
  const today = todayKey();
  let d = 1;
  while (d < 32) {
    const next = addDays(today, d);
    if (p === 'week' ? new Date(`${next}T12:00:00Z`).getUTCDay() === 1 : next.slice(0, 7) !== today.slice(0, 7)) return d;
    d++;
  }
  return d;
}

/** A percentage, as many decimals as it needs to show anything ("0.010%"). */
const pct = (x: number) => `${x >= 10 ? x.toFixed(0) : x >= 1 ? x.toFixed(1) : x >= 0.1 ? x.toFixed(2) : x.toFixed(3)}%`;

/**
 * A rarity's chances: per card, and of at least one in a pack — four cards on the odds, the last
 * one at least rare (see lastCardOdds).
 */
function chances(odds: Record<Rarity, number>, r: Rarity) {
  const p = odds[r] / 100;
  const last = lastCardOdds(odds)[r] / 100;
  const pack = 1 - Math.pow(1 - p, PACK_SIZE - 1) * (1 - last);
  return { card: odds[r], pack: pack * 100 };
}

/** The chance a golden pack holds at least one card of this rarity or better ('mythic' or 'omni'). */
function goldenTop(r: 'mythic' | 'omni'): number {
  const p = (o: { mythic: number; omni: number }) => (r === 'omni' ? o.omni : o.mythic + o.omni) / 100;
  return 1 - (1 - p(GOLDEN.last)) * Math.pow(1 - p(GOLDEN.others), GOLDEN.slots - 1);
}

/** The golden pack's counter: the packs opened since the last golden one, filling up to the next. */
function GoldenMeter({ golden, compact }: { golden: number; compact?: boolean }) {
  const ready = goldenNext(golden);
  // Packs opened since the last golden one, out of the packs it takes: the next one after them is golden.
  const need = GOLDEN.packs - 1;
  const left = need - golden + 1;
  const text = ready ? tr('Your next pack is GOLDEN!', 'Ton prochain paquet est DORÉ !') : tr(`Golden pack in ${left} pack${left === 1 ? '' : 's'}`, `Paquet doré dans ${left} paquet${left === 1 ? '' : 's'}`);
  if (compact)
    return (
      <p className={`text-xs font-semibold ${ready ? 'golden-text' : 'text-ink-faint'}`} title={`Every ${GOLDEN.packs}th pack is golden: ${GOLDEN.slots} cards Legendary or better, the last one sometimes Mythic.`}>
        🌟 {text}
      </p>
    );
  return (
    <div className={`page flex items-center gap-3 rounded-md px-3 py-2 ${ready ? 'golden-ready' : ''}`}>
      <span className="text-xl" aria-hidden>
        🌟
      </span>
      <div className="min-w-0 flex-1">
        <p className={`text-sm font-bold ${ready ? 'golden-text' : ''}`}>{text}</p>
        <div className="mt-1 h-2 overflow-hidden rounded-full bg-tile" role="progressbar" aria-valuemin={0} aria-valuemax={need} aria-valuenow={golden} aria-label="Golden pack">
          <div className="golden-fill h-full rounded-full transition-[width]" style={{ width: `${(golden / need) * 100}%` }} />
        </div>
      </div>
      <span className="font-display text-sm font-bold tabular-nums text-ink-soft">
        {golden}/{need}
      </span>
    </div>
  );
}

/**
 * Every rarity's odds: a plain pack, and a franchise pack once its guardian falls on Medium, Hard or Hell —
 * with the player's luck as it is now (it goes up with every pack without a Legendary, back to ×1 after one).
 */
function DropRates({ pity, golden }: { pity: number; golden: number }) {
  const luck = pityLuck(pity);
  const columns = [
    { label: 'Any pack', boost: 1 },
    { label: 'Guardian beaten on Medium', boost: BOOST.medium },
    { label: 'Guardian beaten on Hard', boost: BOOST.hard },
    { label: 'Guardian beaten on Hell', boost: BOOST.hell },
  ].map((c) => ({ ...c, odds: oddsWith(c.boost, luck) }));
  return (
    <section className="space-y-3">
      <h2 className="font-display text-lg font-bold">{tr('Drop rates', 'Taux d’obtention')}</h2>
      <p className="text-sm text-ink-soft">
        Each pack has {PACK_SIZE} different cards; the last is always Rare or better. Once a card&apos;s rarity is drawn, every franchise of the pack has the same chance, however many cards it has. A franchise pack&apos;s odds go up once you&apos;ve beaten its guardian on Medium (×
        {BOOST.medium} Epic), Hard (×{BOOST.hard}) or Hell (×{BOOST.hell} Epic; Rare and Legendary up by half as much, Mythic and Omni by a quarter). And every pack opened without a Legendary or better raises the odds of a Legendary by {Math.round(PITY_STEP * 100)}% (up to ×{PITY_MAX}) until one drops — then they go back to normal. And every pack without an Omni raises the Omni odds by {Math.round(OMNI_PITY.step * 100)}% (up to ×{OMNI_PITY.max}): only an Omni sets them back. Whatever stacks up, a card is never more than {TOP_CAP.legendary}% Legendary, {TOP_CAP.mythic}% Mythic or {TOP_CAP.omni}% Omni.
      </p>
      <p className="text-sm text-ink-soft">
        🌟 <strong className="text-ink">Golden pack:</strong> every {GOLDEN.packs}th pack you open (any pack) comes golden — {golden} of {GOLDEN.packs - 1} packs since the last one. Its last {GOLDEN.slots} cards are Legendary or better: the very last one is Mythic {GOLDEN.last.mythic}% of the time and Omni {GOLDEN.last.omni}%, the {GOLDEN.slots - 1} before it Legendary with a {GOLDEN.others.mythic}% chance of Mythic and {GOLDEN.others.omni}% of Omni each. That's a Mythic or better in {Math.round(goldenTop('mythic') * 100)}% of golden packs, an Omni in {Math.round(goldenTop('omni') * 100)}%.
      </p>
      <p className={`rounded-md px-3 py-2 text-sm ${luck > 1 ? 'bg-ochre/15 text-ink' : 'bg-tile text-ink-soft'}`}>
        ✨ With your luck now: <strong>×{luck.toFixed(2)}</strong>
        {pity > 0 ? ` (${pity} pack${pity === 1 ? '' : 's'} without a Legendary or better)` : ' (it rises with every pack without a Legendary or better)'}. The table follows it: the top number is the chance for each card, the one under it the chance of at least one in a pack of {PACK_SIZE}.
      </p>
      <div className="page overflow-x-auto rounded-md">
        <table className="w-full min-w-[30rem] text-sm">
          <thead>
            <tr className="border-b border-rule text-left font-display text-xs uppercase tracking-wider text-ink-faint">
              <th className="px-3 py-2">Rarity</th>
              {columns.map((c) => (
                <th key={c.label} className="px-3 py-2 text-right">
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {RARITIES.map((r) => (
              <tr key={r} className="border-b border-rule/60 last:border-0">
                <td className="px-3 py-2 font-semibold">
                  <span style={{ color: RARITY_LIGHT[r] }}>{RARITY_INFO[r].gem}</span> {RARITY_INFO[r].name}
                </td>
                {columns.map((c) => {
                  const x = chances(c.odds, r);
                  return (
                    <td key={c.label} className="px-3 py-2 text-right tabular-nums">
                      <span className="block font-semibold text-ink">
                        {pct(x.card)} <span className="text-xs font-normal text-ink-faint">/ card</span>
                      </span>
                      {r !== 'common' && (
                        <span className="block text-xs text-ink-soft">
                          {pct(x.pack)} <span className="text-ink-faint">/ pack</span>
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-ink-faint">
        {RARITIES.map((r) => `${RARITY_INFO[r].name}: ${COLLECTIBLE.filter((c) => c.rarity === r).length}`).join(' · ')} cards in all — when a pack has none of a rarity left to give, the
        card drops to the rarity below.
      </p>
    </section>
  );
}

/** One mission: its goal, a progress bar, and its claim. */
function Mission({ m, n, done, onClaim }: { m: { icon: string; text: string; need: number; reward: number }; n: number; done: boolean; onClaim: () => void }) {
  const got = Math.min(m.need, n);
  const ready = !done && got >= m.need;
  return (
    <div className={`page flex flex-col gap-2 rounded-md p-3 ${done ? 'opacity-60' : ''} ${ready ? 'ring-2 ring-hit' : ''}`}>
      <p className="font-semibold">
        {m.icon} {m.text}
      </p>
      <div className="h-2 overflow-hidden rounded-full bg-tile">
        <div className="h-full bg-hit transition-[width]" style={{ width: `${(got / m.need) * 100}%` }} />
      </div>
      <div className="flex items-center justify-between text-sm">
        <span className="text-ink-soft">
          {got}/{m.need}
        </span>
        {done ? (
          <span className="font-semibold text-hit">{tr('✓ Claimed', '✓ Récupérée')}</span>
        ) : (
          <button type="button" disabled={!ready} onClick={onClaim} className="btn-accent rounded-md px-3 py-1 text-sm font-bold disabled:opacity-40">
            Claim <Coins n={m.reward} />
          </button>
        )}
      </div>
    </div>
  );
}

/** A box for gift codes: each pays once per account (a daily one once a day), checked with the database. */
function RedeemCode() {
  const redeem = useProgress((s) => s.redeemCode);
  const { email, status } = useCloud();
  const signedIn = !!email && status !== 'signedOut';
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const no = (text: string) => (sfx.wrong(), setMsg({ ok: false, text }));
  // The commune joined today or yesterday: settled again (comrades who joined since move the average), and shown.
  const [pot, setPot] = useState<{ day: string; members: number; average: number } | null>(null);
  const communeDay = useProgress((s) => s.commune?.day);
  useEffect(() => {
    if (!signedIn || !communeDay) return;
    let live = true;
    void import('../cloud/commune').then((m) => m.settleCommune()).then((p) => live && setPot(p));
    return () => {
      live = false;
    };
  }, [signedIn, communeDay]);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const c = normalizeCode(code);
    if (!c || busy) return;
    const gift = giftFor(c);
    if (!gift) return no("That code doesn't exist (yet).");
    const day = todayKey();
    if (codeExpired(gift, day)) return no(gift.until ? 'That code has expired.' : 'That code was for one day only — it has expired.');
    if (!signedIn) return no('Gift codes need an account, so each one is redeemed once: sign in first (Account).');
    const usedMsg = gift.daily ? 'Already redeemed today — it works again tomorrow.' : 'You already redeemed this code.';
    if ((useProgress.getState().redeemed ?? []).includes(gift.daily ? `${c}@${day}` : c)) return no(usedMsg);
    setBusy(true);
    try {
      if (gift.commune) {
        // Its pot is its claim: one place in it per account and day (src/cloud/commune.ts).
        const commune = await import('../cloud/commune');
        const balance = Math.min(commune.COMMUNE_CAP, (useProgress.getState().coins ?? 0) * 2);
        const joined = await commune.joinCommune(day, balance);
        if (joined === 'done') return no(usedMsg);
        if (joined === 'refused') return no("Your device's date doesn't match today's: set it right to redeem this code.");
        useProgress.getState().joinCommune(c, day, balance);
        const pot = await commune.settleCommune();
        sfx.streak();
        celebrate();
        setPot(pot);
        setMsg({
          ok: true,
          text:
            pot && pot.members > 1
              ? `☭ Doubled to ${balance} DleCoins — then shared: ${pot.members} comrades today, everyone now has ${pot.average}.`
              : `☭ Doubled: ${balance} DleCoins! You're today's first comrade — whoever joins today shares the average with you.`,
        });
        setCode('');
        return;
      }
      const claimed = await import('../cloud/rewards').then((m) => m.claimCode(codeId(c), gift.daily ? day : null));
      if (claimed === 'used') return no(usedMsg);
      if (claimed === 'refused') return no("Your device's date doesn't match today's: set it right to redeem this code.");
      const r = redeem(c);
      if (!r.ok) return no(usedMsg);
      sfx.streak();
      celebrate();
      setMsg({ ok: true, text: `+${r.coins} DleCoins! ${r.note}` });
      setCode('');
    } catch {
      no('No connection: try again once you are online.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="space-y-3">
      <h2 className="font-display text-lg font-bold">{tr('🎁 Gift codes', '🎁 Codes cadeaux')}</h2>
      <form onSubmit={submit} className="page flex flex-wrap items-center gap-2 rounded-md p-3">
        <input
          value={code}
          onChange={(e) => (setCode(e.target.value), setMsg(null))}
          placeholder={tr('Enter a code', 'Entre un code')}
          aria-label={tr('Gift code', 'Code cadeau')}
          autoComplete="off"
          spellCheck={false}
          className="min-w-0 flex-1 rounded-md border border-rule-strong bg-card px-3 py-2 font-display font-bold uppercase tracking-widest placeholder:font-sans placeholder:font-normal placeholder:normal-case placeholder:tracking-normal"
        />
        <button type="submit" disabled={!code.trim() || busy} className="btn-accent rounded-md px-4 py-2 font-display font-bold disabled:opacity-40">
          {busy ? '…' : tr('Redeem', 'Utiliser')}
        </button>
        {msg && <p className={`w-full text-sm font-semibold ${msg.ok ? 'animate-pop text-hit' : 'text-coral'}`}>{msg.text}</p>}
        {pot && !msg && (
          <p className="w-full text-sm text-ink-soft">
            ☭ Commune of {pot.day === todayKey() ? 'today' : 'yesterday'}: {pot.members} {pot.members === 1 ? 'comrade' : 'comrades'}, everyone at {pot.average} DleCoins.
          </p>
        )}
      </form>
    </section>
  );
}

/** /shop */
export default function Shop() {
  const t = useT();
  const coins = useProgress((s) => s.coins);
  const hotGame = useProgress((s) => s.hotGame);
  const owned = useProgress((s) => s.cards);
  const bosses = useProgress((s) => s.bosses);
  const econ = econToday(useProgress((s) => s.econ));
  const bossWeek = bossWeekNow(useProgress((s) => s.bossWeek));
  const openPack = useProgress((s) => s.openPack);
  const freePacks = useProgress((s) => s.freePacks ?? 0);
  const useFreePack = useProgress((s) => s.useFreePack);
  const pity = useProgress((s) => clampPity(s.pity));
  const golden = useProgress((s) => clampGolden(s.golden));
  const omniPity = useProgress((s) => clampOmniPity(s.omniPity));
  const claim = useProgress((s) => s.claimMission);
  const claimLong = useProgress((s) => s.claimLongMission);
  const books = booksNow(useProgress((s) => s.missionBooks));
  const [opening, setOpening] = useState<{ pack: Pack; times: number; cards: Card[]; events: CosmicEvent[]; fresh: Set<string>; golden: boolean; key: number } | null>(null);
  const missions = missionsFor(econ.date);
  const collected = useMemo(() => COLLECTIBLE.filter((c) => owned[c.id]).length, [owned]);

  const boostOf = (p: Pack) => (p.boss ? bossBest(bosses, p.boss) : null);
  /** Signed in: the opening goes into the player's luck report (src/cloud/luck.ts), quietly. */
  const logLuck = (pull: ReturnType<typeof pullPacks>, n: number) => {
    let on = false;
    try {
      on = localStorage.getItem(SIGNED_IN_FLAG) === '1';
    } catch {
      // No storage: no account here.
    }
    if (on) void import('../cloud/luck').then((m) => m.logPacks(n, pull.top, pull.expected)).catch(() => undefined);
  };
  /** `free`: a free pack (won at the claw) pays for it. */
  const buy = (p: Pack, free = false) => {
    const best = boostOf(p);
    if (p.boss && !p.open && !best) return;
    if (free && (useProgress.getState().freePacks ?? 0) <= 0) return sfx.wrong();
    const pull = pullPacks(p, 1, best ? BOOST[best] : 1, pity, golden, omniPity);
    const cards = pull.packs[0];
    const fresh = new Set(cards.filter((c) => !owned[c.id]).map((c) => c.id));
    if (!openPack(free ? 0 : p.cost, cards.map((c) => c.id), 1, pull.pity, pull.golden, pull.omniPity)) return sfx.wrong();
    if (free) useFreePack();
    logLuck(pull, 1);
    sfx.click();
    setOpening({ pack: p, times: 1, cards, events: pull.events, fresh, golden: pull.goldenAt.length > 0, key: Date.now() });
  };
  /** Several packs at once (as many as the player picks, up to MAX_OPEN): all their cards in one opening, the rarest last. */
  const buyMany = (p: Pack, MANY: number) => {
    const best = boostOf(p);
    if (p.boss && !p.open && !best) return;
    // One pack after another, each with the luck the ones before it left.
    const pull = pullPacks(p, MANY, best ? BOOST[best] : 1, pity, golden, omniPity);
    const cards = pull.packs
      .flat()
      .sort((a, b) => RARITY_INFO[a.rarity].rank - RARITY_INFO[b.rarity].rank);
    const fresh = new Set(cards.filter((c) => !owned[c.id]).map((c) => c.id));
    if (!openPack(p.cost * MANY, cards.map((c) => c.id), MANY, pull.pity, pull.golden, pull.omniPity)) return sfx.wrong();
    logLuck(pull, MANY);
    sfx.click();
    // One of them golden: the whole opening wears gold.
    setOpening({ pack: p, times: MANY, cards, events: pull.events, fresh, golden: pull.goldenAt.length > 0, key: Date.now() });
  };

  /** Packs picked to open at once, by pack. */
  const [counts, setCounts] = useState<Record<string, number>>({});
  const setCount = (p: Pack, n: number) => setCounts((c) => ({ ...c, [p.id]: Math.max(1, Math.min(TYPED_OPEN, Math.floor(n) || 1)) }));

  const general = PACKS.filter((p) => !p.boss);
  const franchise = PACKS.filter((p) => p.boss);
  // A pack's tile, drawn in place (called, not a component: one defined in here was a new kind of component on
  // every render, so each click rebuilt every tile — the page shrank for an instant and scrolled back up).
  const packTile = (p: Pack) => {
    const best = boostOf(p);
    const locked = !!p.boss && !p.open && !best;
    const afford = coins >= p.cost;
    const set = p.boss ? SETS.find((s) => s.id === p.boss) : undefined;
    // How many the coins allow (Max: up to MAX_OPEN; typed: up to TYPED_OPEN), and how many are picked (kept in the page).
    const canType = Math.max(1, Math.min(TYPED_OPEN, Math.floor(coins / p.cost)));
    const canOpen = Math.min(MAX_OPEN, canType);
    const n = Math.min(counts[p.id] ?? 1, canType);
    return (
      <div key={p.id} className={`page flex flex-col gap-2 rounded-md p-3 ${locked ? 'opacity-70' : ''}`}>
        <div className={locked ? 'grayscale' : ''}>
          <PackArt pack={p} golden={!locked && goldenNext(golden)} />
        </div>
        <p className="font-display text-sm font-bold leading-tight">{p.name}</p>
        <p className="text-xs text-ink-soft">{p.blurb}</p>
        {best && best !== 'easy' && (
          <p className="text-xs font-semibold text-hit" title={`Epic ×${BOOST[best]}, legendary ×${BOOST[best]}`}>
            ⚡ {DIFF_NAME[best]} beaten: rarer cards ×{BOOST[best]}
          </p>
        )}
        {locked ? (
          <Link to={`/boss/${p.boss}`} className="btn-paper mt-auto rounded-md px-3 py-2 text-center text-xs font-bold">
            🔒 Beat {set?.guardian.name ?? 'the boss'} to unlock
          </Link>
        ) : (
          <div className="mt-auto flex flex-col gap-1.5">
            {freePacks > 0 && (
              <button type="button" onClick={() => buy(p, true)} className="rounded-md border border-coral/60 bg-coral/15 px-3 py-2 font-display text-sm font-bold hover:bg-coral/25">
                🎁 Open free ({freePacks})
              </button>
            )}
            {/* How many to open at once: as many as the coins allow, up to MAX_OPEN with Max, TYPED_OPEN typed. */}
            {canOpen > 1 && (
              <div className="flex items-center justify-center gap-1" aria-label={`How many ${p.name} to open`}>
                <button type="button" disabled={n <= 1} onClick={() => setCount(p, n - 1)} className="grid size-7 place-items-center rounded-md border border-rule-strong font-bold hover:border-ink disabled:opacity-40" aria-label="One fewer pack">
                  −
                </button>
                <input
                  type="number"
                  min={1}
                  max={canType}
                  value={n}
                  onChange={(e) => setCount(p, Number(e.target.value))}
                  className="w-20 rounded-md border border-rule-strong bg-paper px-1 py-1 text-center text-sm tabular-nums"
                  aria-label="Packs to open"
                />
                <button type="button" disabled={n >= canType} onClick={() => setCount(p, n + 1)} className="grid size-7 place-items-center rounded-md border border-rule-strong font-bold hover:border-ink disabled:opacity-40" aria-label="One more pack">
                  +
                </button>
                <button type="button" disabled={n === canOpen} onClick={() => setCount(p, canOpen)} className="rounded-md border border-rule-strong px-1.5 py-1 text-xs font-semibold hover:border-ink disabled:opacity-40">
                  Max
                </button>
              </div>
            )}
            <button type="button" disabled={!afford} onClick={() => (n > 1 ? buyMany(p, n) : buy(p))} className="btn-accent rounded-md px-3 py-2 font-display text-sm font-bold disabled:opacity-40">
              Open{n > 1 ? ` ×${n.toLocaleString()}` : ''} · <Coins n={p.cost * n} />
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link to="/games" className="font-display text-sm font-semibold tracking-wider text-ink-soft hover:text-ink">
            {t('← Games', '← Jeux')}
          </Link>
          <h1 className="text-5xl font-bold">{t('Card Shop', 'Boutique de cartes')}</h1>
          <p className="max-w-xl text-ink-soft">
            {t(
              `Play to earn DleCoins, then open packs of cards from every franchise. ${collected} of ${COLLECTIBLE.length} collected —`,
              `Joue pour gagner des DleCoins, puis ouvre des paquets de cartes de chaque franchise. ${collected} sur ${COLLECTIBLE.length} collectionnées —`,
            )}{' '}
            <Link to="/album" className="font-semibold text-accent underline-offset-2 hover:underline">
              {t('see your album', 'vois ton album')}
            </Link>
            .
          </p>
        </div>
        <div className="page rounded-md px-5 py-3 text-right">
          <p className="font-display text-xs uppercase tracking-[0.3em] text-ink-faint">{t('Your DleCoins', 'Tes DleCoins')}</p>
          <Coins n={coins} className="text-4xl" />
          <p className="text-xs text-ink-soft">+{econ.earned} {t('today', 'aujourd’hui')}</p>
          {/* Luck: the packs since the last Legendary or better raise their odds. */}
          <p
            className={`mt-1 text-xs font-semibold ${pity > 0 ? 'text-ochre' : 'text-ink-faint'}`}
            title={`Every pack without a Legendary or better: +${Math.round(PITY_STEP * 100)}% to Legendary odds, up to ×${PITY_MAX}. Back to ×1 when one drops.`}
          >
            ✨ {t('Luck', 'Chance')} ×{pityLuck(pity).toFixed(2)}{pity > 0 ? t(` · ${pity} pack${pity === 1 ? '' : 's'} without a Legendary`, ` · ${pity} paquet${pity === 1 ? '' : 's'} sans Légendaire`) : ''}
          </p>
          <GoldenMeter golden={golden} compact />
        </div>
      </div>

      <Quests />

      <section className="space-y-3">
        <h2 className="font-display text-lg font-bold">{t('Today’s missions', 'Missions du jour')}</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {missions.map((k) => (
            <Mission key={k} m={MISSIONS[k]} n={econ.counters[k] ?? 0} done={econ.claimed.includes(k)} onClaim={() => (sfx.streak(), claim(k))} />
          ))}
        </div>
      </section>

      {(['week', 'month'] as const).map((p) => {
        const book = books[p];
        const left = daysLeft(p);
        return (
          <section key={p} className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display text-lg font-bold">{p === 'week' ? t('This week’s missions', 'Missions de la semaine') : t('This month’s missions', 'Missions du mois')}</h2>
              <span className="text-sm text-ink-soft">
                {t(`New ones in ${left} day${left === 1 ? '' : 's'}`, `De nouvelles dans ${left} jour${left === 1 ? '' : 's'}`)}
              </span>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              {longMissionsFor(p, book.period).map((k) => (
                <Mission
                  key={k}
                  m={LONG_MISSIONS[p][k]}
                  n={book.counters[k] ?? 0}
                  done={book.claimed.includes(k)}
                  onClaim={() => (sfx.victory(), celebrate(), claimLong(p, k))}
                />
              ))}
            </div>
          </section>
        );
      })}

      <RedeemCode />

      <section className="space-y-3">
        <h2 className="font-display text-lg font-bold">{t('Packs', 'Paquets')}</h2>
        <GoldenMeter golden={golden} />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {general.map((p) => (
            packTile(p)
          ))}
        </div>
        <h3 className="pt-2 font-display font-bold">{t('Franchise packs', 'Paquets de franchise')}</h3>
        <p className="text-sm text-ink-soft">{t('Beat a franchise’s Boss Battle to unlock its pack. Win it on Medium or Hard and its rare cards come more often.', 'Bats le boss d’une franchise pour débloquer son paquet. Gagne en Moyen ou en Difficile et ses cartes rares tombent plus souvent.')}</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
          {franchise.map((p) => (
            packTile(p)
          ))}
        </div>
      </section>

      {/* The roulette lives in the Casino now, with the slots, pachinko and the capsule machine. */}
      <Link to="/casino" className="casino-tile group flex items-center gap-4 rounded-xl p-4 text-white transition hover:-translate-y-0.5">
        <span className="text-4xl transition group-hover:rotate-12" aria-hidden>
          🎰
        </span>
        <span className="flex-1">
          <span className="block font-display text-xl font-black tracking-wider">CASINO</span>
          <span className="block text-sm text-white/75">{t('Slots, pachinko, the roulette, and a capsule machine full of icon frames.', 'Machines à sous, pachinko, la roulette et une machine à capsules pleine de cadres d’icône.')}</span>
        </span>
        <span className="font-display text-2xl" aria-hidden>
          →
        </span>
      </Link>

      <DropRates pity={pity} golden={golden} />

      <section className="page space-y-2 rounded-md p-4 text-sm text-ink-soft">
        <h2 className="flex items-center gap-2 font-display text-base font-bold text-ink">
          <DleCoin /> {t('Earning DleCoins', 'Gagner des DleCoins')}
        </h2>
        <ul className="list-inside list-disc space-y-1">
          <li>
            Every daily round you finish: {ROUND.win} to {ROUND.win + ROUND.perTenPoints * 10} coins, the better your score the more ({ROUND.loss} for a lost round). Finishing one of today&apos;s four dailies: {DAILY_COMPLETE.min.toLocaleString('en')} to {DAILY_COMPLETE.max.toLocaleString('en')}, by its score, and +{DAILY_COMPLETE.allFour.toLocaleString('en')} once all four are done (a past day from the Archive: +{CATEGORY_BONUS}).
          </li>
          <li>Specialist dailies: the same per round.</li>
          <li>
            Every Boss Battle: {BOSS_WIN.easy} for a win on Easy, {BOSS_WIN.medium} on Medium, {BOSS_WIN.hard} on Hard, {BOSS_WIN.hell} on Hell ({BOSS_LOSS} for a loss) — and the first win over each boss at each difficulty
            this week pays +{BOSS_WEEKLY.easy}, +{BOSS_WEEKLY.medium}, +{BOSS_WEEKLY.hard} or +{BOSS_WEEKLY.hell} more ({bossWeek.keys.length} of {SETS.length * 4} taken this week; they come back every Monday). A win counts for every easier difficulty too: each one never beaten pays its own win, and each its first win of the week.
          </li>
          <li>
            Every game from the Games page, Free Play and Who&apos;s That?, by how it went: a win {ARCADE_WIN} coins, a loss {ARCADE_LOSS}; a set of rounds up to {ARCADE_SET_MAX} by your score; an
            endless run (Higher or Lower, Summit, Rail Rush…) more and more the further you get — they get harder as you go — up to {ARCADE_RUN_MAX}. The Japanese levels' games (Vocabulary, Kanji, Write the kanji, Grammar, Fill the Gap) pay 1 × 1.1^x for x right answers, never halved, up to {STREAK_DAILY_CAP.toLocaleString()} a day for all of them ({Math.min(econ.streak ?? 0, STREAK_DAILY_CAP).toLocaleString()} today). +{ARCADE_BEST_BONUS} for a new best. In full up to {ARCADE_CAP} a day
            ({Math.min(econ.arcade, ARCADE_CAP)}/{ARCADE_CAP} today), then half as much, as long as you play. A whole Name Them All list or a whole To the
            Last level cleared: +{CLEAR_PER_ANSWER} a name on top, more for a long list with little time a name, the first time each day per list; again the same day, only a token (not with answers banned).
          </li>
          <li>
            The Hot Game: one game of the Games page pays +{Math.round(HOT_BONUS * 100)}% ({hotNow(hotGame, econ.date).game.title} right now). After {HOT_PLAYS} games of it, or the next day, the bonus moves to another.
          </li>
          <li>
            Expeditions: every room won pays, a little more each act, up to {EXPEDITION_ROOM_MAX} a room and {EXPEDITION_BOSS_MAX} a boss. In full up to {EXPEDITION_CAP} a day ({Math.min(econ.expedition ?? 0, EXPEDITION_CAP)}/{EXPEDITION_CAP} today), then a quarter as much.
          </li>
          <li>
            Every card grade reached: Bronze, Silver, Gold, Radiant, Celestial, Singularity and Elemental pay {GRADE_REWARD_SHARE[2]}×, {GRADE_REWARD_SHARE[3]}×, {GRADE_REWARD_SHARE[4]}×, {GRADE_REWARD_SHARE[5]}×, {GRADE_REWARD_SHARE[6]}×, {GRADE_REWARD_SHARE[7]}× and {GRADE_REWARD_SHARE[ELEMENT_GRADE]}× what the four spares would fetch traded in — a Common's Bronze {gradeReward('common', 2)}, a Legendary's Singularity {gradeReward('legendary', 7)}. Singularity also asks for the card's boss beaten on Hell. At Elemental you pick the card's element (Water, Air, Fire, Earth, Light or Darkness; changing it later costs {ELEMENT_SWITCH_COST} coins), and its spare copies fetch ×{RESALE_BONUS} traded in.
          </li>
          <li>Three missions a day, three a week and three a month, a bonus each.</li>
          <li>Watch the sky as a pack opens: now and then two planets embrace and its best card goes up (a Rare to Epic or even Legendary, an Epic to Legendary), a supernova turns it Mythic, a Big Bang turns a Legendary Omni. Whatever colour the pack tears open in, it may still hold more.</li>
        </ul>
        <p className="pt-1 text-xs">Every rarity's odds, per card and per pack: see Drop rates above.</p>
      </section>

      {/* Over MAX_OPEN packs (typed by hand): the haul straight away, no show. */}
      {opening && opening.times > MAX_OPEN && (
        <BulkOpening
          key={opening.key}
          pack={opening.pack}
          cards={opening.cards}
          fresh={opening.fresh}
          times={opening.times}
          canAgain={coins >= opening.pack.cost * opening.times}
          onAgain={() => buyMany(opening.pack, opening.times)}
          onClose={() => setOpening(null)}
        />
      )}
      {opening && opening.times <= MAX_OPEN && (
        <PackOpening
          key={opening.key}
          pack={opening.pack}
          cards={opening.cards}
          events={opening.events}
          fresh={opening.fresh}
          // Again, as many as were just opened (one, or five at once).
          times={opening.times}
          canAgain={coins >= opening.pack.cost * opening.times}
          golden={opening.golden}
          onAgain={() => (opening.times > 1 ? buyMany(opening.pack, opening.times) : buy(opening.pack))}
          onClose={() => setOpening(null)}
        />
      )}
    </div>
  );
}

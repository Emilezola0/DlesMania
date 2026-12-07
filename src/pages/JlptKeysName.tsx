import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { KEYS_SOURCE, inView, keyBoard, keyText, loadView, nameKey, nameKeys, saveView, type BoardView, type KeyBoard, type KeyItem } from '../arcade/kanjiKeys';
import { BoardOptions, KeyCard, KeyPlaces, KeyTable, PeekToggle } from '../components/KeyTable';
import { Coins } from '../components/DleCoin';
import { clearedToday, clearReward } from '../gacha/economy';
import { todayKey } from '../lib/date';
import { useTypeToFocus } from '../lib/focus';
import { celebrateBig } from '../lib/fx';
import { sfx } from '../lib/sfx';
import { useProgress } from '../store/progress';

/** 15 seconds a square, as the periodic table's 30 minutes for 118 (the owner's call there). */
const SECONDS_EACH = 15;
const clock = (s: number) => {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(Math.max(0, s) % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
};

/** One letter off at most (a word of 5 letters or more): a typo, forgiven on Enter. */
function oneOff(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1 || a.length < 5) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) || a.slice(i) === b.slice(i + 1);
}

/** /jlpt-keys/:board/name — Name Them All on a board of the kanji table, each square taking its place as it's named. */
export default function JlptKeysName() {
  const board = keyBoard(useParams().board);
  if (!board) return <Navigate to="/jlpt" replace />;
  return <Game key={board.id} board={board} />;
}

function Game({ board }: { board: KeyBoard }) {
  const key = nameKey(board);
  const best = useProgress((s) => s.bests[key] ?? 0);
  const recordBest = useProgress((s) => s.recordBest);
  const payCleared = useProgress((s) => s.payCleared);
  const econ = useProgress((s) => s.econ);
  const [view, setView] = useState<BoardView>(() => loadView(board));
  const [state, setState] = useState<'ready' | 'playing' | 'over'>('ready');
  /** Every answer shown on the board, to study it before a game (never during one). */
  const [peek, setPeek] = useState(false);
  const [found, setFound] = useState<string[]>([]);
  const [text, setText] = useState('');
  const [note, setNote] = useState<{ text: string; good: boolean; key: number } | null>(null);
  const [clearPay, setClearPay] = useState(-1);
  const [look, setLook] = useState<KeyItem | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useTypeToFocus(input);

  // The squares in play: the families kept.
  const items = useMemo(() => board.items.filter(inView(view)), [board, view]);
  const whole = items.length === board.items.length;
  const total = items.length;
  const seconds = Math.max(60, total * SECONDS_EACH);
  const [left, setLeft] = useState(seconds);
  const got = useMemo(() => new Set(found), [found]);
  // Every way to name a square, and the squares each one names (a name can name several, ひへん 日 and 火: one at a time).
  const index = useMemo(() => {
    const m = new Map<string, KeyItem[]>();
    for (const i of items) for (const k of nameKeys(i)) m.set(k, [...(m.get(k) ?? []), i]);
    return m;
  }, [items]);
  const reward = clearReward(board.items.length, board.items.length * SECONDS_EACH);
  const doneToday = clearedToday(econ, key, todayKey());

  useEffect(() => {
    if (state !== 'playing') return;
    input.current?.focus({ preventScroll: true });
    const t = window.setInterval(() => setLeft((s) => s - 1), 1000);
    return () => window.clearInterval(t);
  }, [state]);
  useEffect(() => {
    if (state === 'playing' && left <= 0) finish(found);
  }, [left]);

  const changeView = (v: BoardView) => {
    setView(v);
    saveView(board, v);
    setLeft(Math.max(60, board.items.filter(inView(v)).length * SECONDS_EACH));
  };
  const finish = (ids: string[]) => {
    setState('over');
    // The best and the reward count the whole board only.
    if (whole) {
      recordBest(key, ids.length, { reached: ids.length / 3 });
      setClearPay(ids.length === total ? payCleared(key, total, seconds) : -1);
    }
    if (ids.length === total) window.setTimeout(() => (sfx.streak(), celebrateBig()), 300);
    else sfx.wrong();
  };
  const accept = (i: KeyItem, typo: boolean) => {
    const next = [...found, i.id];
    setFound(next);
    setText('');
    // What was named, with its reading and meaning: learnt as it's named.
    setNote({ text: `${i.text} · ${i.reading} — ${i.meaning}${typo ? ' · faute pardonnée' : ''}`, good: true, key: Date.now() });
    sfx.correct();
    if (next.length === total) finish(next);
  };
  const unfound = (k: string) => (index.get(k) ?? []).find((i) => !got.has(i.id));
  // An exact spelling counts as soon as it's typed, unless a longer one still to find starts with it (Enter then).
  const onType = (value: string) => {
    setText(value);
    const k = keyText(value);
    const hit = k && unfound(k);
    if (!hit) return;
    for (const [other, list] of index) if (other.length > k.length && other.startsWith(k) && list.some((i) => !got.has(i.id))) return;
    accept(hit, false);
  };
  const onEnter = () => {
    const k = keyText(text);
    if (!k) return;
    const hit = unfound(k);
    if (hit) return accept(hit, false);
    if (index.has(k)) {
      setText('');
      return setNote({ text: `${index.get(k)![0].text} — déjà trouvé`, good: false, key: Date.now() });
    }
    for (const [other] of index) {
      if (!oneOff(k, other)) continue;
      const near = unfound(other);
      if (near) return accept(near, true);
    }
    setNote({ text: `« ${text.trim()} » n'est pas dans le tableau`, good: false, key: Date.now() });
  };
  const start = () => {
    sfx.click();
    setFound([]);
    setLeft(seconds);
    setText('');
    setNote(null);
    setLook(null);
    setClearPay(-1);
    setPeek(false);
    setState('playing');
  };

  const radical = board.kind === 'radical';
  const missed = items.filter((i) => !got.has(i.id));
  return (
    <div lang="fr" className="mx-auto max-w-5xl space-y-5">
      <div className="mx-auto max-w-2xl">
        <Link to="/jlpt" className="font-display text-sm font-semibold tracking-wider text-ink-soft hover:text-ink">
          ← Japonais
        </Link>
        <h1 className="text-5xl font-bold leading-tight sm:text-6xl">Nomme-les tous</h1>
        <p className="mt-1 flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-ink px-3 py-1 font-display text-lg font-bold text-paper" lang="ja">
            {radical ? '部首' : '漢字'}
          </span>
          <span className="rounded-full border-2 border-ink px-3 py-0.5 font-display text-lg font-bold">{board.title}</span>
        </p>
        <p className="text-sm text-ink-soft">
          {radical
            ? 'Nomme le plus de clés possible par leur nom, en kana (さんずい) ou en romaji (sanzui) : le leur ou celui de leur place (にんべん, くさかんむり…). Un nom que partagent deux clés (ひへん : 日 et 火) les trouve une par une. Le tableau montre chaque clé : à toi de la nommer.'
            : 'Trouve le plus de kanjis possible, clé par clé : tape le kanji lui-même, avec le clavier japonais (« mizu » → 水).'}{' '}
          Chacun prend sa place dans le tableau dès qu&apos;il est trouvé.
        </p>
      </div>

      <div className="mx-auto max-w-2xl space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <p className="font-serif text-3xl font-bold tabular-nums">
            {found.length}
            <span className="text-base text-ink-faint"> / {total}</span>
          </p>
          <p className={`font-serif text-3xl font-bold tabular-nums ${state === 'playing' && left <= 10 ? 'text-coral' : ''}`}>{clock(state === 'ready' ? seconds : left)}</p>
        </div>
        <BoardOptions board={board} view={view} onChange={changeView} locked={state === 'playing'} />
        {state === 'ready' && (
          <div className="page space-y-3 rounded-md p-6 text-center">
            <p className="text-ink-soft">
              {total} à trouver en {clock(seconds)}.{' '}
              {radical ? <>Une réponse compte dès qu&apos;elle est bien écrite (Entrée pardonne une faute de frappe).</> : <>Un kanji compte dès qu&apos;il est tapé.</>}
            </p>
            {best > 0 && (
              <p className="text-sm text-ink-faint">
                Ton record (tableau entier) : {best} / {board.items.length}
              </p>
            )}
            <p className="text-sm text-ink-soft">
              {whole ? (
                <>
                  Les trouver tous :{' '}
                  {doneToday ? (
                    'déjà fait aujourd’hui (une petite récompense seulement)'
                  ) : (
                    <>
                      +<Coins n={reward} />
                    </>
                  )}
                </>
              ) : (
                'Avec des clés enlevées, la partie est pour s’entraîner : record et récompense comptent le tableau entier.'
              )}
            </p>
            <button type="button" data-next onClick={start} disabled={!total} className="btn-ink rounded-md px-6 py-3 font-display font-bold tracking-wider disabled:opacity-50">
              Commencer
            </button>
          </div>
        )}
        {state === 'playing' && (
          <div className="flex gap-2">
            <input
              ref={input}
              value={text}
              onChange={(e) => onType(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && text.trim() && onEnter()}
              placeholder={radical ? 'Une clé : son nom, en kana ou en romaji…' : 'Un kanji, au clavier japonais…'}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              className="w-full rounded-xl border border-rule-strong bg-card/90 px-4 py-3 text-lg outline-none ring-accent/30 transition placeholder:text-ink-faint focus:border-accent focus:ring-4"
            />
            <button
              type="button"
              onClick={() => {
                // Starts over at once: the clock and the squares found back to nothing (the owner's request).
                if (found.length && !window.confirm(`Recommencer la partie ? Les ${found.length} cases trouvées et le chrono repartent de zéro.`)) return;
                start();
                input.current?.focus({ preventScroll: true });
              }}
              title="Recommencer la partie"
              className="btn-paper shrink-0 rounded-md px-4 font-display text-sm font-semibold"
            >
              ↺ Recommencer
            </button>
            <button type="button" onClick={() => finish(found)} className="btn-paper shrink-0 rounded-md px-4 font-display text-sm font-semibold">
              Abandonner
            </button>
          </div>
        )}
        <p className="min-h-5 text-center text-sm font-semibold" aria-live="polite">
          {note && state === 'playing' && (
            <span key={note.key} lang="ja" className={`animate-pop inline-block ${note.good ? 'text-hit' : 'text-coral'}`}>
              {note.good ? `✓ ${note.text}` : note.text}
            </span>
          )}
        </p>
        {state === 'over' && (
          <div className="animate-pop space-y-3 rounded-md border border-rule-strong bg-card p-5 text-center">
            <p className="font-display text-sm uppercase tracking-widest text-ink-soft">{found.length === total ? 'Tous trouvés !' : left <= 0 ? 'Temps écoulé' : 'Terminé'}</p>
            <p className="font-serif text-5xl font-bold">
              {found.length}
              <span className="text-xl text-ink-faint"> / {total}</span>
            </p>
            {clearPay > 0 && (
              <p className="animate-pop font-display text-lg font-bold text-ochre">
                🏆 +<Coins n={clearPay} /> pour le tableau complet !
              </p>
            )}
            {whole &&
              (found.length > best ? (
                <p className="font-display text-sm font-bold text-ochre">★ Nouveau record</p>
              ) : (
                <p className="text-sm text-ink-soft">
                  Record : {best} / {total}
                </p>
              ))}
            <button type="button" onClick={() => setState('ready')} className="btn-ink rounded-md px-6 py-3 font-display font-bold tracking-wider">
              Rejouer
            </button>
          </div>
        )}
      </div>

      {/* Found ones in the table as they come; once over, the missed ones too, with a dashed red border. */}
      {radical && <KeyPlaces names={state === 'over' || (state === 'ready' && peek)} />}
      {state === 'ready' && <PeekToggle on={peek} onChange={setPeek} note="Elles se masquent quand la partie commence." />}
      <KeyTable board={board} view={view} shown={(i) => got.has(i.id) || state === 'over' || (peek && state === 'ready')} missed={state === 'over' ? (i) => !got.has(i.id) : undefined} onLook={setLook} />
      {look && <KeyCard item={look} onClose={() => setLook(null)} />}
      {/* Once over, the ones missed with their reading, to learn them. */}
      {state === 'over' && missed.length > 0 && (
        <div className="page space-y-2 rounded-md p-4">
          <p className="font-display text-sm font-bold uppercase tracking-widest text-ink-soft">Pas trouvés · {missed.length}</p>
          <ul className="grid grid-cols-2 gap-1.5 text-sm sm:grid-cols-3 lg:grid-cols-4">
            {missed.map((i) => (
              <li key={i.id} className="truncate rounded-md border border-miss/50 bg-miss/10 px-2.5 py-1.5">
                <span lang="ja" className="font-semibold">
                  {i.text}
                </span>{' '}
                <span lang="ja" className="text-ink-soft">
                  {i.reading}
                </span>{' '}
                <span className="text-xs text-ink-faint">· {i.meaning}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-xs text-ink-faint">{KEYS_SOURCE}</p>
    </div>
  );
}

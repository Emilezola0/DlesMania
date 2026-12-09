import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { KEYS_SOURCE, afterAnswer, afterOrdered, arrange, freshKeys, inView, keptFirst, keyBoard, keyRight, laidOut, lastKey, loadKeys, loadView, radicalForms, saveKeys, saveView, type BoardView, type KeyBoard, type KeyItem } from '../arcade/kanjiKeys';
import { BoardOptions, KeyCard, KeyPlaces, KeyTable, PeekToggle, RadicalNotes, SoundFamilyBox } from '../components/KeyTable';
import { celebrateBig, shake } from '../lib/fx';
import { sfx } from '../lib/sfx';
import { useProgress } from '../store/progress';

const REVEAL_MS = 1300;
/** /jlpt-keys/:board — To the Last on a board of the kanji table: every square, one at a time, until none is left. */
export default function JlptKeys() {
  const board = keyBoard(useParams().board);
  if (!board) return <Navigate to="/jlpt" replace />;
  return <Game key={board.id} board={board} />;
}

function Game({ board }: { board: KeyBoard }) {
  const recordBest = useProgress((s) => s.recordBest);
  const payCleared = useProgress((s) => s.payCleared);
  const [view, setView] = useState<BoardView>(() => loadView(board));
  const [progress, setProgress] = useState(() => loadKeys(board));
  const [typed, setTyped] = useState('');
  const [state, setState] = useState<'guess' | 'right' | 'wrong'>('guess');
  const [clearPay, setClearPay] = useState(-1);
  const [look, setLook] = useState<KeyItem | null>(null);
  /** Every answer shown on the board, to study it: no answering meanwhile. */
  const [peek, setPeek] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const arena = useRef<HTMLDivElement>(null);
  // The short look at a right answer before the next: Enter cuts it short.
  const wait = useRef(0);

  const byId = new Map(board.items.map((i) => [i.id, i]));
  const onBoard = inView(view);
  const kept = (id: string) => onBoard(byId.get(id)!);
  // The one asked: the first left among the families kept.
  const ordered = keptFirst(progress, kept);
  const entry = ordered.left.length && kept(ordered.left[0]) ? byId.get(ordered.left[0]) : undefined;
  const left = new Set(progress.left);
  const total = board.items.length;
  const keptTotal = board.items.filter((i) => kept(i.id)).length;
  const keptLeft = progress.left.filter(kept).length;

  useEffect(() => {
    if (state === 'guess' && !peek) field.current?.focus({ preventScroll: true });
  }, [state, entry?.id, peek]);

  const changeView = (v: BoardView) => {
    setView(v);
    saveView(board, v);
    // In order or at random: what's left is laid out again.
    if (!!v.ordered !== !!view.ordered || (v.ordered && (!!v.byPlace !== !!view.byPlace || !!v.bySound !== !!view.bySound))) {
      const p = { ...progress, left: arrange(laidOut(board, v), progress.left, !!v.ordered) };
      setProgress(p);
      saveKeys(board, p);
      setState('guess');
      setTyped('');
    }
  };
  /** On to the next: the one answered leaves (right) or comes back later (wrong); `first`, a square picked on the board, is asked next. */
  const move = (right: boolean, first?: string) => {
    window.clearTimeout(wait.current);
    const after = view.ordered ? afterOrdered(ordered, right, kept) : afterAnswer(ordered, right, kept);
    const next = first && after.left.includes(first) ? { ...after, left: [first, ...after.left.filter((id) => id !== first)] } : after;
    setProgress(next);
    saveKeys(board, next);
    setTyped('');
    setState('guess');
    if (!next.left.length) {
      sfx.streak();
      celebrateBig();
      recordBest(lastKey(board), total, { won: true });
      setClearPay(payCleared(lastKey(board), total));
    }
  };
  /** A square not found yet, touched on the board: it's the question now (the owner's request, 9 December 2026). */
  const ask = (i: KeyItem) => {
    if (peek || !left.has(i.id) || (state === 'guess' && i.id === entry?.id)) return;
    sfx.click();
    if (state === 'guess') {
      const p = { ...progress, left: [i.id, ...progress.left.filter((id) => id !== i.id)] };
      setProgress(p);
      saveKeys(board, p);
      setTyped('');
    } else move(state === 'right', i.id);
    arena.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };
  const submit = () => {
    if (!entry || state !== 'guess' || peek || !typed.trim()) return;
    if (keyRight(entry, typed)) {
      sfx.correct();
      setState('right');
      wait.current = window.setTimeout(() => move(true), REVEAL_MS);
    } else {
      sfx.wrong();
      shake(arena.current, 8, 380);
      setState('wrong');
    }
  };
  const restart = (ask = false) => {
    if (ask && !window.confirm(`Remettre tout le tableau à zéro ? Les ${total - progress.left.length} cases trouvées et les compteurs repartent de zéro.`)) return;
    sfx.click();
    const fresh = freshKeys(board);
    const p = { ...fresh, left: arrange(laidOut(board, view), fresh.left, !!view.ordered) };
    setProgress(p);
    saveKeys(board, p);
    setState('guess');
    setTyped('');
    setLook(null);
  };

  /** Only the families kept: their squares found go back to find, the others' stay found (the owner's request). */
  const resetKept = () => {
    const back = board.items.filter((i) => kept(i.id) && !left.has(i.id)).map((i) => i.id);
    if (!back.length || !window.confirm(`Remettre à zéro les ${back.length} cases trouvées dans les clés gardées ? Les autres clés gardent leur progression.`)) return;
    sfx.click();
    const p = { ...progress, left: arrange(laidOut(board, view), [...progress.left, ...back], !!view.ordered) };
    setProgress(p);
    saveKeys(board, p);
    setState('guess');
    setTyped('');
    setLook(null);
  };

  const done = total - progress.left.length;
  const keptFound = keptTotal - keptLeft;
  const shown = (i: KeyItem) => !left.has(i.id) || (state !== 'guess' && i.id === entry?.id);
  const radical = board.kind === 'radical';
  return (
    <div lang="fr" className="mx-auto max-w-5xl space-y-5">
      <div className="mx-auto max-w-2xl">
        <Link to="/jlpt" className="font-display text-sm font-semibold tracking-wider text-ink-soft hover:text-ink">
          ← Japonais
        </Link>
        <h1 className="text-5xl font-bold leading-tight sm:text-6xl">Jusqu&apos;au dernier</h1>
        <p className="mt-1 flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-ink px-3 py-1 font-display text-lg font-bold text-paper" lang="ja">
            {radical ? '部首' : '漢字'}
          </span>
          <span className="rounded-full border-2 border-ink px-3 py-0.5 font-display text-lg font-bold">{board.title}</span>
        </p>
        <p className="text-sm text-ink-soft">
          {radical
            ? `Les 214 clés, une par une : donne son nom, en kana ou en romaji, le sien ou celui de sa place (にんべん, くさかんむり…). Son sens en français s'affiche une fois la réponse donnée.`
            : `Les ${total} kanjis de ces clés, un par un : donne sa lecture, en kana ou en romaji. Son sens en français s'affiche une fois la réponse donnée.`}{' '}
          Bonne réponse, il prend sa place dans le tableau pour de bon ; mauvaise, il revient un peu plus tard. Touche une case pas encore trouvée pour qu&apos;elle soit la question. Garde seulement les clés que tu veux travailler ; ta progression est gardée sur cet
          appareil.
        </p>
      </div>
      <div className="mx-auto max-w-2xl space-y-1">
        <div className="flex items-end justify-between font-display text-sm text-ink-soft">
          <span>
            <span className="font-serif text-2xl font-bold text-ink">{done}</span> / {total} trouvés
            {keptTotal < total && ` · ${keptLeft} restants dans les clés gardées`}
          </span>
          <span>
            ✓ {progress.right} · ✗ {progress.wrong}
          </span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-tile">
          <div className="h-full rounded-full bg-hit transition-all" style={{ width: `${(done / total) * 100}%` }} />
        </div>
        {done > 0 && (
          <div className="flex flex-wrap justify-end gap-2 pt-1 text-xs">
            {keptTotal < total && keptFound > 0 && (
              <button type="button" onClick={resetKept} className="btn-paper rounded-full px-3 py-1 font-semibold">
                ↺ Réinitialiser les clés gardées ({keptFound})
              </button>
            )}
            <button type="button" onClick={() => restart(true)} className="btn-paper rounded-full px-3 py-1 font-semibold">
              ↺ Réinitialiser tout le tableau
            </button>
          </div>
        )}
      </div>
      <div className="mx-auto max-w-2xl">
        <BoardOptions board={board} view={view} onChange={changeView} orderable />
      </div>

      {!progress.left.length ? (
        <div className="page mx-auto max-w-2xl space-y-3 rounded-md p-8 text-center">
          <p className="font-serif text-5xl">🎉</p>
          <p className="font-display text-xl font-bold">Les {total} trouvés — jusqu&apos;au dernier.</p>
          <p className="text-sm text-ink-soft">
            {progress.right} bonnes réponses, {progress.wrong} erreurs en chemin.
          </p>
          {clearPay > 0 && <p className="animate-pop font-display text-lg font-bold text-ochre">🏆 +{clearPay} DleCoins pour l&apos;avoir rempli en entier !</p>}
          <button type="button" onClick={() => restart()} className="btn-ink rounded-md px-6 py-3 font-display font-bold tracking-wider">
            Recommencer
          </button>
        </div>
      ) : !entry ? (
        <div className="page mx-auto max-w-2xl space-y-2 rounded-md p-6 text-center">
          <p className="font-display text-lg font-bold">{keptTotal ? 'Toutes les clés gardées sont trouvées !' : 'Aucune clé gardée.'}</p>
          <p className="text-sm text-ink-soft">Garde d&apos;autres clés pour continuer : il en reste {progress.left.length} à trouver.</p>
        </div>
      ) : (
        <div className="mx-auto max-w-2xl space-y-3">
          <p className="font-display text-2xl font-bold">{radical ? 'Comment s’appelle cette clé ?' : 'Comment se lit ce kanji ?'}</p>
          <div ref={arena} className="page flex flex-col items-center gap-2 rounded-md p-6 text-center">
            <p key={entry.id} lang="ja" className="animate-round-in font-serif text-7xl font-bold leading-tight">
              {entry.text}
              {/* Every shape of the radical, in the one question (水 氵 氺). */}
              {entry.kind === 'radical' &&
                radicalForms(entry.radical!)
                  .slice(1)
                  .map((f) => (
                    <span key={f} className="ml-4 text-5xl text-ink-soft">
                      {f}
                    </span>
                  ))}
            </p>
            {/* Once answered: the reading under it, and what it means. */}
            {state !== 'guess' && (
              <>
                <p lang="ja" className="animate-pop text-lg text-ink-soft">
                  {entry.reading}
                </p>
                <p className="animate-pop text-sm text-ink-faint">
                  {entry.meaning}
                  {entry.kind === 'kanji' && (
                    <>
                      {' '}
                      · clé <span lang="ja">{entry.radical!.char}</span> ({entry.radical!.meaning})
                    </>
                  )}
                </p>
              </>
            )}
            {state === 'right' && <p className="animate-pop font-display text-sm font-bold text-hit">✓ Dans le tableau</p>}
            {/* Its sound family, folded (the part that gives its sound, and the kanji that share it). */}
            {state !== 'guess' && entry.kind === 'kanji' && <SoundFamilyBox key={`sound:${entry.id}`} kanji={entry.text} onOpen={() => window.clearTimeout(wait.current)} />}
            {/* Where its names come from, folded: opening it keeps the question up until Enter. */}
            {state !== 'guess' && (
              <RadicalNotes
                key={`notes:${entry.id}`}
                r={entry.radical!}
                title={entry.kind === 'kanji' ? `La clé ${entry.radical!.char} : d’où viennent ses noms ?` : undefined}
                onOpen={() => window.clearTimeout(wait.current)}
              />
            )}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (state === 'wrong') move(false);
              else if (state === 'right') move(true);
              else submit();
            }}
            className="flex gap-2"
          >
            <input
              ref={field}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              disabled={state !== 'guess' || peek}
              placeholder={peek ? 'Masque les réponses pour répondre' : radical ? 'Son nom, en kana ou en romaji…' : 'Sa lecture, en kana ou en romaji…'}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              name="jlpt-keys"
              className={`min-w-0 flex-1 rounded-md border-2 bg-card px-4 py-3 text-lg outline-none focus:border-ink ${state === 'right' ? 'border-hit' : state === 'wrong' ? 'border-miss' : 'border-rule-strong'}`}
            />
            {state !== 'guess' ? (
              <button type="submit" autoFocus data-next className="btn-ink rounded-md px-5 font-display font-bold tracking-wider">
                Suivant ↵
              </button>
            ) : (
              <button type="submit" disabled={state !== 'guess' || !typed.trim()} className="btn-ink rounded-md px-5 font-display font-bold tracking-wider disabled:opacity-50">
                ↵
              </button>
            )}
          </form>
          {state === 'wrong' && <p className="animate-pop text-center text-sm text-ink-soft">Pas cette fois — il revient un peu plus tard.</p>}
        </div>
      )}

      {radical && <KeyPlaces names={peek} />}
      <PeekToggle on={peek} onChange={setPeek} note="Pas de réponse tant qu'elles sont affichées." />
      <KeyTable board={board} view={view} shown={(i) => peek || shown(i)} current={state !== 'guess' ? entry?.id : undefined} onLook={setLook} onAsk={ask} />
      {look && <KeyCard item={look} onClose={() => setLook(null)} />}
      <p className="text-xs text-ink-faint">{KEYS_SOURCE}</p>
    </div>
  );
}

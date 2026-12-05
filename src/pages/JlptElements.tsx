import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ELEMENTS, afterAnswer, elementAsk, elementById, elementRight, freshElements, loadElements, saveElements, type ChemElement } from '../arcade/elements';
import { ElementCard, PeriodicTable, cap } from '../components/PeriodicTable';
import { hashString } from '../lib/rng';
import { celebrateBig, shake } from '../lib/fx';
import { sfx } from '../lib/sfx';
import { useProgress } from '../store/progress';

const REVEAL_MS = 1300;
const KEY = 'jlpt-last:elements';
// All in French, the whole page (the owner's call): only the names to learn are in Japanese.
const QUESTION = { meaning: 'Quel élément est-ce — ou comment se lit-il ?', reading: 'Comment se lit-il ?' };
const PLACEHOLDER = { meaning: 'L’élément, son symbole, ou sa lecture en kana ou en romaji…', reading: 'La lecture, en kana ou en romaji…' };

/** /jlpt-elements — To the Last on the periodic table: every element's Japanese name, until none is left. */
export default function JlptElements() {
  const recordBest = useProgress((s) => s.recordBest);
  const payCleared = useProgress((s) => s.payCleared);
  const [progress, setProgress] = useState(loadElements);
  const [typed, setTyped] = useState('');
  const [state, setState] = useState<'guess' | 'right' | 'wrong'>('guess');
  const [clearPay, setClearPay] = useState(-1);
  const [look, setLook] = useState<ChemElement | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const arena = useRef<HTMLDivElement>(null);
  // The short look at a right answer before the next: Enter cuts it short.
  const wait = useRef(0);

  const total = ELEMENTS.length;
  const entry = elementById(progress.left[0] ?? '');
  const seed = hashString(`${entry?.id}:${progress.right + progress.wrong}`);
  const ask = entry ? elementAsk(entry, seed) : 'meaning';
  const left = new Set(progress.left);

  useEffect(() => {
    if (state === 'guess') field.current?.focus();
  }, [state, entry]);

  const move = (right: boolean) => {
    window.clearTimeout(wait.current);
    const next = afterAnswer(progress, right);
    setProgress(next);
    saveElements(next);
    setTyped('');
    setState('guess');
    if (!next.left.length) {
      sfx.streak();
      celebrateBig();
      recordBest(KEY, total, { won: true });
      setClearPay(payCleared(KEY, total));
    }
  };
  const submit = () => {
    if (!entry || state !== 'guess' || !typed.trim()) return;
    if (elementRight(entry, ask, typed)) {
      sfx.correct();
      setState('right');
      wait.current = window.setTimeout(() => move(true), REVEAL_MS);
    } else {
      sfx.wrong();
      shake(arena.current, 8, 380);
      setState('wrong');
    }
  };
  const restart = () => {
    sfx.click();
    const p = freshElements();
    setProgress(p);
    saveElements(p);
    setState('guess');
    setTyped('');
    setLook(null);
  };

  const done = total - progress.left.length;
  // The cell shown in full: every one cleared, and the one just asked once answered (where it sits in the table).
  const shown = (e: ChemElement) => !left.has(e.id) || (state !== 'guess' && e.id === entry?.id);
  return (
    <div lang="fr" className="mx-auto max-w-5xl space-y-5">
      <div className="mx-auto max-w-2xl">
        <Link to="/jlpt" className="font-display text-sm font-semibold tracking-wider text-ink-soft hover:text-ink">
          ← Japonais
        </Link>
        <h1 className="text-5xl font-bold leading-tight sm:text-6xl">Jusqu&apos;au dernier</h1>
        <p className="mt-1 flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-ink px-3 py-1 font-display text-lg font-bold text-paper">元素</span>
          <span className="rounded-full border-2 border-ink px-3 py-0.5 font-display text-lg font-bold">⚗ Tableau périodique</span>
        </p>
        <p className="text-sm text-ink-soft">
          Les {total} éléments par leur nom japonais, un par un : dis quel élément c&apos;est (son nom ou son symbole) ou comment il se lit. Bonne réponse, il prend sa
          place dans le tableau pour de bon ; mauvaise, il revient un peu plus tard. Remplis tout le tableau pour finir — ta progression est gardée sur cet appareil.
        </p>
      </div>
      <div className="mx-auto max-w-2xl space-y-1">
        <div className="flex items-end justify-between font-display text-sm text-ink-soft">
          <span>
            <span className="font-serif text-2xl font-bold text-ink">{done}</span> / {total} trouvés · {progress.left.length} restants
          </span>
          <span>
            ✓ {progress.right} · ✗ {progress.wrong}
          </span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-tile">
          <div className="h-full rounded-full bg-hit transition-all" style={{ width: `${(done / total) * 100}%` }} />
        </div>
      </div>

      {!entry ? (
        <div className="page mx-auto max-w-2xl space-y-3 rounded-md p-8 text-center">
          <p className="font-serif text-5xl">🎉</p>
          <p className="font-display text-xl font-bold">Les {total} éléments trouvés — le tableau périodique, jusqu&apos;au dernier.</p>
          <p className="text-sm text-ink-soft">
            {progress.right} bonnes réponses, {progress.wrong} erreurs en chemin.
          </p>
          {clearPay > 0 && <p className="animate-pop font-display text-lg font-bold text-ochre">🏆 +{clearPay} DleCoins pour l&apos;avoir rempli en entier !</p>}
          <button type="button" onClick={restart} className="btn-ink rounded-md px-6 py-3 font-display font-bold tracking-wider">
            Recommencer
          </button>
        </div>
      ) : (
        <div className="mx-auto max-w-2xl space-y-3">
          <p className="font-display text-2xl font-bold">{QUESTION[ask]}</p>
          <div ref={arena} className="page flex flex-col items-center gap-2 rounded-md p-6 text-center">
            <p key={entry.id} lang="ja" className="animate-round-in font-serif text-5xl font-bold leading-tight sm:text-6xl">
              {entry.text}
            </p>
            {/* Once answered: the reading under it, what it is, and its other way of writing. */}
            {state !== 'guess' && (
              <>
                <p lang="ja" className="animate-pop text-lg text-ink-soft">
                  {entry.reading}
                  {entry.forms.length > 1 && <span className="text-ink-faint"> · aussi {entry.forms.slice(1).join(', ')}</span>}
                </p>
                <p className="animate-pop text-sm text-ink-faint">
                  {entry.number} · {entry.symbol} · {cap(entry.meaning.fr)}
                </p>
              </>
            )}
            {state === 'right' && <p className="animate-pop font-display text-sm font-bold text-hit">✓ Dans le tableau</p>}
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
              disabled={state !== 'guess'}
              placeholder={PLACEHOLDER[ask]}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              name="jlpt-elements"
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

      <PeriodicTable shown={shown} current={state !== 'guess' ? entry?.id : undefined} onLook={setLook} />
      {look && <ElementCard element={look} onClose={() => setLook(null)} />}
      <div className="text-right">
        <button type="button" onClick={restart} className="text-xs text-ink-faint underline hover:text-ink">
          Recommencer le tableau
        </button>
      </div>
      <p className="text-xs text-ink-faint">Noms et lectures vérifiés dans JMdict (jisho.org, CC BY-SA). Disposition et couleurs d&apos;après le tableau périodique de Wikimédia.</p>
    </div>
  );
}

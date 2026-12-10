import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CATEGORY_COLOUR, CATEGORY_NAME, type ChemElement } from '../arcade/elements';
import { ES_ELEMENTS, ES_ELEMENTS_SOURCE, afterAnswer, esElementOf, esElementRight, freshEsElements, loadEsElements, saveEsElements } from '../arcade/elementsEs';
import { AccentKeys } from '../components/AccentKeys';
import { PeriodicTable, cap } from '../components/PeriodicTable';
import { celebrateBig, shake } from '../lib/fx';
import { sfx } from '../lib/sfx';
import { useProgress } from '../store/progress';
import { SayButton } from './Espanol';

const REVEAL_MS = 1300;
const KEY = 'es-last:elements';

/** A Spanish element's card: its name with its article, its other spellings, what it is. */
export function EsElementCard({ element, onClose }: { element: ChemElement; onClose: () => void }) {
  const es = esElementOf(element.id)!;
  return (
    <div className="page mx-auto flex max-w-md items-center gap-4 rounded-md p-4">
      <span className="grid size-16 shrink-0 place-items-center rounded font-sans text-2xl font-bold normal-case text-[#1b1530]" style={{ background: CATEGORY_COLOUR[element.category] }}>
        {element.symbol}
      </span>
      <div className="min-w-0 text-left">
        <p lang="es" className="flex items-center gap-2 font-serif text-2xl font-bold">
          {es.art} {es.name} <SayButton text={`${es.art} ${es.name}`} />
        </p>
        {es.forms.length > 1 && (
          <p lang="es" className="text-ink-soft">
            aussi {es.forms.slice(1).join(', ')}
          </p>
        )}
        <p className="text-sm text-ink-faint">
          {element.number} · {cap(element.meaning.fr)} · {CATEGORY_NAME[element.category].fr}
        </p>
      </div>
      <button type="button" onClick={() => onClose()} className="ml-auto self-start text-ink-faint hover:text-ink" aria-label="Fermer">
        ✕
      </button>
    </div>
  );
}
export const esTitle = (e: ChemElement) => {
  const es = esElementOf(e.id)!;
  return `${e.number} ${e.symbol} · ${es.art} ${es.name} · ${e.meaning.fr}`;
};

/** /espagnol/elements — To the Last on the periodic table: every element's Spanish name, until none is left. All in French but the names. */
export default function EspanolElements() {
  const recordBest = useProgress((s) => s.recordBest);
  const payCleared = useProgress((s) => s.payCleared);
  const [progress, setProgress] = useState(loadEsElements);
  const [typed, setTyped] = useState('');
  const [state, setState] = useState<'guess' | 'right' | 'wrong'>('guess');
  const [clearPay, setClearPay] = useState(-1);
  const [look, setLook] = useState<ChemElement | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const arena = useRef<HTMLDivElement>(null);
  const wait = useRef(0);

  const total = ES_ELEMENTS.length;
  const entry = esElementOf(progress.left[0] ?? '');
  const left = new Set(progress.left);

  useEffect(() => {
    if (state === 'guess') field.current?.focus();
  }, [state, entry]);

  const move = (right: boolean) => {
    window.clearTimeout(wait.current);
    const next = afterAnswer(progress, right);
    setProgress(next);
    saveEsElements(next);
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
    if (esElementRight(entry, typed)) {
      sfx.correct();
      setState('right');
      wait.current = window.setTimeout(() => move(true), REVEAL_MS);
    } else {
      sfx.wrong();
      shake(arena.current, 8, 380);
      setState('wrong');
    }
  };
  // An accent key: put in where the cursor is.
  const insert = (k: string) => {
    const el = field.current;
    if (!el || state !== 'guess') return;
    const at = el.selectionStart ?? typed.length;
    const end = el.selectionEnd ?? at;
    setTyped(typed.slice(0, at) + k + typed.slice(end));
    window.setTimeout(() => {
      el.focus();
      el.setSelectionRange(at + k.length, at + k.length);
    }, 0);
  };
  const restart = () => {
    sfx.click();
    const p = freshEsElements();
    setProgress(p);
    saveEsElements(p);
    setState('guess');
    setTyped('');
    setLook(null);
  };

  const done = total - progress.left.length;
  const shown = (e: ChemElement) => !left.has(e.id) || (state !== 'guess' && e.id === entry?.element.id);
  return (
    <div lang="fr" className="mx-auto max-w-5xl space-y-5">
      <div className="mx-auto max-w-2xl">
        <Link to="/espagnol" className="font-display text-sm font-semibold tracking-wider text-ink-soft hover:text-ink">
          ← Espagnol
        </Link>
        <h1 className="text-5xl font-bold leading-tight sm:text-6xl">Jusqu&apos;au dernier</h1>
        <p className="mt-1 flex flex-wrap items-center gap-2">
          <span lang="es" className="rounded-full bg-ink px-3 py-1 font-display text-lg font-bold text-paper">
            Elementos
          </span>
          <span className="rounded-full border-2 border-ink px-3 py-0.5 font-display text-lg font-bold">⚗ Tableau périodique</span>
        </p>
        <p className="text-sm text-ink-soft">
          Les {total} éléments, un par un : écris le nom espagnol de celui qui est montré (un accent oublié passe). Bonne réponse, il prend sa place dans le tableau pour de bon ;
          mauvaise, il revient un peu plus tard. Remplis tout le tableau pour finir — ta progression est gardée sur cet appareil.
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
          <p className="font-display text-2xl font-bold">Comment dit-on en espagnol ?</p>
          <div ref={arena} className="page flex flex-col items-center gap-2 rounded-md p-6 text-center">
            <p key={entry.element.id} className="animate-round-in font-serif text-5xl font-bold leading-tight sm:text-6xl">
              {cap(entry.element.meaning.fr)}
            </p>
            <p className="text-sm text-ink-faint">
              {entry.element.number} · {entry.element.symbol} · {CATEGORY_NAME[entry.element.category].fr}
            </p>
            {/* Once answered: its Spanish name, said, and its other spellings. */}
            {state !== 'guess' && (
              <p lang="es" className="animate-pop flex items-center gap-2 text-2xl font-semibold">
                {entry.art} {entry.name}
                <SayButton text={`${entry.art} ${entry.name}`} />
                {entry.forms.length > 1 && <span className="text-base font-normal text-ink-faint"> · aussi {entry.forms.slice(1).join(', ')}</span>}
              </p>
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
              lang="es"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              disabled={state !== 'guess'}
              placeholder="Son nom en espagnol…"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              name="es-elements"
              className={`min-w-0 flex-1 rounded-md border-2 bg-card px-4 py-3 text-lg outline-none focus:border-ink ${state === 'right' ? 'border-hit' : state === 'wrong' ? 'border-miss' : 'border-rule-strong'}`}
            />
            {state !== 'guess' ? (
              <button type="submit" autoFocus data-next className="btn-ink rounded-md px-5 font-display font-bold tracking-wider">
                Suivant ↵
              </button>
            ) : (
              <button type="submit" disabled={!typed.trim()} className="btn-ink rounded-md px-5 font-display font-bold tracking-wider disabled:opacity-50">
                ↵
              </button>
            )}
          </form>
          {state === 'guess' && <AccentKeys onKey={insert} />}
          {state === 'wrong' && <p className="animate-pop text-center text-sm text-ink-soft">Pas cette fois — il revient un peu plus tard.</p>}
        </div>
      )}

      <PeriodicTable shown={shown} current={state !== 'guess' ? entry?.element.id : undefined} onLook={setLook} titleOf={esTitle} />
      {look && <EsElementCard element={look} onClose={() => setLook(null)} />}
      <div className="text-right">
        <button type="button" onClick={restart} className="text-xs text-ink-faint underline hover:text-ink">
          Recommencer le tableau
        </button>
      </div>
      <p className="text-xs text-ink-faint">{ES_ELEMENTS_SOURCE} Disposition et couleurs d&apos;après le tableau périodique de Wikimédia.</p>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  allForms,
  boardVerbs,
  CONJ_LEVELS,
  conjBoardId,
  conjLastKey,
  formsOf,
  isReflexive,
  freshConjLast,
  judge,
  loadConjLast,
  personFor,
  personsHad,
  personsOf,
  saveConjLast,
  savePick,
  type Conj,
  type ConjLevel,
  type ConjTense,
  type Verdict,
} from '../arcade/espanolConj';
import { afterAnswer } from '../arcade/toTheLast';
import { celebrateBig, shake } from '../lib/fx';
import { sfx } from '../lib/sfx';
import { useProgress } from '../store/progress';
import { SayButton } from './Espanol';
import { ConjPicker, kindStyle, TenseRows, useConj } from './EspanolConj';

const REVEAL_MS = 1300;
const ACCENTS = ['á', 'é', 'í', 'ó', 'ú', 'ü', 'ñ'];

/** A board id (« pres-a1 ») as its tense and level. */
export function parseBoard(c: Conj, id: string | undefined): { tense: ConjTense; level: ConjLevel } | null {
  const m = id?.match(/^([a-z]+)-(a1|a2|b1|b2|c1|c2)$/);
  const tense = m && c.tenses.find((t) => t.id === m[1]);
  const level = m?.[2].toUpperCase() as ConjLevel;
  if (!tense || !CONJ_LEVELS.includes(level) || CONJ_LEVELS.indexOf(tense.level as ConjLevel) > CONJ_LEVELS.indexOf(level)) return null;
  return { tense, level };
}

/** The accented letters, to type them without a Spanish keyboard. */
export function AccentKeys({ onKey }: { onKey: (k: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1">
      {ACCENTS.map((k) => (
        <button
          key={k}
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onKey(k)}
          lang="es"
          className="btn-paper min-w-[2.25rem] rounded px-2 py-1 font-serif text-lg font-bold"
        >
          {k}
        </button>
      ))}
    </div>
  );
}

/** /espagnol/conjugaison/dernier/:board — To the Last: each verb of a level in one tense, a person each time, until none is left. */
export default function EspanolConjLast() {
  const c = useConj();
  const board = useParams().board;
  const navigate = useNavigate();
  if (!c) return <p className="p-8 text-center text-ink-faint">Chargement des conjugaisons…</p>;
  const b = parseBoard(c, board);
  if (!b) {
    navigate('/espagnol/conjugaison', { replace: true });
    return null;
  }
  return <Game key={board} c={c} tense={b.tense} level={b.level} />;
}

function Game({ c, tense, level }: { c: Conj; tense: ConjTense; level: ConjLevel }) {
  const navigate = useNavigate();
  const recordBest = useProgress((s) => s.recordBest);
  const payCleared = useProgress((s) => s.payCleared);
  const id = conjBoardId(tense.id, level);
  const verbs = useMemo(() => boardVerbs(c, tense, level, true), [c, tense, level]);
  const [progress, setProgress] = useState(() => loadConjLast(id, verbs));
  const [typed, setTyped] = useState('');
  const [state, setState] = useState<'guess' | Verdict>('guess');
  const [clearPay, setClearPay] = useState(-1);
  const field = useRef<HTMLInputElement>(null);
  const arena = useRef<HTMLDivElement>(null);
  const wait = useRef(0);
  const total = verbs.length;
  const done = total - progress.left.length;
  const verb = progress.left.length ? c.byInf.get(progress.left[0]) : undefined;
  const persons = personsOf(c, tense);
  const asked = progress.right + progress.wrong;
  const had = verb ? personsHad(c, verb, tense) : [0];
  const person = had[personFor(verb?.inf ?? '', asked, had.length)] ?? 0;
  const forms = verb ? formsOf(c, verb, tense) : null;
  const wants = forms?.[person] ?? [];

  useEffect(() => {
    if (state === 'guess') field.current?.focus({ preventScroll: true });
  }, [state, verb?.inf]);

  const move = (right: boolean) => {
    window.clearTimeout(wait.current);
    const next = afterAnswer(progress, right);
    setProgress(next);
    saveConjLast(id, next);
    setTyped('');
    setState('guess');
    if (!next.left.length) {
      sfx.streak();
      celebrateBig();
      recordBest(conjLastKey(id), total, { won: true });
      setClearPay(payCleared(conjLastKey(id), total));
    }
  };
  const submit = () => {
    if (!verb || state !== 'guess' || !typed.trim()) return;
    const v = judge(wants, typed, allForms(c, verb));
    setState(v);
    if (v === 'right' || v === 'accent') {
      sfx.correct();
      if (v === 'right') wait.current = window.setTimeout(() => move(true), REVEAL_MS);
    } else {
      sfx.wrong();
      shake(arena.current, 8, 380);
    }
  };
  const restart = (sure = false) => {
    if (!sure && done > 0 && !window.confirm(`Tout reprendre à zéro ? Les ${done} verbes trouvés et les compteurs repartent de zéro.`)) return;
    sfx.click();
    const p = freshConjLast(id, verbs);
    setProgress(p);
    saveConjLast(id, p);
    setState('guess');
    setTyped('');
  };
  const insert = (k: string) => {
    const el = field.current;
    if (!el || state !== 'guess') return;
    const a = el.selectionStart ?? typed.length;
    const z = el.selectionEnd ?? typed.length;
    setTyped(typed.slice(0, a) + k + typed.slice(z));
    window.setTimeout(() => {
      el.focus();
      el.setSelectionRange(a + k.length, a + k.length);
    }, 0);
  };
  const right = state === 'right' || state === 'accent';
  const left = new Set(progress.left);
  const found = verbs.filter((v) => !left.has(v.inf));

  return (
    <div lang="fr" className="mx-auto max-w-3xl space-y-5">
      <div>
        <Link to="/espagnol/conjugaison" className="font-display text-sm font-semibold tracking-wider text-ink-soft hover:text-ink">
          ← Conjugaison
        </Link>
        <h1 className="text-5xl font-bold leading-tight sm:text-6xl">Jusqu&apos;au dernier</h1>
        <p className="text-sm text-ink-soft">
          Les {total} verbes du {level} au {tense.fr.toLowerCase()}, un par un : écris la forme demandée. Les accents comptent (boutons sous le champ) ; un accent oublié passe, sauf s&apos;il
          donne une autre forme du verbe (<span lang="es">hablo</span> n&apos;est pas <span lang="es">habló</span>). Bonne réponse, le verbe est trouvé ; mauvaise, il revient plus tard
          à une autre personne. Ta progression est gardée sur cet appareil.
        </p>
      </div>
      <ConjPicker
        c={c}
        tense={tense.id}
        level={level}
        onChange={(p) => {
          savePick(p);
          navigate(`/espagnol/conjugaison/dernier/${conjBoardId(p.tense, p.level)}`);
        }}
      />
      <div className="space-y-1">
        <div className="flex items-end justify-between font-display text-sm text-ink-soft">
          <span>
            <span className="font-serif text-2xl font-bold text-ink">{done}</span> / {total} trouvés
          </span>
          <span>
            ✓ {progress.right} · ✗ {progress.wrong}
          </span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-tile">
          <div className="h-full rounded-full bg-hit transition-all" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
        </div>
        {done > 0 && (
          <div className="flex justify-end pt-1 text-xs">
            <button type="button" onClick={() => restart()} className="btn-paper rounded-full px-3 py-1 font-semibold">
              ↺ Tout reprendre à zéro
            </button>
          </div>
        )}
      </div>

      {!verb ? (
        <div className="page space-y-3 rounded-md p-8 text-center">
          <p className="font-serif text-5xl">🎉</p>
          <p className="font-display text-xl font-bold">Les {total} trouvés — jusqu&apos;au dernier.</p>
          <p className="text-sm text-ink-soft">
            {progress.right} bonnes réponses, {progress.wrong} erreurs en chemin.
          </p>
          {clearPay > 0 && <p className="animate-pop font-display text-lg font-bold text-ochre">🏆 +{clearPay} DleCoins pour la liste entière !</p>}
          <button type="button" onClick={() => restart(true)} className="btn-ink rounded-md px-6 py-3 font-display font-bold tracking-wider">
            Recommencer
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <div ref={arena} className="page flex flex-col items-center gap-2 rounded-md border-l-8 p-6 text-center" style={{ borderLeftColor: kindStyle(verb.kind).borderColor }}>
            <p className="font-display text-sm uppercase tracking-widest text-ink-faint">
              {tense.fr} <span lang="es" className="normal-case tracking-normal">({tense.es})</span>
            </p>
            <p key={`${verb.inf}:${asked}`} lang="es" className="animate-round-in font-serif text-5xl font-bold leading-tight">
              {persons[person]} <span className="text-ink-faint">·</span> {verb.inf}
            </p>
            <p className="text-sm text-ink-soft">{verb.fr}</p>
            {isReflexive(verb) && state === 'guess' && <p className="text-xs text-ink-faint">Verbe pronominal : écris aussi le pronom (me, te, se, nos, os).</p>}
            {state !== 'guess' && (
              <>
                <p lang="es" className="animate-pop font-serif text-3xl font-bold">
                  {wants.join(' / ')} <SayButton text={wants[0]} />
                </p>
                {state === 'right' && <p className="animate-pop font-display text-sm font-bold text-hit">✓ Juste</p>}
                {state === 'accent' && (
                  <p className="animate-pop font-display text-sm font-bold text-hit">
                    ✓ Juste — attention à l&apos;accent : <span lang="es">{wants[0]}</span>
                  </p>
                )}
                {state === 'other' && (
                  <p className="animate-pop text-sm font-bold text-miss">
                    « <span lang="es">{typed.trim()}</span> » est une autre forme du verbe : ici, il faut <span lang="es">{wants[0]}</span>.
                  </p>
                )}
                {forms && (
                  <div className="mt-2 text-left">
                    <TenseRows c={c} v={verb} t={tense} mark={person} />
                  </div>
                )}
              </>
            )}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (state === 'guess') submit();
              else move(right);
            }}
            className="space-y-2"
          >
            <div className="flex gap-2">
              <input
                ref={field}
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                disabled={state !== 'guess'}
                lang="es"
                placeholder="La forme conjuguée…"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                name="es-conj-last"
                className={`min-w-0 flex-1 rounded-md border-2 bg-card px-4 py-3 text-lg outline-none focus:border-ink ${right ? 'border-hit' : state === 'guess' ? 'border-rule-strong' : 'border-miss'}`}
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
            </div>
            <AccentKeys onKey={insert} />
          </form>
          {(state === 'wrong' || state === 'other') && <p className="animate-pop text-center text-sm text-ink-soft">Pas cette fois — il revient un peu plus tard.</p>}
        </div>
      )}

      {found.length > 0 && (
        <div className="page rounded-md p-4">
          <p className="font-display text-sm uppercase tracking-widest text-ink-faint">Trouvés ({found.length})</p>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {found.map((v) => (
              <li key={v.inf} title={v.fr} lang="es" className="rounded-full border px-2.5 py-0.5 text-sm" style={kindStyle(v.kind)}>
                {v.inf}
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-xs text-ink-faint">{c.source}.</p>
    </div>
  );
}

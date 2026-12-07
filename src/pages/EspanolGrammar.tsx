import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { TimerBar } from '../boss/TimerBar';
import { drawGap, gapOptions, gapsOf, gapTyped, loadEsGrammar, type EsGap, type EsGrammar, type EsGrammarExample, type EsGrammarPoint } from '../arcade/espanolGrammar';
import { ES_LEVEL_NAME } from '../arcade/espanolLevels';
import { celebrateBig, shake } from '../lib/fx';
import { sfx } from '../lib/sfx';
import { canSpeak, speakEs } from '../lib/spanishVoice';
import { streakSeconds } from '../lib/streak';
import { JLPT_LEARNED, REVIEW_DAY_COINS, useProgress } from '../store/progress';

// The Spanish grammar (src/arcade/espanolGrammar.ts): the PCIC's points, A1 to C2, their games and their review. All in
// French but the Spanish.

/** Mistakes allowed in Texte à trous. */
const LIVES = 3;
/** Seconds per sentence in Grammaire: 20 at first, down to 5 at 50 right answers, 4 at 100, 3 at 200 (as every learning streak). */
const secondsFor = (streak: number) => streakSeconds(20, streak);
const TYPING_KEY = 'omnidle-es-grammar-review-typing';
const SOURCE = 'Plan Curricular del Instituto Cervantes · français écrit par IA, à vérifier';

/** The star that puts a grammar point on the review list, or takes it off. */
function GrammarKeep({ id, small }: { id: string; small?: boolean }) {
  const kept = useProgress((s) => id in s.esGrammarReview);
  const add = useProgress((s) => s.addEsGrammarReview);
  const remove = useProgress((s) => s.removeEsGrammarReview);
  return (
    <button
      type="button"
      onClick={() => (kept ? remove(id) : add([id]))}
      aria-pressed={kept}
      title={small ? (kept ? 'Dans ma liste de révision (retirer)' : 'Ajouter à ma liste de révision') : undefined}
      className={`shrink-0 rounded-full border px-3 py-1 font-display text-xs font-bold transition ${kept ? 'border-ochre bg-ochre/15 text-ochre' : 'border-rule-strong text-ink-soft hover:text-ink'}`}
    >
      {small ? (kept ? '★' : '☆') : kept ? '★ Dans ma liste de révision' : '☆ Ajouter à ma liste de révision'}
    </button>
  );
}

/** 🔊: said by the browser's Spanish voice (nothing if it has none). */
function Say({ text }: { text: string }) {
  if (!canSpeak()) return null;
  return (
    <button type="button" onClick={() => speakEs(text)} title="Écouter" aria-label="Écouter" className="shrink-0 rounded-full border-2 border-rule-strong bg-card px-2 py-0.5 text-sm hover:border-ink">
      🔊
    </button>
  );
}

/** An example's Spanish, the part its point is about marked. */
function Marked({ ex }: { ex: EsGrammarExample }) {
  if (!ex.gap) return <>{ex.es}</>;
  const [a, b] = ex.gap;
  return (
    <>
      {ex.es.slice(0, a)}
      <span className="font-bold text-accent">{ex.es.slice(a, b)}</span>
      {ex.es.slice(b)}
    </>
  );
}

/** An example on a line: 🔊, its Spanish (✗ for a form the PCIC marks as wrong) and its French. */
function ExampleLine({ ex }: { ex: EsGrammarExample }) {
  return (
    <li className="flex items-start gap-2 py-1.5">
      {ex.bad ? (
        <span className="shrink-0 px-2 font-display text-sm font-bold text-coral" title="Une forme fautive">
          ✗
        </span>
      ) : (
        <Say text={ex.es} />
      )}
      <span className="min-w-0">
        <span lang="es" className={`font-serif text-lg ${ex.bad ? 'text-coral' : ''}`}>
          <Marked ex={ex} />
        </span>
        {ex.fr && <span className="block text-sm text-ink-soft">{ex.fr}</span>}
      </span>
    </li>
  );
}

/** What a point is: its French, its heading in the PCIC, its examples (the one just asked left out) and its star. */
function PointNote({ point, not }: { point: EsGrammarPoint; not?: string }) {
  const others = point.examples.filter((e) => e.es !== not);
  return (
    <div className="page space-y-2 rounded-md p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="min-w-0 flex-1 text-sm">
          <span className="font-display font-bold">Règle</span> · <span className="font-semibold">{point.fr}</span> <span className="text-xs text-ink-faint">{point.level}</span>
        </p>
        <GrammarKeep id={point.id} />
      </div>
      <p lang="es" className="text-xs italic text-ink-faint">
        {point.es}
      </p>
      {others.length > 0 && (
        <ul className="divide-y divide-rule">
          {others.map((e, i) => (
            <ExampleLine key={i} ex={e} />
          ))}
        </ul>
      )}
    </div>
  );
}

/** A sentence with its gap: a hole to fill, or (once answered) the answer marked. */
function GapSentence({ g, hole }: { g: EsGap; hole: boolean }) {
  const [a, b] = g.ex.gap!;
  return (
    <p lang="es" className="font-serif text-2xl leading-relaxed sm:text-3xl">
      {g.ex.es.slice(0, a)}
      {hole ? (
        <span className="mx-1 inline-block border-b-4 border-accent align-baseline" style={{ width: `${Math.min(9, Math.max(2.5, g.answer.length * 0.55))}em` }} aria-label="trou">
          &nbsp;
        </span>
      ) : (
        <span className="animate-pop font-bold text-accent underline decoration-2 underline-offset-4">{g.answer}</span>
      )}
      {g.ex.es.slice(b)}
    </p>
  );
}

/** The four answers, keys 1–4. */
function Options({ options, answer, picked, done, onPick }: { options: string[]; answer: string; picked: string | null; done: boolean; onPick: (o: string) => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (done || (e.target as HTMLElement)?.tagName === 'INPUT') return;
      const i = Number(e.key) - 1;
      if (i >= 0 && i < options.length) onPick(options[i]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  const tone = (o: string) => (!done ? 'btn-paper' : o === answer ? 'border-hit bg-hit/20' : o === picked ? 'border-miss bg-miss/20' : 'btn-paper opacity-60');
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {options.map((o, i) => (
        <button key={o} type="button" lang="es" disabled={done} onClick={() => onPick(o)} className={`flex items-center gap-3 rounded-md border px-4 py-3 text-left font-serif text-lg font-semibold normal-case ${tone(o)}`}>
          <span className="font-display text-xs text-ink-faint">{i + 1}</span>
          {o}
        </button>
      ))}
    </div>
  );
}

/**
 * Grammaire (/espagnol/grammaire/a1): a PCIC sentence with a gap, its French, and the right word among four. A streak
 * against the clock, over at the first mistake (its point goes on the review list).
 */
function ChoiceGame({ level, gaps }: { level: string; gaps: EsGap[] }) {
  const key = `es:${level.toLowerCase()}-grammar`;
  const best = useProgress((s) => s.bests[key] ?? 0);
  const recordBest = useProgress((s) => s.recordBest);
  const addReview = useProgress((s) => s.addEsGrammarReview);
  const recent = useRef<string[]>([]);
  const draw = () => {
    const g = drawGap(gaps, recent.current);
    recent.current = [g.key, ...recent.current].slice(0, Math.floor(gaps.length / 2));
    return { g, options: gapOptions(g) };
  };
  const [q, setQ] = useState(draw);
  const [picked, setPicked] = useState<string | null>(null);
  const [state, setState] = useState<'guess' | 'right' | 'wrong'>('guess');
  const [score, setScore] = useState(0);
  // The best before this run ended (the store has the new one at once).
  const [before, setBefore] = useState(best);
  const arena = useRef<HTMLDivElement>(null);

  const pick = (o: string | null) => {
    if (state !== 'guess') return;
    setPicked(o);
    if (o === q.g.answer) {
      sfx.correct();
      setScore(score + 1);
      setState('right');
      return;
    }
    sfx.wrong();
    shake(arena.current, 10, 420);
    setState('wrong');
    addReview([q.g.point.id]);
    setBefore(best);
    if (score > best) window.setTimeout(() => (sfx.streak(), celebrateBig()), 500);
    recordBest(key, score, { reached: score / 2 });
  };
  const next = () => {
    setQ(draw());
    setPicked(null);
    setState('guess');
  };
  const restart = () => {
    sfx.click();
    setScore(0);
    next();
  };

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between">
        <p className="font-serif text-lg italic text-ink-soft">Quel mot va dans le trou ?</p>
        <p className="font-display text-sm text-ink-soft">
          Série <span className="font-serif text-2xl font-bold text-ink">{score}</span> · record {Math.max(best, state === 'wrong' ? score : 0)}
        </p>
      </div>
      <TimerBar total={secondsFor(score) * 1000} running={state === 'guess'} resetKey={`${score}:${q.g.key}:${state === 'wrong'}`} onExpire={() => state === 'guess' && pick(null)} />
      <div ref={arena} className="page space-y-3 rounded-md p-5 text-center sm:p-7">
        <div key={q.g.key} className="animate-round-in">
          <GapSentence g={q.g} hole={state === 'guess'} />
        </div>
        <p className="text-sm text-ink-soft">« {q.g.ex.fr} »</p>
        {state !== 'guess' && (
          <div className="flex items-center justify-center gap-3">
            <p className={`animate-pop font-display text-sm font-bold ${state === 'right' ? 'text-hit' : 'text-coral'}`}>{state === 'right' ? '✓ Juste' : picked ? '✗ Raté' : '⏱ Temps écoulé'}</p>
            <Say text={q.g.ex.es} />
          </div>
        )}
      </div>
      <Options options={q.options} answer={q.g.answer} picked={picked} done={state !== 'guess'} onPick={pick} />
      {state === 'right' && (
        <div className="flex justify-end">
          <button type="button" autoFocus data-next onClick={next} className="btn-ink rounded-md px-6 py-3 font-display font-bold tracking-wider">
            Suivante ↵
          </button>
        </div>
      )}
      {state === 'wrong' && (
        <div className="animate-pop space-y-3 rounded-md border border-miss/50 bg-miss/10 p-5 text-center">
          <p className="font-display text-sm uppercase tracking-widest text-ink-soft">{picked ? 'Série terminée' : 'Temps écoulé'}</p>
          <p className="font-serif text-5xl font-bold">{score}</p>
          {score > before ? <p className="font-display text-sm font-bold text-ochre">★ Nouveau record</p> : <p className="text-sm text-ink-soft">Record : {best}</p>}
          <p className="text-xs text-ink-faint">Ce point de grammaire est maintenant dans ta liste de révision.</p>
          <button type="button" autoFocus data-next onClick={restart} className="btn-ink rounded-md px-6 py-3 font-display font-bold tracking-wider">
            Rejouer
          </button>
        </div>
      )}
      {state !== 'guess' && <PointNote point={q.g.point} not={q.g.ex.es} />}
    </div>
  );
}

/** The answer shown after a typed one: what went in the gap, and a word on the accents if they were left out. */
function TypedVerdict({ g, state }: { g: EsGap; state: 'right' | 'accents' | 'wrong' }) {
  return (
    <div className="animate-pop space-y-0.5">
      <p className={`font-display text-sm font-bold ${state === 'wrong' ? 'text-coral' : 'text-hit'}`}>{state === 'wrong' ? '✗ Pas tout à fait' : state === 'accents' ? '✓ Juste, mais attention aux accents' : '✓ Juste'}</p>
      <p className="text-sm">
        <span className="text-ink-faint">Dans le trou : </span>
        <span lang="es" className="font-semibold">
          {g.answer}
        </span>
        {!!g.ex.also?.length && (
          <span className="text-ink-faint">
            {' '}
            (ou aussi{' '}
            <span lang="es" className="font-semibold text-ink">
              {g.ex.also.join(', ')}
            </span>
            )
          </span>
        )}
      </p>
    </div>
  );
}

/**
 * Texte à trous (/espagnol/trous/a1): the same sentences, the word typed (accents can be left out, unless they're what the
 * point is about). Three lives, no clock; a miss puts its point on the review list.
 */
function FillGame({ level, gaps }: { level: string; gaps: EsGap[] }) {
  const key = `es:${level.toLowerCase()}-fill`;
  const best = useProgress((s) => s.bests[key] ?? 0);
  const recordBest = useProgress((s) => s.recordBest);
  const addReview = useProgress((s) => s.addEsGrammarReview);
  const recent = useRef<string[]>([]);
  const draw = () => {
    const g = drawGap(gaps, recent.current);
    recent.current = [g.key, ...recent.current].slice(0, Math.floor(gaps.length / 2));
    return g;
  };
  const [g, setG] = useState(draw);
  const [typed, setTyped] = useState('');
  const [state, setState] = useState<'guess' | 'right' | 'accents' | 'wrong'>('guess');
  const [hint, setHint] = useState(false);
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(LIVES);
  const [before, setBefore] = useState(best);
  const field = useRef<HTMLInputElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const over = lives <= 0;

  useEffect(() => {
    if (state === 'guess') field.current?.focus();
  }, [state, g]);

  const submit = () => {
    if (state !== 'guess' || !typed.trim()) return;
    const verdict = gapTyped(g, typed);
    if (verdict !== 'wrong') {
      sfx.correct();
      setScore(score + 1);
      setState(verdict);
      return;
    }
    sfx.wrong();
    shake(card.current, 10, 420);
    setState('wrong');
    addReview([g.point.id]);
    const left = lives - 1;
    setLives(left);
    if (left <= 0) {
      setBefore(best);
      if (score > best) window.setTimeout(() => (sfx.streak(), celebrateBig()), 500);
      recordBest(key, score, { reached: score / 2 });
    }
  };
  const next = () => {
    sfx.click();
    if (over) {
      setScore(0);
      setLives(LIVES);
    }
    setG(draw());
    setTyped('');
    setHint(false);
    setState('guess');
  };

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between">
        <p className="font-display text-sm text-ink-soft" aria-label={`${lives} vies restantes`}>
          {Array.from({ length: LIVES }, (_, i) => (
            <span key={i} className={i < lives ? '' : 'opacity-25 grayscale'}>
              ❤️
            </span>
          ))}
        </p>
        <p className="font-display text-sm text-ink-soft">
          Score <span className="font-serif text-2xl font-bold text-ink">{score}</span> · record {Math.max(best, over ? score : 0)}
        </p>
      </div>
      <div ref={card} className="page space-y-3 rounded-md p-5 text-center sm:p-7">
        <div key={g.key} className="animate-round-in">
          <GapSentence g={g} hole={state === 'guess'} />
        </div>
        <p className="text-sm text-ink-soft">« {g.ex.fr} »</p>
        {state === 'guess' &&
          (hint ? (
            <p className="text-sm">💡 La règle : {g.point.fr}</p>
          ) : (
            <button type="button" onClick={() => (sfx.click(), setHint(true))} className="btn-paper rounded-full px-3 py-1 text-xs font-semibold">
              💡 Indice : quelle règle ?
            </button>
          ))}
        {state !== 'guess' && (
          <div className="flex items-center justify-center gap-3">
            <TypedVerdict g={g} state={state} />
            <Say text={g.ex.es} />
          </div>
        )}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (state === 'guess') submit();
          else next();
        }}
        className="flex gap-2"
      >
        <input
          ref={field}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          disabled={state !== 'guess'}
          lang="es"
          placeholder="Ce qui va dans le trou…"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          name="es-grammar-fill"
          className={`min-w-0 flex-1 rounded-md border-2 bg-card px-4 py-3 text-lg outline-none focus:border-ink ${state === 'guess' ? 'border-rule-strong' : state === 'wrong' ? 'border-miss' : 'border-hit'}`}
        />
        {state === 'guess' ? (
          <button type="submit" disabled={!typed.trim()} className="btn-ink rounded-md px-5 font-display font-bold tracking-wider disabled:opacity-50">
            ↵
          </button>
        ) : (
          <button type="submit" autoFocus data-next className="btn-ink rounded-md px-5 font-display font-bold tracking-wider">
            {over ? 'Rejouer' : 'Suivante ↵'}
          </button>
        )}
      </form>
      {over && (
        <div className="animate-pop space-y-1 rounded-md border border-miss/50 bg-miss/10 p-5 text-center">
          <p className="font-display text-sm uppercase tracking-widest text-ink-soft">Plus de vies</p>
          <p className="font-serif text-5xl font-bold">{score}</p>
          {score > before ? <p className="font-display text-sm font-bold text-ochre">★ Nouveau record</p> : <p className="text-sm text-ink-soft">Record : {best}</p>}
        </div>
      )}
      {state !== 'guess' && <PointNote point={g.point} not={g.ex.es} />}
    </div>
  );
}

/**
 * The grammar review (/espagnol/grammaire/revision): the points kept (the missed ones go in by themselves), one of their
 * sentences each time, no clock, a miss doesn't end it. JLPT_LEARNED right in a row and a point is learned.
 */
function Review({ grammar }: { grammar: EsGrammar }) {
  const list = useProgress((s) => s.esGrammarReview);
  const review = useProgress((s) => s.reviewEsGrammar);
  const recent = useRef<string[]>([]);
  const draw = () => {
    const ids = Object.keys(useProgress.getState().esGrammarReview).filter((id) => gapsOf(grammar.byId.has(id) ? [grammar.byId.get(id)!] : []).length);
    if (!ids.length) return null;
    const fresh = ids.filter((id) => !recent.current.includes(id));
    const pool = fresh.length ? fresh : ids;
    const id = pool[Math.floor(Math.random() * pool.length)];
    recent.current = [id, ...recent.current].slice(0, Math.floor(ids.length / 2));
    const all = gapsOf([grammar.byId.get(id)!]);
    const g = all[Math.floor(Math.random() * all.length)];
    return { g, options: gapOptions(g) };
  };
  const [q, setQ] = useState(draw);
  const [picked, setPicked] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [state, setState] = useState<'guess' | 'right' | 'accents' | 'wrong'>('guess');
  const [right, setRight] = useState(0);
  const [wrong, setWrong] = useState(0);
  const [dayGift, setDayGift] = useState(0);
  const [typing, setTyping] = useState(() => localStorage.getItem(TYPING_KEY) === '1');
  const field = useRef<HTMLInputElement>(null);
  const arena = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (typing && state === 'guess') field.current?.focus();
  }, [typing, state, q]);

  if (!q) {
    return (
      <div className="page space-y-3 rounded-md p-8 text-center">
        <p className="font-serif text-5xl">🎉</p>
        <p className="font-display text-xl font-bold">{right ? 'Ta liste de grammaire est vide : tous les points sont appris !' : 'Ta liste de grammaire est vide.'}</p>
        <p className="text-sm text-ink-soft">Les points ratés dans Grammaire et Texte à trous arrivent ici, comme ceux que tu marques d&apos;une étoile.</p>
        <Link to="/espagnol" className="btn-ink inline-block rounded-md px-6 py-3 font-display font-bold tracking-wider">
          Retour à l&apos;espagnol
        </Link>
      </div>
    );
  }
  const toggleTyping = (on: boolean) => {
    sfx.click();
    setTyping(on);
    try {
      localStorage.setItem(TYPING_KEY, on ? '1' : '0');
    } catch {
      // Not remembered, that's all.
    }
  };
  const settle = (verdict: 'right' | 'accents' | 'wrong', choice: string | null) => {
    if (state !== 'guess') return;
    setPicked(choice);
    setState(verdict);
    const ok = verdict !== 'wrong';
    review(q.g.point.id, ok);
    // Each point's first right answer of the day pays its reward.
    setDayGift(ok ? useProgress.getState().payReviewDay('esGrammar', q.g.point.id) : 0);
    if (ok) (sfx.correct(), setRight(right + 1));
    else (sfx.wrong(), shake(arena.current, 10, 420), setWrong(wrong + 1));
  };
  const next = () => {
    setQ(draw());
    setPicked(null);
    setTyped('');
    setState('guess');
    setDayGift(0);
  };
  const learning = list[q.g.point.id] ?? 0;
  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between">
        <p className="font-serif text-lg italic text-ink-soft">Quel mot va dans le trou ?</p>
        <p className="font-display text-sm text-ink-soft">
          ✓ <span className="font-serif text-2xl font-bold text-ink">{right}</span> · ✗ {wrong} · {Object.keys(list).length} à apprendre
        </p>
      </div>
      {dayGift > 0 && (
        <p className="animate-pop text-center font-display text-sm font-bold text-hit">
          {dayGift > REVIEW_DAY_COINS
            ? `+${dayGift.toLocaleString('fr')} DleCoins — toute la liste révisée aujourd’hui ! (+${REVIEW_DAY_COINS} pour ce point, +${(dayGift - REVIEW_DAY_COINS).toLocaleString('fr')} de bonus)`
            : `+${REVIEW_DAY_COINS} DleCoins — la récompense du jour pour ce point`}
        </p>
      )}
      <div ref={arena} className="page relative space-y-3 rounded-md p-5 pt-9 text-center sm:p-7 sm:pt-9">
        <span className="absolute left-3 top-3 rounded-full border border-rule-strong px-2 py-0.5 font-display text-xs text-ink-faint">{q.g.point.level}</span>
        <span className="absolute right-3 top-3 font-display text-xs text-ink-faint" title={`${JLPT_LEARNED} bonnes réponses de suite et il est appris`}>
          {'●'.repeat(Math.min(learning, JLPT_LEARNED))}
          {'○'.repeat(Math.max(0, JLPT_LEARNED - learning))}
        </span>
        <div key={q.g.key} className="animate-round-in">
          <GapSentence g={q.g} hole={state === 'guess'} />
        </div>
        <p className="text-sm text-ink-soft">« {q.g.ex.fr} »</p>
        {state !== 'guess' && (
          <div className="flex items-center justify-center gap-3">
            {typing ? (
              <TypedVerdict g={q.g} state={state} />
            ) : (
              <p className={`animate-pop font-display text-sm font-bold ${state === 'wrong' ? 'text-coral' : 'text-hit'}`}>{state === 'wrong' ? '✗ Raté' : '✓ Juste'}</p>
            )}
            <Say text={q.g.ex.es} />
          </div>
        )}
      </div>
      <div className="flex items-center justify-center gap-2 text-sm">
        <span className="text-ink-faint">Répondre en</span>
        {[false, true].map((on) => (
          <button
            key={String(on)}
            type="button"
            aria-pressed={typing === on}
            onClick={() => toggleTyping(on)}
            className={`rounded-full border-2 px-3 py-1 font-semibold ${typing === on ? 'border-ink bg-ink text-paper' : 'border-rule-strong bg-card text-ink-soft hover:border-ink'}`}
          >
            {on ? '✍️ l’écrivant' : '☑ choisissant parmi quatre'}
          </button>
        ))}
      </div>
      {typing ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (state === 'guess') {
              if (typed.trim()) settle(gapTyped(q.g, typed), typed.trim());
            } else next();
          }}
          className="flex gap-2"
        >
          <input
            ref={field}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            disabled={state !== 'guess'}
            lang="es"
            placeholder="Ce qui va dans le trou…"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            name="es-grammar-review"
            className={`min-w-0 flex-1 rounded-md border-2 bg-card px-4 py-3 text-lg outline-none focus:border-ink ${state === 'guess' ? 'border-rule-strong' : state === 'wrong' ? 'border-miss' : 'border-hit'}`}
          />
          {state === 'guess' ? (
            <button type="submit" disabled={!typed.trim()} className="btn-ink rounded-md px-5 font-display font-bold tracking-wider disabled:opacity-50">
              ↵
            </button>
          ) : (
            <button type="submit" autoFocus data-next className="btn-ink rounded-md px-5 font-display font-bold tracking-wider">
              Suivante ↵
            </button>
          )}
        </form>
      ) : (
        <>
          <Options options={q.options} answer={q.g.answer} picked={picked} done={state !== 'guess'} onPick={(o) => settle(o === q.g.answer ? 'right' : 'wrong', o)} />
          {state !== 'guess' && (
            <div className="flex justify-end">
              <button type="button" autoFocus data-next onClick={next} className="btn-ink rounded-md px-6 py-3 font-display font-bold tracking-wider">
                Suivante ↵
              </button>
            </div>
          )}
        </>
      )}
      {state === 'wrong' && <p className="animate-pop text-center text-sm text-ink-soft">Pas cette fois : il reste dans ta liste et repart de zéro.</p>}
      {state !== 'guess' && <PointNote point={q.g.point} not={q.g.ex.es} />}
    </div>
  );
}

/** Accents and case aside, for the search. */
const folded = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

/** Toute la grammaire (/espagnol/grammaire): every point, by level and chapter, with its examples; a search and the levels to show. */
function AllGrammar({ grammar }: { grammar: EsGrammar }) {
  const [levels, setLevels] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const text = useMemo(() => new Map(grammar.points.map((p) => [p.id, folded([p.fr, p.es, ...p.examples.flatMap((e) => [e.es, e.fr ?? ''])].join(' '))])), [grammar]);
  const q = folded(query.trim());
  const shown = grammar.points.filter((p) => (!levels.length || levels.includes(p.level)) && (!q || text.get(p.id)!.includes(q)));
  const toggle = (l: string) => (sfx.click(), setLevels(levels.includes(l) ? levels.filter((x) => x !== l) : [...levels, l]));
  return (
    <div lang="fr" className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link to="/espagnol" className="font-display text-sm font-semibold tracking-wider text-ink-soft hover:text-ink">
          ← Espagnol
        </Link>
        <h1 className="text-4xl font-bold">📚 Toute la grammaire</h1>
        <p className="text-sm text-ink-soft">
          Les {grammar.points.length} points de grammaire du Plan Curricular de l&apos;Instituto Cervantes ({grammar.levels.join(', ')}), chacun avec ses exemples ; en couleur, ce que les jeux
          demandent. ☆ en met un dans ta liste de révision.
        </p>
      </div>
      <div className="page space-y-3 rounded-md p-4">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Chercher (ser, subjonctif, por…)"
          className="w-full rounded-md border-2 border-rule-strong bg-card px-3 py-2 outline-none focus:border-ink"
          autoComplete="off"
          spellCheck={false}
        />
        <div className="flex flex-wrap items-center gap-1.5 text-sm">
          {grammar.levels.map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={levels.includes(l)}
              onClick={() => toggle(l)}
              className={`rounded-full border-2 px-2.5 py-0.5 text-xs font-bold ${levels.includes(l) ? 'border-ink bg-ink text-paper' : 'border-rule-strong text-ink-soft'}`}
            >
              {l}
            </button>
          ))}
          <span className="text-xs text-ink-faint">
            {shown.length} point{shown.length > 1 ? 's' : ''}
            {!levels.length && ' · tous les niveaux'}
          </span>
        </div>
      </div>
      {grammar.levels
        .filter((l) => shown.some((p) => p.level === l))
        .map((l) => {
          const mine = shown.filter((p) => p.level === l);
          const chapters = [...new Set(mine.map((p) => p.chapter))];
          return (
            <section key={l} className="space-y-3">
              <h2 className="flex flex-wrap items-baseline gap-3 font-display text-2xl font-bold">
                {l} · {ES_LEVEL_NAME[l]}
                <Link to={`/espagnol/grammaire/${l.toLowerCase()}`} className="btn-paper rounded-full px-3 py-0.5 text-xs">
                  ✏️ Jouer
                </Link>
              </h2>
              {chapters.map((c) => (
                <div key={c} className="page rounded-md p-4">
                  <h3 className="mb-1 font-display text-sm font-bold uppercase tracking-widest text-ink-soft">{c}</h3>
                  <ul className="divide-y divide-rule">
                    {mine
                      .filter((p) => p.chapter === c)
                      .map((p) => (
                        <li key={p.id} className="py-2">
                          <div className="flex items-start gap-2">
                            <p className="min-w-0 flex-1 font-semibold">{p.fr}</p>
                            {p.examples.some((e) => e.gap) && <GrammarKeep id={p.id} small />}
                          </div>
                          <p lang="es" className="text-xs italic text-ink-faint">
                            {p.es}
                          </p>
                          {p.examples.length > 0 && (
                            <ul>
                              {p.examples.map((e, i) => (
                                <ExampleLine key={i} ex={e} />
                              ))}
                            </ul>
                          )}
                        </li>
                      ))}
                  </ul>
                </div>
              ))}
            </section>
          );
        })}
      {!shown.length && <p className="text-center text-sm text-ink-soft">Rien ne correspond.</p>}
      <p className="text-xs text-ink-faint">{grammar.source}.</p>
    </div>
  );
}

const MODES = {
  choice: { title: 'Grammaire', glyph: '✏️', help: (l: string) => `Les phrases du ${l} avec un trou à la place d'un point de grammaire, et leur traduction : choisis le mot qui va dedans parmi quatre (touches 1–4). De plus en plus vite, jusqu'à la première erreur ; chaque réponse montre la règle.` },
  fill: { title: 'Texte à trous', glyph: '🕳️', help: (l: string) => `Les phrases du ${l} avec un trou : écris ce qui va dedans (les accents peuvent manquer, sauf quand c'est l'accent que la règle demande). ${LIVES} vies, pas de chrono ; chaque réponse montre la règle.` },
};

/** /espagnol/grammaire (all of it), /espagnol/grammaire/revision, /espagnol/grammaire/:level (Grammaire), /espagnol/trous/:level (Texte à trous). */
export default function EspanolGrammar({ mode = 'choice' }: { mode?: 'choice' | 'fill' }) {
  const { level } = useParams();
  const [grammar, setGrammar] = useState<EsGrammar | null>(null);
  useEffect(() => {
    let live = true;
    void loadEsGrammar().then((g) => live && setGrammar(g));
    return () => {
      live = false;
    };
  }, []);
  if (!grammar) return <p className="text-center text-sm text-ink-soft">Chargement de la grammaire…</p>;
  if (!level) return <AllGrammar grammar={grammar} />;
  const back = (
    <Link to="/espagnol" className="font-display text-sm font-semibold tracking-wider text-ink-soft hover:text-ink">
      ← Espagnol
    </Link>
  );
  if (level === 'revision') {
    return (
      <div lang="fr" className="mx-auto max-w-2xl space-y-6">
        <div>
          {back}
          <h1 className="text-4xl font-bold">🔁 Révision de grammaire</h1>
          <p className="text-sm text-ink-soft">Les points de ta liste, une de leurs phrases à chaque fois : pas de chrono, et une erreur ne l&apos;arrête pas. {JLPT_LEARNED} bonnes réponses de suite et un point est appris.</p>
        </div>
        <Review grammar={grammar} />
        <p className="text-xs text-ink-faint">{SOURCE}.</p>
      </div>
    );
  }
  const l = level.toUpperCase();
  const gaps = grammar.levels.includes(l) ? gapsOf(grammar.points.filter((p) => p.level === l)) : [];
  if (!gaps.length) return <Navigate to="/espagnol" replace />;
  const m = MODES[mode];
  return (
    <div lang="fr" className="mx-auto max-w-2xl space-y-6">
      <div>
        {back}
        <h1 className="text-4xl font-bold">
          {m.glyph} {l} · {m.title}
        </h1>
        <p className="text-sm text-ink-soft">{m.help(l)}</p>
        <p className="mt-1 flex flex-wrap gap-2 text-sm">
          <Link to={mode === 'choice' ? `/espagnol/trous/${level}` : `/espagnol/grammaire/${level}`} className="btn-paper rounded-full px-3 py-1 font-display text-xs font-bold">
            {mode === 'choice' ? `${MODES.fill.glyph} ${MODES.fill.title}` : `${MODES.choice.glyph} ${MODES.choice.title}`}
          </Link>
          <Link to="/espagnol/grammaire" className="btn-paper rounded-full px-3 py-1 font-display text-xs font-bold">
            📚 Toute la grammaire
          </Link>
        </p>
      </div>
      {mode === 'choice' ? <ChoiceGame key={l} level={l} gaps={gaps} /> : <FillGame key={l} level={l} gaps={gaps} />}
      <p className="text-xs text-ink-faint">{SOURCE}.</p>
    </div>
  );
}

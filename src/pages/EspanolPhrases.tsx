import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { TimerBar } from '../boss/TimerBar';
import { familyOf, functionOf, isPrompt, loadEsPhrases, phraseQuestion, spoken, unbracket, type EsPhrase, type EsPhrases } from '../arcade/espanolPhrases';
import { ES_LEVEL_NAME } from '../arcade/espanolLevels';
import { celebrateBig, shake } from '../lib/fx';
import { sfx } from '../lib/sfx';
import { canSpeak, speakEs } from '../lib/spanishVoice';
import { streakSeconds } from '../lib/streak';
import { useProgress } from '../store/progress';

// The Spanish phrases (src/arcade/espanolPhrases.ts): the PCIC's Funciones, A1 to C2: all of them by level and function
// (/espagnol/phrases), and each level's game (/espagnol/phrases/a1). All in French but the Spanish.

/** Seconds per phrase: 15 at first, down to 5 at 50 right answers, 4 at 100, 3 at 200 (as every learning streak). */
const secondsFor = (streak: number) => streakSeconds(15, streak);
const SOURCE = 'Plan Curricular del Instituto Cervantes (Funciones) · français écrit par IA, à vérifier';

function useEsPhrases() {
  const [d, setD] = useState<EsPhrases | null>(null);
  useEffect(() => {
    let live = true;
    void loadEsPhrases().then((x) => live && setD(x));
    return () => {
      live = false;
    };
  }, []);
  return d;
}

/** 🔊: said by the browser's Spanish voice (nothing if it has none). */
function Say({ p }: { p: EsPhrase }) {
  if (!canSpeak()) return null;
  return (
    <button type="button" onClick={() => speakEs(spoken(p.es))} title="Écouter" aria-label="Écouter" className="shrink-0 rounded-full border-2 border-rule-strong bg-card px-2 py-0.5 text-sm hover:border-ink">
      🔊
    </button>
  );
}

/** A phrase's turns: one line, or an exchange (the other speaker's turn first, softer). */
function Turns({ turns, lang, className = '' }: { turns: string[]; lang: 'es' | 'fr'; className?: string }) {
  if (turns.length === 1)
    return (
      <span lang={lang} className={`block ${className}`}>
        {turns[0]}
      </span>
    );
  return (
    <span lang={lang} className={`flex flex-col ${className}`}>
      {turns.map((t, i) => (
        <span key={i} className={isPrompt(t) ? 'text-ink-faint' : ''}>
          — {unbracket(t)}
        </span>
      ))}
    </span>
  );
}

/** What a phrase is for: its function in French (and in the PCIC's Spanish). */
function FunctionName({ d, p }: { d: EsPhrases; p: EsPhrase }) {
  const own = d.names[p.fun];
  const parent = p.fun !== functionOf(p) ? d.names[functionOf(p)] : null;
  return (
    <p className="text-xs text-ink-soft">
      <span className="font-display font-bold">Pour</span> · {parent ? `${parent.fr} — ${own?.fr.toLowerCase()}` : own?.fr}{' '}
      <span lang="es" className="italic text-ink-faint">
        ({parent ? `${parent.es} — ${own?.es.toLowerCase()}` : own?.es})
      </span>
    </p>
  );
}

/** The four answers, keys 1–4. */
function Options({ q, picked, done, onPick }: { q: ReturnType<typeof phraseQuestion>; picked: string | null; done: boolean; onPick: (id: string) => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (done) return;
      const i = Number(e.key) - 1;
      if (i >= 0 && i < q.options.length) onPick(q.options[i].id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  const tone = (id: string) => (!done ? 'btn-paper' : id === q.phrase.id ? 'border-hit bg-hit/20' : id === picked ? 'border-miss bg-miss/20' : 'btn-paper opacity-60');
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {q.options.map((o, i) => (
        <button key={o.id} type="button" disabled={done} onClick={() => onPick(o.id)} className={`flex items-start gap-3 rounded-md border px-4 py-3 text-left text-base normal-case ${q.toFrench ? '' : 'font-serif text-lg font-semibold'} ${tone(o.id)}`}>
          <span className="pt-0.5 font-display text-xs text-ink-faint">{i + 1}</span>
          <Turns turns={q.toFrench ? o.fr : o.es} lang={q.toFrench ? 'fr' : 'es'} />
        </button>
      ))}
    </div>
  );
}

/** A level's game: a phrase, its translation among four (Spanish → French or French → Spanish), to the first mistake. */
function Game({ d, level }: { d: EsPhrases; level: string }) {
  const pool = useMemo(() => d.phrases.filter((p) => p.level === level), [d, level]);
  const key = `es:${level.toLowerCase()}-phrases`;
  const best = useProgress((s) => s.bests[key] ?? 0);
  const recordBest = useProgress((s) => s.recordBest);
  const recent = useRef<string[]>([]);
  const draw = () => {
    const q = phraseQuestion(pool, recent.current);
    recent.current = [q.phrase.id, ...recent.current].slice(0, Math.floor(pool.length / 2));
    return q;
  };
  const [q, setQ] = useState(draw);
  const [picked, setPicked] = useState<string | null>(null);
  const [state, setState] = useState<'guess' | 'right' | 'wrong'>('guess');
  const [score, setScore] = useState(0);
  const [before, setBefore] = useState(best);
  const arena = useRef<HTMLDivElement>(null);

  const pick = (id: string | null) => {
    if (state !== 'guess') return;
    setPicked(id);
    if (id === q.phrase.id) {
      sfx.correct();
      setScore(score + 1);
      setState('right');
      if (!q.toFrench) speakEs(spoken(q.phrase.es));
      return;
    }
    sfx.wrong();
    shake(arena.current, 10, 420);
    setState('wrong');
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
  // Enter goes on, without the mouse.
  useEffect(() => {
    if (state === 'guess') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      if (state === 'right') next();
      else restart();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between">
        <p className="font-serif text-lg italic text-ink-soft">{q.toFrench ? 'Que veut dire cette phrase ?' : 'Comment le dire en espagnol ?'}</p>
        <p className="font-display text-sm text-ink-soft">
          Série <span className="font-serif text-2xl font-bold text-ink">{score}</span> · record {Math.max(best, state === 'wrong' ? score : 0)}
        </p>
      </div>
      <TimerBar total={secondsFor(score) * 1000} running={state === 'guess'} resetKey={`${score}:${q.phrase.id}:${state === 'wrong'}`} onExpire={() => state === 'guess' && pick(null)} />
      <div ref={arena} className="page space-y-3 rounded-md p-5 text-center sm:p-7">
        <div key={q.phrase.id + q.toFrench} className="animate-round-in flex items-center justify-center gap-3">
          <Turns turns={q.toFrench ? q.phrase.es : q.phrase.fr} lang={q.toFrench ? 'es' : 'fr'} className={`text-left text-2xl sm:text-3xl ${q.toFrench ? 'font-serif' : ''}`} />
          {q.toFrench && <Say p={q.phrase} />}
        </div>
        {state !== 'guess' && (
          <p className={`animate-pop font-display text-sm font-bold ${state === 'right' ? 'text-hit' : 'text-coral'}`}>{state === 'right' ? '✓ Juste' : picked ? '✗ Raté' : '⏱ Temps écoulé'}</p>
        )}
      </div>
      <Options q={q} picked={picked} done={state !== 'guess'} onPick={pick} />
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
          <button type="button" autoFocus data-next onClick={restart} className="btn-ink rounded-md px-6 py-3 font-display font-bold tracking-wider">
            Rejouer
          </button>
        </div>
      )}
      {state !== 'guess' && (
        <div className="page space-y-2 rounded-md p-4">
          <div className="flex items-start gap-2">
            <Say p={q.phrase} />
            <div className="min-w-0 space-y-1">
              <Turns turns={q.phrase.es} lang="es" className="font-serif text-lg" />
              <Turns turns={q.phrase.fr} lang="fr" className="text-sm text-ink-soft" />
            </div>
          </div>
          <FunctionName d={d} p={q.phrase} />
        </div>
      )}
    </div>
  );
}

/** Every phrase of a level, family by family, function by function. */
function List({ d, level }: { d: EsPhrases; level: string }) {
  const mine = d.phrases.filter((p) => p.level === level);
  const families = [...new Set(mine.map(familyOf))];
  return (
    <div className="space-y-6">
      {families.map((f) => {
        const inF = mine.filter((p) => familyOf(p) === f);
        const funs = [...new Set(inF.map((p) => p.fun))];
        return (
          <section key={f} className="space-y-3">
            <h2 className="font-display text-sm font-bold uppercase tracking-widest text-ink-soft">
              {f}. {d.names[f]?.fr}
            </h2>
            {funs.map((fun) => {
              const p0 = inF.find((p) => p.fun === fun)!;
              return (
                <div key={fun} className="page space-y-1 rounded-md p-4">
                  <FunctionName d={d} p={p0} />
                  <ul className="divide-y divide-rule">
                    {inF
                      .filter((p) => p.fun === fun)
                      .map((p) => (
                        <li key={p.id} className="flex items-start gap-2 py-1.5">
                          <Say p={p} />
                          <span className="min-w-0 space-y-0.5">
                            <Turns turns={p.es} lang="es" className="font-serif text-lg" />
                            <Turns turns={p.fr} lang="fr" className="text-sm text-ink-soft" />
                          </span>
                        </li>
                      ))}
                  </ul>
                </div>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}

export default function EspanolPhrases() {
  const { level: raw } = useParams();
  const d = useEsPhrases();
  const [listLevel, setListLevel] = useState<string | null>(null);
  if (!d) return <p className="text-ink-soft">Chargement…</p>;
  if (raw) {
    const level = raw.toUpperCase();
    if (!d.levels.includes(level)) return <Navigate to="/espagnol/phrases" replace />;
    return (
      <div lang="fr" className="mx-auto max-w-2xl space-y-6">
        <div>
          <Link to="/espagnol" className="font-display text-sm font-semibold tracking-wider text-ink-soft hover:text-ink">
            ← Espagnol
          </Link>
          <h1 className="text-4xl font-bold">💬 Phrases · {level}</h1>
          <p className="text-sm text-ink-soft">
            Une phrase de tous les jours, sa traduction parmi quatre (ou l&apos;inverse) : de plus en plus vite, jusqu&apos;à la première erreur. Touches 1–4 pour répondre, Entrée pour
            continuer.
          </p>
        </div>
        <Game key={level} d={d} level={level} />
        <p className="text-xs text-ink-faint">{SOURCE}.</p>
      </div>
    );
  }
  const level = listLevel ?? d.levels[0];
  const count = d.phrases.filter((p) => p.level === level).length;
  return (
    <div lang="fr" className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link to="/espagnol" className="font-display text-sm font-semibold tracking-wider text-ink-soft hover:text-ink">
          ← Espagnol
        </Link>
        <h1 className="text-4xl font-bold">💬 Toutes les phrases</h1>
        <p className="text-sm text-ink-soft">
          Les phrases du Plan Curricular de l&apos;Instituto Cervantes pour saluer, demander, remercier, donner son avis… ({d.levels.join(', ')}), rangées par ce qu&apos;elles servent à
          faire. 🔊 pour les entendre.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {d.levels.map((l) => (
          <button key={l} type="button" onClick={() => setListLevel(l)} className={`rounded-full px-3 py-1 font-display text-sm font-bold ${l === level ? 'btn-ink' : 'btn-paper'}`}>
            {l}
          </button>
        ))}
        <span className="text-sm text-ink-faint">
          {count} phrases · {ES_LEVEL_NAME[level]}
        </span>
        <Link to={`/espagnol/phrases/${level.toLowerCase()}`} className="btn-accent ml-auto rounded-md px-4 py-1.5 font-display text-sm font-bold">
          ▶ Jouer
        </Link>
      </div>
      <List d={d} level={level} />
      <p className="text-xs text-ink-faint">{SOURCE}.</p>
    </div>
  );
}

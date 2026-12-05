import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { TimerBar } from '../boss/TimerBar';
import { PHRASE_THEMES, PHRASES_SOURCE, phraseKey, phraseQuestion, phraseTheme, type Phrase, type PhraseQuestion, type PhraseTheme } from '../arcade/jlptPhrases';
import { celebrateBig, shake } from '../lib/fx';
import { sfx } from '../lib/sfx';
import { useProgress } from '../store/progress';

// All in French: the deck's translations are French (the owner's deck).
/** Seconds to pick the translation: a phrase takes longer to read than a word. */
const SECONDS = 30;
/** Phrases not asked again within this many questions (half the theme at most). */
const MEMORY = 30;

let playing: HTMLAudioElement | null = null;
/** Plays a phrase's recording (stopping the one before). */
function say(p: Phrase) {
  playing?.pause();
  playing = new Audio(p.audio);
  playing.play().catch(() => {});
}

function SayButton({ phrase, big }: { phrase: Phrase; big?: boolean }) {
  return (
    <button
      type="button"
      onClick={() => say(phrase)}
      title="Écouter"
      aria-label="Écouter"
      className={`rounded-full border-2 border-rule-strong bg-card hover:border-ink ${big ? 'px-4 py-1.5 text-xl' : 'px-2 py-0.5 text-sm'}`}
    >
      🔊
    </button>
  );
}

/** The phrase once its question is over: the Japanese, its reading under it, its translation. */
function PhraseLine({ phrase }: { phrase: Phrase }) {
  return (
    <li className="flex items-start gap-3 border-b border-rule py-2 last:border-0">
      <SayButton phrase={phrase} />
      <div className="min-w-0 flex-1">
        <p lang="ja" className="whitespace-pre-line font-serif text-lg font-bold">
          {phrase.text}
        </p>
        {phrase.reading && (
          <p lang="ja" className="whitespace-pre-line text-sm text-ink-soft">
            {phrase.reading}
          </p>
        )}
        <p className="whitespace-pre-line text-sm text-ink-faint">{phrase.fr}</p>
      </div>
    </li>
  );
}

function Game({ theme }: { theme: PhraseTheme }) {
  const key = phraseKey(theme.id);
  const best = useProgress((s) => s.bests[key] ?? 0);
  const recordBest = useProgress((s) => s.recordBest);
  const recent = useRef<string[]>([]);
  const draw = () => {
    const q = phraseQuestion(theme, new Set(recent.current));
    recent.current = [q.phrase.id, ...recent.current].slice(0, Math.min(MEMORY, Math.floor(theme.phrases.length / 2)));
    return q;
  };
  const [q, setQ] = useState<PhraseQuestion>(draw);
  const [picked, setPicked] = useState<string | null>(null);
  const [state, setState] = useState<'guess' | 'right' | 'wrong'>('guess');
  const [score, setScore] = useState(0);
  const [seen, setSeen] = useState<Phrase[]>([]);
  const arena = useRef<HTMLDivElement>(null);

  const next = () => {
    sfx.click();
    setQ(draw());
    setPicked(null);
    setState('guess');
  };
  const answer = (choice: string | null) => {
    if (state !== 'guess') return;
    setPicked(choice);
    setSeen((s) => [...s, q.phrase]);
    // Once it's over, the phrase is heard: that's how it sounds.
    say(q.phrase);
    if (choice === q.phrase.fr) {
      sfx.correct();
      setState('right');
      setScore(score + 1);
      return;
    }
    sfx.wrong();
    shake(arena.current, 10, 420);
    setState('wrong');
    if (score > best) window.setTimeout(() => (sfx.streak(), celebrateBig()), 500);
    recordBest(key, score, { reached: score / 2 });
  };
  const restart = () => {
    setScore(0);
    setSeen([]);
    next();
  };

  // 1–4 pick an answer; Enter or Space go on once it's over (a new streak after a miss, on another phrase).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      // A focused button (🔊, Rejouer) answers the key itself.
      if (state !== 'guess' && (e.key === 'Enter' || e.key === ' ') && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        if (state === 'right') next();
        else restart();
        return;
      }
      const i = Number(e.key) - 1;
      if (state === 'guess' && i >= 0 && i < q.options.length) answer(q.options[i]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const tone = (o: string) => {
    if (state === 'guess') return 'btn-paper';
    if (o === q.phrase.fr) return 'border-hit bg-hit/20';
    if (o === picked) return 'border-miss bg-miss/20';
    return 'btn-paper opacity-60';
  };

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between">
        <p className="font-serif text-lg italic text-ink-soft">Que veut dire cette phrase ?</p>
        <p className="font-display text-sm text-ink-soft">
          Série <span className="font-serif text-2xl font-bold text-ink">{score}</span> · record {Math.max(best, state === 'wrong' ? score : 0)}
        </p>
      </div>
      <TimerBar total={SECONDS * 1000} running={state === 'guess'} resetKey={`${score}:${q.phrase.id}:${state === 'wrong'}`} onExpire={() => state === 'guess' && answer(null)} />
      <div ref={arena} className="page relative flex flex-col items-center gap-3 rounded-md p-6 text-center sm:p-8">
        {theme.id === 'all' && (
          <span className="absolute left-3 top-3 rounded-full border border-rule-strong px-2 py-0.5 font-display text-xs text-ink-faint">
            {PHRASE_THEMES.find((t) => t.id === q.phrase.theme)?.title}
          </span>
        )}
        <p key={q.phrase.id} lang="ja" className="animate-round-in whitespace-pre-line font-serif text-3xl font-bold leading-snug sm:text-4xl">
          {q.phrase.text}
        </p>
        {/* Once it's over: the reading under it, and what it means. */}
        {state !== 'guess' && (
          <>
            {q.phrase.reading && (
              <p lang="ja" className="animate-pop whitespace-pre-line text-lg text-ink-soft">
                {q.phrase.reading}
              </p>
            )}
            <p className="animate-pop whitespace-pre-line text-sm text-ink-faint">{q.phrase.fr}</p>
          </>
        )}
        <SayButton phrase={q.phrase} big />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {q.options.map((o, i) => (
          <button
            key={o}
            type="button"
            disabled={state !== 'guess'}
            onClick={() => answer(o)}
            className={`flex items-center gap-3 rounded-md border px-4 py-3 text-left font-semibold normal-case ${tone(o)}`}
          >
            <span className="text-xs text-ink-faint">{i + 1}</span>
            <span className="whitespace-pre-line">{o}</span>
          </button>
        ))}
      </div>
      {state === 'right' && (
        <div className="text-center">
          <button type="button" autoFocus onClick={next} className="btn-ink rounded-md px-6 py-3 font-display font-bold tracking-wider">
            Suivante ↵
          </button>
        </div>
      )}
      {state === 'wrong' && (
        <>
          <div className="animate-pop space-y-3 rounded-md border border-miss/50 bg-miss/10 p-5 text-center">
            <p className="font-display text-sm uppercase tracking-widest text-ink-soft">{picked ? 'Série terminée' : 'Temps écoulé'}</p>
            <p className="font-serif text-5xl font-bold">{score}</p>
            {score > best ? <p className="font-display text-sm font-bold text-ochre">★ Nouveau record</p> : <p className="text-sm text-ink-soft">Record : {best}</p>}
            <button type="button" onClick={restart} className="btn-ink rounded-md px-6 py-3 font-display font-bold tracking-wider">
              Rejouer
            </button>
          </div>
          <div className="page rounded-md p-4">
            <p className="font-display text-sm uppercase tracking-widest text-ink-faint">Les phrases de cette série</p>
            <ul>
              {seen.map((p, i) => (
                <PhraseLine key={`${p.id}:${i}`} phrase={p} />
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}

/** /jlpt-phrases/:theme — a theme of the deck: a phrase, its translation from four, as long as the streak lasts. */
export default function JlptPhrases() {
  const { theme: id } = useParams();
  const theme = phraseTheme(id);
  if (!theme) return <Navigate to="/jlpt" replace />;
  return (
    <div lang="fr" className="mx-auto max-w-2xl space-y-5">
      <div>
        <Link to="/jlpt" className="font-display text-sm font-semibold tracking-wider text-ink-soft hover:text-ink">
          ← Japonais
        </Link>
        <h1 className="text-4xl font-bold leading-tight sm:text-5xl">
          {theme.icon} {theme.title}
        </h1>
        <p className="text-sm text-ink-soft">
          Vie quotidienne · {theme.phrases.length} expressions. Lis la phrase (ou écoute-la), choisis sa traduction parmi quatre : la série dure tant que tu ne te trompes pas.
        </p>
      </div>
      <Game key={theme.id} theme={theme} />
      <p className="text-xs text-ink-faint">{PHRASES_SOURCE}</p>
    </div>
  );
}

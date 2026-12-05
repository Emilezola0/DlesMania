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
  const [count, setCount] = useState({ right: 0, wrong: 0 });
  /** The streak a miss just ended, to show it, and whether it beat the record. */
  const [ended, setEnded] = useState({ n: 0, record: false });
  /** The phrases missed so far, latest first, to learn them. */
  const [missed, setMissed] = useState<Phrase[]>([]);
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
    // Once it's over, the phrase is heard: that's how it sounds.
    say(q.phrase);
    if (choice === q.phrase.fr) {
      sfx.correct();
      setState('right');
      setScore(score + 1);
      setCount((c) => ({ ...c, right: c.right + 1 }));
      return;
    }
    // A miss ends the streak, not the game (the owner's call): the next phrase comes, another one.
    sfx.wrong();
    shake(arena.current, 10, 420);
    setState('wrong');
    setCount((c) => ({ ...c, wrong: c.wrong + 1 }));
    setMissed((m) => [q.phrase, ...m.filter((p) => p.id !== q.phrase.id)]);
    setEnded({ n: score, record: score > best });
    if (score > best) window.setTimeout(() => (sfx.streak(), celebrateBig()), 500);
    if (score) recordBest(key, score, { reached: score / 2 });
    setScore(0);
  };

  /** Starts the game over: counts, streak and missed list back to nothing (the record stays). */
  const restart = () => {
    if (count.right + count.wrong && !window.confirm('Recommencer la partie ? Les compteurs et la liste des phrases ratées repartent de zéro (ton record est gardé).')) return;
    setCount({ right: 0, wrong: 0 });
    setScore(0);
    setEnded({ n: 0, record: false });
    setMissed([]);
    recent.current = [];
    next();
  };

  // 1–4 pick an answer; Enter or Space go on to another phrase once it's over.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      // A focused button (🔊, Rejouer) answers the key itself.
      if (state !== 'guess' && (e.key === 'Enter' || e.key === ' ') && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        next();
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
          ✓ {count.right} · ✗ {count.wrong} · Série <span className="font-serif text-2xl font-bold text-ink">{score}</span> · record {Math.max(best, ended.n)}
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
      {state !== 'guess' && (
        <div className="space-y-2 text-center">
          {state === 'wrong' && (
            <p className="animate-pop text-sm text-ink-soft">
              {picked ? 'Raté' : 'Temps écoulé'}
              {ended.n > 0 && <> — série terminée à {ended.n}{ended.record ? ' · ★ nouveau record' : ''}</>}. Elle reviendra plus tard.
            </p>
          )}
          <button type="button" autoFocus onClick={next} className="btn-ink rounded-md px-6 py-3 font-display font-bold tracking-wider">
            Suivante ↵
          </button>
        </div>
      )}
      <div className="text-right">
        <button type="button" onClick={restart} className="text-xs text-ink-faint underline hover:text-ink">
          Recommencer la partie
        </button>
      </div>
      {missed.length > 0 && (
        <div className="page rounded-md p-4">
          <p className="font-display text-sm uppercase tracking-widest text-ink-faint">Les phrases ratées ({missed.length})</p>
          <ul>
            {missed.map((p) => (
              <PhraseLine key={p.id} phrase={p} />
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** /jlpt-phrases/:theme — a theme of the deck: a phrase, its translation from four, on and on, a miss ending only the streak. */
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
          Vie quotidienne · {theme.phrases.length} expressions. Lis la phrase (ou écoute-la), choisis sa traduction parmi quatre : une erreur coupe la série, pas la partie : la phrase ratée reviendra plus tard.
        </p>
      </div>
      <Game key={theme.id} theme={theme} />
      <p className="text-xs text-ink-faint">{PHRASES_SOURCE}</p>
    </div>
  );
}

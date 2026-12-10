import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { TimerBar } from '../boss/TimerBar';
import {
  ES_LEVELS,
  ES_LEVEL_NAME,
  ES_SOURCE,
  ES_THEMES,
  ES_THEME_INFO,
  ES_WORDS,
  GENDER_NAME,
  canSpeak,
  esCustomDeck,
  esDeck,
  esEntry,
  esOfTheDay,
  esReviewDeck,
  esTypedRight,
  nextEsQuestion,
  shortMeaning,
  speakEs,
  withArticle,
  type EsDeck,
  type EsEntry,
  type EsQuestion,
} from '../arcade/espanol';
import { streakSeconds } from '../lib/streak';
import { todayKey } from '../lib/date';
import { celebrateBig, shake } from '../lib/fx';
import { sfx } from '../lib/sfx';
import { JLPT_LEARNED, REVIEW_DAY_COINS, useProgress } from '../store/progress';
import { EsExtraRows } from '../components/EsExtras';
import { EsGrammarCards, EsGrammarLink, EsGrammarReviewBox } from '../components/EsGrammarRows';
import { EsPhraseCard, EsPhrasesLink } from '../components/EsPhraseRows';

// The « Espagnol » section (src/arcade/espanol.ts): all in French but the Spanish. Built like the Japanese one.

/** How long a right answer stays shown before the next question. */
const REVEAL_MS = 900;
/** Words not drawn again within this many questions (fewer in a short list). */
const MEMORY = 40;
/** Seconds per question: 12 at first, down to 5 at 50 right answers, 4 at 100, 3 at 200 (as the Japanese decks). */
const secondsFor = (streak: number) => streakSeconds(12, streak);
const TYPING_KEY = 'omnidle-es-review-typing';
const CUSTOM_KEY = 'omnidle-es-custom';

/** 🔊: the word said by the browser's Spanish voice (nothing shown if it has none). */
export function SayButton({ text, big }: { text: string; big?: boolean }) {
  if (!canSpeak()) return null;
  return (
    <button
      type="button"
      onClick={() => speakEs(text)}
      title="Écouter"
      aria-label="Écouter"
      className={`rounded-full border-2 border-rule-strong bg-card hover:border-ink ${big ? 'px-4 py-1.5 text-xl' : 'px-2 py-0.5 text-sm'}`}
    >
      🔊
    </button>
  );
}

/** The star that puts a word on the Spanish review list, or takes it off. */
export function EsKeep({ id, label }: { id: string; label?: string }) {
  const kept = useProgress((s) => id in s.esReview);
  const add = useProgress((s) => s.addEsReview);
  const remove = useProgress((s) => s.removeEsReview);
  return (
    <button
      type="button"
      onClick={() => (kept ? remove(id) : add([id]))}
      aria-pressed={kept}
      title={label === '' ? (kept ? 'Dans ma liste de révision (retirer)' : 'Ajouter à ma liste de révision') : undefined}
      className={`rounded-full border px-3 py-1 font-display text-xs font-bold transition ${kept ? 'border-ochre bg-ochre/15 text-ochre' : 'border-rule-strong text-ink-soft hover:text-ink'}`}
    >
      {label !== undefined ? (
        <span lang="es">
          {kept ? '★' : '☆'}
          {label && ` ${label}`}
        </span>
      ) : kept ? (
        '★ Dans ma liste de révision'
      ) : (
        '☆ Ajouter à ma liste de révision'
      )}
    </button>
  );
}

/** A word on a line: its Spanish (with its article), 🔊, its French, its level and its star. */
export function WordLine({ e, level = true }: { e: EsEntry; level?: boolean }) {
  return (
    <li className="flex items-center gap-3 border-b border-rule py-2 last:border-0">
      <SayButton text={withArticle(e)} />
      <span className="min-w-0 flex-1">
        <span lang="es" className="font-serif text-lg font-bold">
          {withArticle(e)}
        </span>
        <span className="block text-sm text-ink-soft">
          {e.meaning}
          {level && <span className="text-xs text-ink-faint"> · {e.level}</span>}
        </span>
      </span>
      <EsKeep id={e.id} label="" />
    </li>
  );
}

/** Every word of a run, each starrable onto the review list. */
function RunWords({ entries }: { entries: EsEntry[] }) {
  const add = useProgress((s) => s.addEsReview);
  const list = useProgress((s) => s.esReview);
  const unique = entries.filter((e, i) => entries.findIndex((x) => x.id === e.id) === i);
  const all = unique.every((e) => e.id in list);
  return (
    <section className="page animate-pop space-y-3 rounded-md p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-display font-bold">
          Cette partie : {unique.length} mot{unique.length > 1 ? 's' : ''}
        </p>
        <button type="button" disabled={all} onClick={() => add(unique.map((e) => e.id))} className="btn-paper rounded-md px-3 py-1 text-sm font-semibold disabled:opacity-50">
          {all ? '★ Tous dans ta liste de révision' : '☆ Tous dans ma liste de révision'}
        </button>
      </div>
      <ul>
        {unique.map((e) => (
          <WordLine key={e.id} e={e} />
        ))}
      </ul>
    </section>
  );
}

/**
 * A deck's quiz. A level or theme deck is a streak against the clock, over at the first mistake (the word goes on the
 * review list); the review deck has no clock and goes on after a miss: JLPT_LEARNED right in a row and a word is learned.
 */
function Game({ deck }: { deck: EsDeck }) {
  const review = deck.kind === 'review';
  const key = `es:${deck.id}`;
  const best = useProgress((s) => s.bests[key] ?? 0);
  const recordBest = useProgress((s) => s.recordBest);
  const addReview = useProgress((s) => s.addEsReview);
  const reviewEs = useProgress((s) => s.reviewEs);
  const list = useProgress((s) => s.esReview);
  const recent = useRef<string[]>([]);
  const draw = () => {
    const d = review ? esReviewDeck(Object.keys(useProgress.getState().esReview)) : deck;
    if (!d.entries.length) return null;
    const q = nextEsQuestion(d, new Set(recent.current));
    recent.current = [q.entry.id, ...recent.current].slice(0, Math.min(MEMORY, Math.floor(d.entries.length / 2)));
    return q;
  };
  const [q, setQ] = useState<EsQuestion | null>(() => draw());
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [missed, setMissed] = useState(0);
  const [seen, setSeen] = useState<EsEntry[]>([]);
  const [state, setState] = useState<'guess' | 'right' | 'wrong'>('guess');
  const [dayGift, setDayGift] = useState(0);
  const arena = useRef<HTMLDivElement>(null);
  const [typing, setTyping] = useState(() => review && localStorage.getItem(TYPING_KEY) === '1');
  const [typed, setTyped] = useState('');
  const field = useRef<HTMLInputElement>(null);
  const toggleTyping = (on: boolean) => {
    sfx.click();
    setTyping(on);
    try {
      localStorage.setItem(TYPING_KEY, on ? '1' : '0');
    } catch {
      // Not remembered, that's all.
    }
  };

  const next = () => {
    setQ(draw());
    setPicked(null);
    setTyped('');
    setState('guess');
    setDayGift(0);
  };
  const over = () => q && speakEs(withArticle(q.entry));
  const fail = (choice: string | null) => {
    if (!q) return;
    sfx.wrong();
    shake(arena.current, 10, 420);
    setPicked(choice);
    setState('wrong');
    setSeen((s) => [...s, q.entry]);
    over();
    if (review) {
      reviewEs(q.entry.id, false);
      setMissed((m) => m + 1);
      return;
    }
    addReview([q.entry.id]);
    if (score > best) window.setTimeout(() => (sfx.streak(), celebrateBig()), 500);
    recordBest(key, score, { reached: score / 2 });
  };
  const win = (choice: string) => {
    if (!q) return;
    sfx.correct();
    setPicked(choice);
    setState('right');
    setScore(score + 1);
    setSeen((s) => [...s, q.entry]);
    if (review) {
      reviewEs(q.entry.id, true);
      setDayGift(useProgress.getState().payReviewDay('es', q.entry.id));
    }
    window.setTimeout(next, REVEAL_MS);
  };
  const answer = (choice: string) => {
    if (!q || state !== 'guess') return;
    if (choice !== q.answer) return fail(choice);
    win(choice);
  };
  const submitTyped = () => {
    if (!q || state !== 'guess' || !typed.trim()) return;
    if (!esTypedRight(q.entry, q.ask, typed)) return fail(typed.trim());
    win(q.answer);
  };
  const restart = () => {
    sfx.click();
    setScore(0);
    setMissed(0);
    setSeen([]);
    next();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!q || typing) return;
      const i = Number(e.key) - 1;
      if (i >= 0 && i < q.options.length) answer(q.options[i]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  useEffect(() => {
    if (typing && state === 'guess') field.current?.focus();
  }, [typing, state, q]);

  if (!q) {
    return (
      <div className="page space-y-3 rounded-md p-8 text-center">
        <p className="font-serif text-5xl">🎉</p>
        <p className="font-display text-xl font-bold">{score ? 'Ta liste de révision est vide : tous les mots sont appris !' : 'Ta liste de révision est vide.'}</p>
        <p className="text-sm text-ink-soft">Les mots ratés dans les autres paquets arrivent ici, comme ceux que tu marques d&apos;une étoile.</p>
        <Link to="/espagnol" className="btn-ink inline-block rounded-md px-6 py-3 font-display font-bold tracking-wider">
          Retour aux paquets
        </Link>
      </div>
    );
  }

  const tone = (o: string) => {
    if (state === 'guess') return 'btn-paper';
    if (o === q.answer) return 'border-hit bg-hit/20';
    if (o === picked) return 'border-miss bg-miss/20';
    return 'btn-paper opacity-60';
  };
  const learning = list[q.entry.id] ?? 0;
  const spanishAsked = q.ask === 'spanish';
  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between">
        <p className="font-serif text-lg italic text-ink-soft">{spanishAsked ? 'Comment le dit-on en espagnol ?' : 'Que veut dire ce mot ?'}</p>
        {review ? (
          <p className="font-display text-sm text-ink-soft">
            ✓ <span className="font-serif text-2xl font-bold text-ink">{score}</span> · ✗ {missed} · {Object.keys(list).length} à apprendre
          </p>
        ) : (
          <p className="font-display text-sm text-ink-soft">
            Série <span className="font-serif text-2xl font-bold text-ink">{score}</span> · record {Math.max(best, state === 'wrong' ? score : 0)}
          </p>
        )}
      </div>
      {dayGift > 0 && (
        <p className="animate-pop text-center font-display text-sm font-bold text-hit">
          {dayGift > REVIEW_DAY_COINS
            ? `+${dayGift.toLocaleString('fr')} DleCoins — toute la liste révisée aujourd’hui ! (+${REVIEW_DAY_COINS} pour ce mot, +${(dayGift - REVIEW_DAY_COINS).toLocaleString('fr')} de bonus)`
            : `+${REVIEW_DAY_COINS} DleCoins — la récompense du jour pour ce mot`}
        </p>
      )}
      {!review && <TimerBar total={secondsFor(score) * 1000} running={state === 'guess'} resetKey={`${score}:${q.entry.id}:${state === 'wrong'}`} onExpire={() => state === 'guess' && fail(null)} />}
      <div ref={arena} className="page relative flex flex-col items-center gap-2 rounded-md p-6 text-center sm:p-8">
        {deck.level === 'All' && <span className="absolute left-3 top-3 rounded-full border border-rule-strong px-2 py-0.5 font-display text-xs text-ink-faint">{q.entry.level}</span>}
        {review && (
          <span className="absolute right-3 top-3 font-display text-xs text-ink-faint" title={`${JLPT_LEARNED} bonnes réponses de suite et il est appris`}>
            {'●'.repeat(learning)}
            {'○'.repeat(Math.max(0, JLPT_LEARNED - learning))}
          </span>
        )}
        {spanishAsked ? (
          <p key={q.entry.id} className="animate-round-in font-serif text-4xl font-bold leading-tight sm:text-5xl">
            {shortMeaning(q.entry.meaning)}
          </p>
        ) : (
          <p key={q.entry.id} lang="es" className="animate-round-in font-serif text-5xl font-bold leading-tight sm:text-6xl">
            {withArticle(q.entry)}
          </p>
        )}
        {/* Once over: the Spanish and its French, and how it sounds. */}
        {state !== 'guess' && (
          <>
            {spanishAsked && (
              <p lang="es" className="animate-pop font-serif text-2xl font-bold">
                {withArticle(q.entry)}
              </p>
            )}
            <p className="animate-pop text-sm text-ink-faint">
              {q.entry.meaning}
              {q.entry.gender && ` · ${GENDER_NAME[q.entry.gender]}`}
            </p>
          </>
        )}
        <div className="flex items-center gap-2">
          {(!spanishAsked || state !== 'guess') && <SayButton text={withArticle(q.entry)} />}
          <EsKeep id={q.entry.id} />
        </div>
      </div>
      {review && (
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
      )}
      {typing ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitTyped();
          }}
          className="space-y-2"
        >
          <div className="flex gap-2">
            <input
              ref={field}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              disabled={state !== 'guess'}
              lang={spanishAsked ? 'es' : 'fr'}
              placeholder={spanishAsked ? 'Le mot en espagnol (accents facultatifs)…' : 'Ce qu’il veut dire, en français…'}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              name="es-answer"
              className={`min-w-0 flex-1 rounded-md border-2 bg-card px-4 py-3 text-lg outline-none focus:border-ink ${state === 'right' ? 'border-hit' : state === 'wrong' ? 'border-miss' : 'border-rule-strong'}`}
            />
            <button type="submit" disabled={state !== 'guess' || !typed.trim()} className="btn-ink rounded-md px-5 font-display font-bold tracking-wider disabled:opacity-50">
              ↵
            </button>
          </div>
          {state === 'wrong' && (
            <p className="animate-pop text-center text-sm">
              <span className="text-ink-faint">La réponse : </span>
              <span lang={spanishAsked ? 'es' : undefined} className="font-semibold">
                {q.answer}
              </span>
            </p>
          )}
        </form>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {q.options.map((o, i) => (
            <button
              key={o}
              type="button"
              lang={spanishAsked ? 'es' : undefined}
              disabled={state !== 'guess'}
              onClick={() => answer(o)}
              className={`flex items-center gap-3 rounded-md border px-4 py-3 text-left font-display font-semibold normal-case ${tone(o)}`}
            >
              <span className="text-xs text-ink-faint">{i + 1}</span>
              <span className={spanishAsked ? 'text-lg' : ''}>{o}</span>
            </button>
          ))}
        </div>
      )}
      {state === 'wrong' &&
        (review ? (
          <div className="animate-pop flex items-center justify-between gap-3 rounded-md border border-miss/50 bg-miss/10 p-4">
            <p className="text-sm text-ink-soft">Pas cette fois : il reste dans ta liste et repart de zéro.</p>
            <button type="button" data-next onClick={next} className="btn-ink rounded-md px-5 py-2 font-display font-bold tracking-wider">
              Suivant ↵
            </button>
          </div>
        ) : (
          <div className="animate-pop space-y-3 rounded-md border border-miss/50 bg-miss/10 p-5 text-center">
            <p className="font-display text-sm uppercase tracking-widest text-ink-soft">{picked ? 'Série terminée' : 'Temps écoulé'}</p>
            <p className="font-serif text-5xl font-bold">{score}</p>
            {score > best ? <p className="font-display text-sm font-bold text-ochre">★ Nouveau record</p> : <p className="text-sm text-ink-soft">Record : {best}</p>}
            <p className="text-xs text-ink-faint">
              <span lang="es">{withArticle(q.entry)}</span> est maintenant dans ta liste de révision.
            </p>
            <button type="button" onClick={restart} className="btn-ink rounded-md px-6 py-3 font-display font-bold tracking-wider">
              Rejouer
            </button>
          </div>
        ))}
      {state === 'wrong' && !review && seen.length > 0 && <RunWords entries={seen} />}
    </div>
  );
}

/** A deck's card on the hub. */
function DeckCard({ deck, glyph, title, sub }: { deck: EsDeck; glyph: string; title: string; sub?: string }) {
  const best = useProgress((s) => s.bests[`es:${deck.id}`] ?? 0);
  return (
    <li>
      <Link to={`/espagnol/${deck.id}`} className="page flex h-full flex-col gap-1 rounded-md p-5 ring-2 ring-accent/40 transition hover:-translate-y-0.5">
        <span className="font-serif text-3xl font-bold">{glyph}</span>
        <span className="font-display text-lg font-bold">{title}</span>
        <span className="text-xs text-ink-faint">
          {sub ?? `${deck.entries.length} mots`}
          {best > 0 && ` · record ${best}`}
        </span>
      </Link>
    </li>
  );
}

/** A level's dictation (src/pages/EspanolDictee.tsx): a word said, to write. */
function DictationCard({ level }: { level: string }) {
  const id = level.toLowerCase();
  const best = useProgress((s) => s.bests[`es:${id}-dictee`] ?? 0);
  return (
    <li>
      <Link to={`/espagnol/dictee/${id}`} className="page flex h-full flex-col gap-1 rounded-md p-5 ring-2 ring-accent/40 transition hover:-translate-y-0.5">
        <span className="font-serif text-3xl font-bold">🎧</span>
        <span className="font-display text-lg font-bold">Dictée</span>
        <span className="text-xs text-ink-faint">
          un mot dit, à écrire
          {best > 0 && ` · record ${best}`}
        </span>
      </Link>
    </li>
  );
}

/** A level's accents (src/pages/EspanolAcentos.tsx): where the written accent goes. */
function AccentCard({ level }: { level: string }) {
  const id = level.toLowerCase();
  const best = useProgress((s) => s.bests[`es:${id}-accents`] ?? 0);
  return (
    <li>
      <Link to={`/espagnol/accents/${id}`} className="page flex h-full flex-col gap-1 rounded-md p-5 ring-2 ring-accent/40 transition hover:-translate-y-0.5">
        <span className="font-serif text-3xl font-bold">á</span>
        <span className="font-display text-lg font-bold">Les accents</span>
        <span className="text-xs text-ink-faint">
          où va l&apos;accent écrit ?
          {best > 0 && ` · record ${best}`}
        </span>
      </Link>
    </li>
  );
}

/** The word of the day: the same for everyone, a new one each day. */
function DayWord() {
  const e = esOfTheDay(todayKey());
  return (
    <section className="space-y-3">
      <h2 className="font-display text-sm uppercase tracking-[0.25em] text-ink-faint">Le mot du jour</h2>
      <div className="page flex flex-wrap items-center gap-4 rounded-md p-5">
        <div className="min-w-0 flex-1">
          <p lang="es" className="font-serif text-4xl font-bold">
            {withArticle(e)}
          </p>
          <p className="text-ink-soft">{e.meaning}</p>
          <p className="text-xs text-ink-faint">
            {e.level} · {ES_THEME_INFO[e.theme]?.icon} {ES_THEME_INFO[e.theme]?.title}
            {e.gender && ` · ${GENDER_NAME[e.gender]}`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <SayButton text={withArticle(e)} big />
          <EsKeep id={e.id} />
        </div>
      </div>
      {/* The Wordle: another word, hidden, the same for everyone (never this one). */}
      <Link to="/espagnol/wordle" className="btn-accent inline-flex items-center gap-2 rounded-full px-4 py-2 font-display text-sm font-bold">
        🟩 Wordle
        <span className="text-xs font-normal opacity-80">un autre mot, caché : à trouver en six essais</span>
      </Link>
    </section>
  );
}

/** The review list: every word kept, to look over or take off, and its Review. */
function ReviewList() {
  const list = useProgress((s) => s.esReview);
  const [open, setOpen] = useState(false);
  const words = Object.keys(list).flatMap((id) => esEntry(id) ?? []);
  return (
    <section className="space-y-3">
      <h2 className="font-display text-sm uppercase tracking-[0.25em] text-ink-faint">Ta liste de révision</h2>
      <div className="page space-y-3 rounded-md p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-ink-soft">
            {words.length
              ? `${words.length} mot${words.length > 1 ? 's' : ''} à revoir : pas de chrono, et une erreur ne l’arrête pas. ${JLPT_LEARNED} bonnes réponses de suite et un mot est appris (+${REVIEW_DAY_COINS} DleCoins par mot et par jour).`
              : 'Vide pour l’instant : les mots ratés y arrivent tout seuls, et tu peux en ajouter avec ☆.'}
          </p>
          {words.length > 0 && (
            <div className="flex gap-2">
              <button type="button" onClick={() => setOpen(!open)} className="btn-paper rounded-md px-4 py-2 font-display text-sm font-bold">
                {open ? 'Masquer' : 'Voir la liste'}
              </button>
              <Link to="/espagnol/review" className="btn-accent rounded-md px-5 py-2 font-display font-bold tracking-wider">
                🔁 Réviser
              </Link>
            </div>
          )}
        </div>
        {open && (
          <ul className="animate-pop">
            {words.map((e) => (
              <WordLine key={e.id} e={e} />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

/** « Ton paquet »: levels and themes picked, mixed (remembered on this device). */
function CustomSection() {
  const [picks, setPicks] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(CUSTOM_KEY) ?? '[]');
    } catch {
      return [];
    }
  });
  const toggle = (k: string) => {
    const next = picks.includes(k) ? picks.filter((p) => p !== k) : [...picks, k];
    setPicks(next);
    try {
      localStorage.setItem(CUSTOM_KEY, JSON.stringify(next));
    } catch {
      // Not kept, that's all.
    }
  };
  const deck = esCustomDeck(picks);
  const chip = (k: string, label: string) => (
    <button
      key={k}
      type="button"
      aria-pressed={picks.includes(k)}
      onClick={() => toggle(k)}
      className={`rounded-full border-2 px-2.5 py-0.5 text-xs font-bold ${picks.includes(k) ? 'border-ink bg-ink text-paper' : 'border-rule-strong text-ink-soft'}`}
    >
      {label}
    </button>
  );
  return (
    <section className="space-y-3">
      <h2 className="font-display text-sm uppercase tracking-[0.25em] text-ink-faint">Ton paquet</h2>
      <div className="page space-y-3 rounded-md p-5 text-sm">
        <p className="text-ink-soft">Choisis des niveaux et des thèmes : leurs mots en un seul paquet (rien de coché d’un côté : tout ce côté-là).</p>
        <div className="flex flex-wrap gap-1.5">{ES_LEVELS.map((l) => chip(l.level, l.level))}</div>
        <div className="flex flex-wrap gap-1.5">{ES_THEMES.map((t) => chip(t.id.replace(/^theme-/, ''), `${t.icon} ${t.label}`))}</div>
        {deck && deck.entries.length >= 8 ? (
          <ul className="grid gap-4 sm:grid-cols-3">
            <DeckCard deck={deck} glyph="🎛" title="Ton paquet" />
          </ul>
        ) : (
          <p className="text-ink-faint">{deck ? 'Trop peu de mots : coche-en un peu plus.' : 'Coche au moins un niveau ou un thème.'}</p>
        )}
      </div>
    </section>
  );
}

/** /espagnol/liste/:level — every word of a level, by theme. */
function LevelList({ level }: { level: string }) {
  const words = ES_WORDS.filter((e) => e.level === level);
  const themes = [...new Set(words.map((e) => e.theme))];
  return (
    <div lang="fr" className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link to="/espagnol" className="font-display text-sm font-semibold tracking-wider text-ink-soft hover:text-ink">
          ← Espagnol
        </Link>
        <h1 className="text-4xl font-bold">
          {level} · {ES_LEVEL_NAME[level]} — toute la liste
        </h1>
        <p className="text-sm text-ink-soft">{words.length} mots, par thème. ☆ en met un dans ta liste de révision.</p>
        <ul className="mt-2 flex flex-wrap gap-2">
          {ES_LEVELS.map((x) => (
            <li key={x.level}>
              <Link to={`/espagnol/liste/${x.level.toLowerCase()}`} className={`rounded-full px-3 py-1 font-display text-sm font-bold ${x.level === level ? 'btn-ink' : 'btn-paper'}`}>
                {x.level}
              </Link>
            </li>
          ))}
        </ul>
      </div>
      {themes.map((t) => (
        <section key={t} className="page rounded-md p-4">
          <h2 className="font-display text-sm font-bold uppercase tracking-widest text-ink-soft">
            {ES_THEME_INFO[t]?.icon} {ES_THEME_INFO[t]?.title}
          </h2>
          <ul>
            {words
              .filter((e) => e.theme === t)
              .map((e) => (
                <WordLine key={e.id} e={e} level={false} />
              ))}
          </ul>
        </section>
      ))}
      <p className="text-xs text-ink-faint">{ES_SOURCE}.</p>
    </div>
  );
}

/** /espagnol, /espagnol/:deck ("review": the review list), /espagnol/liste/:level. */
export default function Espanol() {
  const { deck: id, level } = useParams();
  if (level) {
    const l = ES_LEVELS.find((x) => x.level.toLowerCase() === level.toLowerCase());
    return l ? <LevelList key={l.level} level={l.level} /> : <Navigate to="/espagnol" replace />;
  }
  if (id) {
    let picks: string[] = [];
    try {
      picks = JSON.parse(localStorage.getItem(CUSTOM_KEY) ?? '[]');
    } catch {
      // None.
    }
    const deck = id === 'review' ? esReviewDeck([]) : id === 'custom' ? esCustomDeck(picks) : esDeck(id);
    if (!deck) return <Navigate to="/espagnol" replace />;
    return (
      <div lang="fr" className="mx-auto max-w-2xl space-y-6">
        <div>
          <Link to="/espagnol" className="font-display text-sm font-semibold tracking-wider text-ink-soft hover:text-ink">
            ← Espagnol
          </Link>
          <h1 className="text-4xl font-bold">
            {deck.icon && `${deck.icon} `}
            {deck.label}
          </h1>
          {deck.kind === 'review' ? (
            <p className="text-sm text-ink-soft">Pas de chrono, et une erreur ne l&apos;arrête pas. {JLPT_LEARNED} bonnes réponses de suite et un mot est appris.</p>
          ) : (
            <p className="text-sm text-ink-soft">Un mot, sa traduction parmi quatre (ou l&apos;inverse) : de plus en plus vite, jusqu&apos;à la première erreur. Touches 1–4 pour répondre.</p>
          )}
        </div>
        <Game key={deck.id} deck={deck} />
      </div>
    );
  }
  return (
    <div lang="fr" className="space-y-8">
      <div>
        <Link to="/games" className="font-display text-sm font-semibold tracking-wider text-ink-soft hover:text-ink">
          ← Jeux
        </Link>
        <h1 className="text-5xl font-bold">Espagnol</h1>
        <p className="max-w-xl text-ink-soft">
          L&apos;espagnol de l&apos;Instituto Cervantes, du niveau A1 au C2 : ses mots et sa grammaire, de plus en plus vite jusqu&apos;à la première erreur, avec une liste de révision
          pour ceux qui te posent problème. 🔊 pour l&apos;entendre.
        </p>
      </div>
      <DayWord />
      <section className="space-y-3">
        <h2 className="font-display text-sm uppercase tracking-[0.25em] text-ink-faint">La liste, niveau par niveau</h2>
        <ul className="flex flex-wrap gap-2">
          {ES_LEVELS.map((l) => (
            <li key={l.level}>
              <Link to={`/espagnol/liste/${l.level.toLowerCase()}`} className="btn-paper inline-flex items-center gap-2 rounded-full px-4 py-2 font-display text-sm font-bold">
                📖 {l.level}
                <span className="text-xs font-normal text-ink-faint">{l.deck.entries.length} mots</span>
              </Link>
            </li>
          ))}
          <EsGrammarLink />
          <EsPhrasesLink />
          <li>
            <Link to="/espagnol/conjugaison" className="btn-accent inline-flex items-center gap-2 rounded-full px-4 py-2 font-display text-sm font-bold">
              📝 Conjugaison
              <span className="text-xs font-normal opacity-80">tableau, Jusqu&apos;au dernier, Nomme-les tous</span>
            </Link>
          </li>
          <li>
            <Link to="/espagnol/elements" className="btn-paper inline-flex items-center gap-2 rounded-full px-4 py-2 font-display text-sm font-bold">
              ⚗ Tableau périodique
              <span className="text-xs font-normal text-ink-faint">Jusqu&apos;au dernier</span>
            </Link>
          </li>
          <li>
            <Link to="/espagnol/elements/nomme" className="btn-paper inline-flex items-center gap-2 rounded-full px-4 py-2 font-display text-sm font-bold">
              ⚗ Nomme-les tous
              <span className="text-xs font-normal text-ink-faint">les 118 éléments</span>
            </Link>
          </li>
        </ul>
      </section>
      <CustomSection />
      <ReviewList />
      <EsGrammarReviewBox />
      <section className="space-y-3">
        <h2 className="font-display text-sm uppercase tracking-[0.25em] text-ink-faint">Thèmes · tous les niveaux</h2>
        <ul className="grid gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {ES_THEMES.map((d) => (
            <DeckCard key={d.id} deck={d} glyph={d.icon!} title={d.label} />
          ))}
        </ul>
      </section>
      <EsExtraRows />
      {ES_LEVELS.map((l) => (
        <section key={l.level} className="space-y-3">
          <h2 className="font-display text-sm uppercase tracking-[0.25em] text-ink-faint">
            {l.level} · {ES_LEVEL_NAME[l.level]}
          </h2>
          <ul className="grid gap-4 sm:grid-cols-3 lg:grid-cols-5">
            <DeckCard deck={l.deck} glyph="📚" title="Vocabulaire" />
            <DictationCard level={l.level} />
            <AccentCard level={l.level} />
            <EsGrammarCards level={l.level} />
            <EsPhraseCard level={l.level} />
          </ul>
        </section>
      ))}
      <p className="text-xs text-ink-faint">{ES_SOURCE}.</p>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { TimerBar } from '../boss/TimerBar';
import { FlameIcon } from '../components/Layout';
import { JLPT_LEVELS, JLPT_SOURCE, JLPT_THEMES, KANA_DECKS, jlptDeck, jlptEntry, kanjiOfWord, nextQuestion, ofTheDay, RECALL, recallAnswers, recallCoins, recallComplete, recallMatch, reviewDeck, type RecallKind, shortMeaning, streakSeconds, typedRight, type JlptDeck, type JlptEntry, type JlptQuestion } from '../arcade/jlpt';
import { addDays, formatLong, todayKey } from '../lib/date';
import { NAME_LISTS } from '../arcade/lists';
import { ELEMENTS, loadElements } from '../arcade/elements';
import { KEY_BOARDS, loadKeys } from '../arcade/kanjiKeys';
import { KANA_KINDS, LAST_KINDS, LAST_KIND_LABEL, lastItems, loadLast } from '../arcade/toTheLast';
import { Customise, useCustomPicks } from '../components/Customise';
import { celebrateBig, shake } from '../lib/fx';
import { sfx } from '../lib/sfx';
import { JLPT_LEARNED, REVIEW_DAY_COINS, useProgress } from '../store/progress';
import { KeepButton } from '../components/JlptKeep';
import { CUSTOM_LEVEL } from '../arcade/jlptCustom';
import { kanaFromRomaji, toHiragana } from '../lib/romaji';
import { GrammarPage, GrammarReview } from './JlptGrammarGame';
import { FillPage } from './JlptFillGame';
import { WriteCard, WriteGame } from './JlptWrite';
import { grammarMeaning, grammarPages } from '../arcade/jlptGrammar';
import { GrammarNote } from '../components/JlptGrammarNote';
import { PhraseThemes } from '../components/PhraseThemes';

/** How long a right answer stays shown before the next question. */
const REVEAL_MS = 900;
/** Entries not drawn again within this many questions (fewer in a short review list). */
const MEMORY = 40;
/** Seconds per question: 12 at first, then 5 at 50 right answers, 4 at 100, 3 at 200 and after (streakSeconds). */
const secondsFor = (streak: number) => streakSeconds(12, streak);
/** Review: answers picked from four, or typed out (remembered on this device). */
const TYPING_KEY = 'omnidle-jlpt-review-typing';
const readTyping = () => {
  try {
    return localStorage.getItem(TYPING_KEY) === '1';
  } catch {
    return false;
  }
};

/** Every word or kanji of a run, with its reading and meaning, each one starrable onto the review list. */
function RunWords({ entries }: { entries: JlptEntry[] }) {
  const add = useProgress((s) => s.addJlptReview);
  const list = useProgress((s) => s.jlptReview);
  const unique = entries.filter((e, i) => entries.findIndex((x) => x.id === e.id) === i);
  const all = unique.every((e) => e.id in list);
  return (
    <section className="page animate-pop space-y-3 rounded-md p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-display font-bold">This run: {unique.length} {unique.length === 1 ? 'word' : 'words'}</p>
        <button type="button" disabled={all} onClick={() => add(unique.map((e) => e.id))} className="btn-paper rounded-md px-3 py-1 text-sm font-semibold disabled:opacity-50">
          {all ? '★ All in your review list' : '☆ Add them all to my review list'}
        </button>
      </div>
      <ul className="space-y-2">
        {unique.map((e) => (
          <li key={e.id} className="flex items-center gap-3 rounded-md border border-rule px-3 py-2">
            <span lang="ja" className="min-w-14 font-serif text-2xl font-bold">
              {e.text}
            </span>
            <span className="min-w-0 flex-1 text-sm">
              <span lang="ja" className="block text-ink-soft">
                {e.reading !== e.text && e.reading} <span className="text-xs text-ink-faint">· {e.level === CUSTOM_LEVEL ? 'added by me' : e.level}</span>
              </span>
              <span className="block">{shortMeaning(e.meaning, 4)}</span>
            </span>
            <KeepButton id={e.id} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * One deck's quiz. A level or theme deck is a streak with a clock, over at the first mistake; every miss
 * goes on the review list. The review deck has no clock and goes on after a miss: a right answer counts
 * towards learning the word (JLPT_LEARNED in a row and it leaves the list), a wrong one starts it over.
 */
function Game({ deck }: { deck: JlptDeck }) {
  const review = deck.kind === 'review';
  const key = `jlpt:${deck.id}`;
  const best = useProgress((s) => s.bests[key] ?? 0);
  const recordBest = useProgress((s) => s.recordBest);
  const addReview = useProgress((s) => s.addJlptReview);
  const reviewJlpt = useProgress((s) => s.reviewJlpt);
  const list = useProgress((s) => s.jlptReview);
  const recent = useRef<string[]>([]);
  const draw = () => {
    // The review list as it is now: learned words have left it.
    const d = review ? reviewDeck(Object.keys(useProgress.getState().jlptReview)) : deck;
    if (!d.entries.length) return null;
    const q = nextQuestion(d, new Set(recent.current));
    recent.current = [q.entry.id, ...recent.current].slice(0, Math.min(MEMORY, Math.floor(d.entries.length / 2)));
    return q;
  };
  const [q, setQ] = useState<JlptQuestion | null>(() => draw());
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [missed, setMissed] = useState(0);
  // Every word or kanji of this run, to go over at the end (and put on the review list).
  const [seen, setSeen] = useState<JlptEntry[]>([]);
  const [state, setState] = useState<'guess' | 'right' | 'wrong'>('guess');
  // What the last right answer paid (its daily reward, and the whole list's bonus with it).
  const [dayGift, setDayGift] = useState(0);
  const arena = useRef<HTMLDivElement>(null);
  // Review and the kana: type the reading or the meaning instead of picking it (no list, no suggestions).
  const canType = review || deck.kind === 'kana';
  const [typing, setTyping] = useState(() => canType && readTyping());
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
  const fail = (choice: string | null) => {
    if (!q) return;
    sfx.wrong();
    shake(arena.current, 10, 420);
    setPicked(choice);
    setState('wrong');
    setSeen((s) => [...s, q.entry]);
    if (review) {
      reviewJlpt(q.entry.id, false);
      setMissed((m) => m + 1);
      return;
    }
    addReview([q.entry.id]);
    if (score > best) window.setTimeout(() => (sfx.streak(), celebrateBig()), 500);
    recordBest(key, score, { reached: score / 2 });
  };
  const answer = (choice: string) => {
    if (!q || state !== 'guess') return;
    if (choice !== q.answer) return fail(choice);
    win(choice);
  };
  const submitTyped = () => {
    if (!q || state !== 'guess' || !typed.trim()) return;
    if (!typedRight(q.entry, q.ask, typed)) return fail(typed.trim());
    win(q.answer);
  };
  const win = (choice: string) => {
    if (!q) return;
    sfx.correct();
    setPicked(choice);
    setState('right');
    setScore(score + 1);
    setSeen((s) => [...s, q.entry]);
    if (review) {
      reviewJlpt(q.entry.id, true);
      // Each word's first right answer of the day pays its reward.
      setDayGift(useProgress.getState().payReviewDay('vocab', q.entry.id));
    }
    window.setTimeout(next, REVEAL_MS);
  };
  const restart = () => {
    sfx.click();
    setScore(0);
    setMissed(0);
    setSeen([]);
    next();
  };

  // 1–4 on the keyboard pick an answer (Space or Enter go on after a miss in Review: the site-wide next key).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!q) return;
      if (typing) return;
      const i = Number(e.key) - 1;
      if (i >= 0 && i < q.options.length) answer(q.options[i]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // A typed answer: the field keeps the focus from one question to the next.
  useEffect(() => {
    if (typing && state === 'guess') field.current?.focus();
  }, [typing, state, q]);

  if (!q) {
    return (
      <div className="page space-y-3 rounded-md p-8 text-center">
        <p className="font-serif text-5xl">🎉</p>
        <p className="font-display text-xl font-bold">{score ? 'Your review list is empty — every word learned!' : 'Your review list is empty.'}</p>
        <p className="text-sm text-ink-soft">The words you miss in the other decks land here, and so do the ones you star.</p>
        <Link to="/jlpt" className="btn-ink inline-block rounded-md px-6 py-3 font-display font-bold tracking-wider">
          Back to the decks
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
  const left = Object.keys(list).length;
  const learning = list[q.entry.id] ?? 0;

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between">
        <p className="font-serif text-lg italic text-ink-soft">{q.ask === 'meaning' && q.entry.level !== 'Kana' ? 'What does it mean?' : 'How is it read?'}</p>
        {review ? (
          <p className="font-display text-sm text-ink-soft">
            ✓ <span className="font-serif text-2xl font-bold text-ink">{score}</span> · ✗ {missed} · {left} to learn
          </p>
        ) : (
          <p className="font-display text-sm text-ink-soft">
            Streak <span className="font-serif text-2xl font-bold text-ink">{score}</span> · best {Math.max(best, state === 'wrong' ? score : 0)}
          </p>
        )}
      </div>
      {dayGift > 0 && (
        <p className="animate-pop text-center font-display text-sm font-bold text-hit">
          {dayGift > REVIEW_DAY_COINS
            ? `+${dayGift.toLocaleString('en')} DleCoins — the whole list revised today! (+${REVIEW_DAY_COINS} for this word, +${(dayGift - REVIEW_DAY_COINS).toLocaleString('en')} bonus)`
            : `+${REVIEW_DAY_COINS} DleCoins — this word’s review reward for today`}
        </p>
      )}
      {!review && (
        <TimerBar total={secondsFor(score) * 1000} running={state === 'guess'} resetKey={`${score}:${q.entry.id}:${state === 'wrong'}`} onExpire={() => state === 'guess' && fail(null)} />
      )}
      <div ref={arena} className="page relative flex flex-col items-center gap-2 rounded-md p-6 text-center sm:p-8">
        {deck.level === 'All' && <span className="absolute left-3 top-3 rounded-full border border-rule-strong px-2 py-0.5 font-display text-xs text-ink-faint">{q.entry.level === CUSTOM_LEVEL ? 'added by me' : q.entry.level}</span>}
        {review && (
          <span className="absolute right-3 top-3 font-display text-xs text-ink-faint" title={`${JLPT_LEARNED} right in a row and it's learned`}>
            {'●'.repeat(learning)}
            {'○'.repeat(Math.max(0, JLPT_LEARNED - learning))}
          </span>
        )}
        <p key={q.entry.id} lang="ja" className="animate-round-in font-serif text-6xl font-bold leading-tight sm:text-7xl">
          {q.entry.text}
        </p>
        {/* The reading shows, except when it's the question. */}
        <p lang="ja" className={`min-h-7 text-lg text-ink-soft ${state === 'guess' && q.ask === 'reading' ? 'invisible' : ''}`}>
          {q.entry.reading !== q.entry.text && q.entry.reading}
        </p>
        {state !== 'guess' && <p className="animate-pop text-sm text-ink-faint">{shortMeaning(q.entry.meaning, 6)}</p>}
        <KeepButton id={q.entry.id} />
      </div>
      {canType && (
        <div className="flex items-center justify-center gap-2 text-sm">
          <span className="text-ink-faint">Answer by</span>
          {[false, true].map((on) => (
            <button key={String(on)} type="button" aria-pressed={typing === on} onClick={() => toggleTyping(on)} className={`rounded-full border-2 px-3 py-1 font-semibold ${typing === on ? 'border-ink bg-ink text-paper' : 'border-rule-strong bg-card text-ink-soft hover:border-ink'}`}>
              {on ? '✍️ Typing it' : '☑ Picking from four'}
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
              lang={q.ask === 'reading' ? 'ja' : 'en'}
              placeholder={deck.kind === 'kana' ? 'How it reads, in romaji (ka, shi, tsu…)' : q.ask === 'reading' ? 'The reading, in kana or romaji…' : 'The meaning, in English…'}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              name="jlpt-answer"
              className={`min-w-0 flex-1 rounded-md border-2 bg-card px-4 py-3 text-lg outline-none focus:border-ink ${state === 'right' ? 'border-hit' : state === 'wrong' ? 'border-miss' : 'border-rule-strong'}`}
            />
            <button type="submit" disabled={state !== 'guess' || !typed.trim()} className="btn-ink rounded-md px-5 font-display font-bold tracking-wider disabled:opacity-50">
              ↵
            </button>
          </div>
          {state === 'wrong' && (
            <p className="animate-pop text-center text-sm">
              <span className="text-ink-faint">The answer: </span>
              <span lang={q.ask === 'reading' ? 'ja' : undefined} className="font-semibold">
                {q.ask === 'reading' ? q.entry.reading : shortMeaning(q.entry.meaning, 6)}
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
            lang={q.ask === 'reading' ? 'ja' : undefined}
            disabled={state !== 'guess'}
            onClick={() => answer(o)}
            className={`flex items-center gap-3 rounded-md border px-4 py-3 text-left font-display font-semibold ${tone(o)}`}
          >
            <span className="text-xs text-ink-faint">{i + 1}</span>
            <span className={q.ask === 'reading' ? 'text-xl' : ''}>{o}</span>
          </button>
        ))}
      </div>
      )}
      {state === 'wrong' &&
        (review ? (
          <div className="animate-pop flex items-center justify-between gap-3 rounded-md border border-miss/50 bg-miss/10 p-4">
            <p className="text-sm text-ink-soft">Not this time — it stays on your list, and starts over.</p>
            <button type="button" data-next onClick={next} className="btn-ink rounded-md px-5 py-2 font-display font-bold tracking-wider">
              Next ↵
            </button>
          </div>
        ) : (
          <div className="animate-pop space-y-3 rounded-md border border-miss/50 bg-miss/10 p-5 text-center">
            <p className="font-display text-sm uppercase tracking-widest text-ink-soft">{picked ? 'Streak over' : "Time's up"}</p>
            <p className="font-serif text-5xl font-bold">{score}</p>
            {score > best ? <p className="font-display text-sm font-bold text-ochre">★ New best</p> : <p className="text-sm text-ink-soft">Best: {best}</p>}
            <p className="text-xs text-ink-faint">{q.entry.text} is now on your review list.</p>
            <button type="button" onClick={restart} className="btn-ink rounded-md px-6 py-3 font-display font-bold tracking-wider">
              Play again
            </button>
          </div>
        ))}
      {state === 'wrong' && !review && seen.length > 0 && <RunWords entries={seen} />}
    </div>
  );
}

/**
 * A word of the player's own for the review list: how it's written (kanji, kana or both), its reading
 * (kana, or romaji turned into kana) and its meaning. The kanji the JLPT list knows are shown as it's typed.
 */
function AddWord({ onDone }: { onDone: () => void }) {
  const add = useProgress((s) => s.addJlptCustom);
  const lang = useProgress((s) => s.nameLang);
  const fr = lang === 'fr';
  const [text, setText] = useState('');
  const [reading, setReading] = useState('');
  const [meaning, setMeaning] = useState('');
  const [error, setError] = useState<string | null>(null);
  const kana = (t: string) => toHiragana(kanaFromRomaji(t.normalize('NFKC').trim().toLowerCase(), true));
  const onlyKana = (t: string) => /^[\u3040-\u30ffー\s]+$/.test(t);
  // The reading as it'll be kept: kana as typed, romaji as kana; a word written in kana alone reads as written.
  const read = reading.trim() ? (onlyKana(reading.trim()) ? reading.trim() : kana(reading)) : onlyKana(text.trim()) ? text.trim() : '';
  const kanji = kanjiOfWord(text);
  const submit = () => {
    const t = text.trim();
    if (!t) return setError(fr ? 'Écris le mot (en kanji ou en kana).' : 'Write the word (in kanji or kana).');
    if (!/[\u3040-\u30ff\u3400-\u9fff々]/.test(t)) return setError(fr ? 'Le mot doit être en japonais.' : 'The word must be in Japanese.');
    if (!read || !onlyKana(read)) return setError(fr ? 'Écris sa lecture, en kana ou en romaji.' : 'Write its reading, in kana or romaji.');
    if (!meaning.trim()) return setError(fr ? 'Écris son sens.' : 'Write what it means.');
    add({ text: t, reading: read, meaning: meaning.trim() });
    sfx.correct();
    onDone();
  };
  const field = 'w-full rounded-md border-2 border-rule-strong bg-card px-3 py-2 outline-none focus:border-ink';
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="space-y-3 rounded-md border border-rule p-4"
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="space-y-1 text-sm">
          <span className="font-display text-xs font-bold uppercase tracking-widest text-ink-faint">{fr ? 'Mot (kanji)' : 'Word (kanji)'}</span>
          <input name="jlpt-add-text" value={text} onChange={(e) => (setText(e.target.value), setError(null))} lang="ja" placeholder="勉強" autoComplete="off" className={`${field} font-serif text-xl`} autoFocus />
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-display text-xs font-bold uppercase tracking-widest text-ink-faint">{fr ? 'Lecture' : 'Reading'}</span>
          <input name="jlpt-add-reading" value={reading} onChange={(e) => (setReading(e.target.value), setError(null))} lang="ja" placeholder={fr ? 'べんきょう ou benkyou' : 'べんきょう or benkyou'} autoComplete="off" autoCapitalize="off" spellCheck={false} className={`${field} text-lg`} />
          {reading.trim() && read !== reading.trim() && (
            <span lang="ja" className="block text-xs text-ink-soft">
              → {read}
            </span>
          )}
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-display text-xs font-bold uppercase tracking-widest text-ink-faint">{fr ? 'Sens' : 'Meaning'}</span>
          <input name="jlpt-add-meaning" value={meaning} onChange={(e) => (setMeaning(e.target.value), setError(null))} placeholder={fr ? 'étudier' : 'to study'} autoComplete="off" className={`${field} text-lg`} />
        </label>
      </div>
      {/* Its kanji, as the JLPT list reads them and what they mean. */}
      {kanji.length > 0 && (
        <ul className="space-y-1 border-t border-rule pt-2 text-sm">
          {kanji.map((k) => (
            <li key={k.id} className="flex items-baseline gap-3">
              <span lang="ja" className="font-serif text-2xl font-bold">
                {k.text}
              </span>
              <span lang="ja" className="text-ink-soft">
                {k.reading}
              </span>
              <span className="min-w-0 flex-1 truncate text-ink-faint">{shortMeaning(k.meaning)}</span>
              <span className="text-xs text-ink-faint">{k.level}</span>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="text-sm font-semibold text-coral">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" className="btn-accent rounded-md px-5 py-2 font-display font-bold tracking-wider">
          {fr ? 'Ajouter à ma liste' : 'Add to my list'}
        </button>
        <button type="button" onClick={onDone} className="btn-paper rounded-md px-4 py-2 font-display text-sm font-bold">
          {fr ? 'Annuler' : 'Cancel'}
        </button>
      </div>
    </form>
  );
}

/** The review list: every word kept, to look over or take off, and words of the player's own to add. */
function ReviewList() {
  const list = useProgress((s) => s.jlptReview);
  const remove = useProgress((s) => s.removeJlptReview);
  const lang = useProgress((s) => s.nameLang);
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const ids = Object.keys(list).filter((id) => jlptEntry(id));
  return (
    <section className="page space-y-4 rounded-md p-5 ring-2 ring-ochre/50">
      <div className="flex flex-wrap items-center gap-4">
        <span className="text-4xl">🔁</span>
        <div className="min-w-0 flex-1">
          <p className="font-display text-xl font-bold">My review list</p>
          <p className="text-sm text-ink-soft">
            {ids.length
              ? `${ids.length} word${ids.length === 1 ? '' : 's'} that give you trouble. Get one right ${JLPT_LEARNED} times in a row in Review and it's learned.`
              : 'Empty for now: the words you miss land here, and so do the ones you star (☆) while playing.'}
          </p>
        </div>
        {!adding && (
          <button type="button" onClick={() => (sfx.click(), setAdding(true))} className="btn-paper rounded-md px-4 py-2 font-display text-sm font-bold">
            {lang === 'fr' ? '＋ Ajouter un mot' : '＋ Add a word'}
          </button>
        )}
        {ids.length > 0 && (
          <>
            <button type="button" onClick={() => setOpen(!open)} className="btn-paper rounded-md px-4 py-2 font-display text-sm font-bold">
              {open ? 'Hide the list' : 'See the list'}
            </button>
            <Link to="/jlpt/review" className="btn-accent rounded-md px-5 py-2 font-display font-bold tracking-wider">
              Review
            </Link>
          </>
        )}
      </div>
      {adding && <AddWord onDone={() => (setAdding(false), setOpen(true))} />}
      {open && (
        <ul className="grid gap-2 sm:grid-cols-2">
          {ids.map((id) => {
            const e = jlptEntry(id)!;
            return (
              <li key={id} className="flex items-center gap-3 rounded-md border border-rule px-3 py-2">
                <span lang="ja" className="font-serif text-2xl font-bold">
                  {e.text}
                </span>
                <span className="min-w-0 flex-1 text-sm">
                  <span lang="ja" className="block text-ink-soft">
                    {e.reading !== e.text && e.reading} <span className="text-xs text-ink-faint">· {e.level === CUSTOM_LEVEL ? 'added by me' : e.level}</span>
                  </span>
                  <span className="block truncate text-ink-faint">{shortMeaning(e.meaning)}</span>
                </span>
                <span className="font-display text-xs text-ink-faint">
                  {'●'.repeat(list[id])}
                  {'○'.repeat(Math.max(0, JLPT_LEARNED - list[id]))}
                </span>
                <button type="button" onClick={() => remove(id)} aria-label={`Take ${e.text} off the list`} className="px-1 text-ink-faint hover:text-miss">
                  ✕
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** The grammar review list: every grammar point kept, to look over or take off, and its Review. */
function GrammarReviewList() {
  const list = useProgress((s) => s.jlptGrammarReview);
  const remove = useProgress((s) => s.removeJlptGrammarReview);
  const lang = useProgress((s) => s.nameLang);
  const [open, setOpen] = useState(false);
  const keys = Object.keys(list);
  return (
    <section className="page space-y-4 rounded-md p-5 ring-2 ring-accent/40">
      <div className="flex flex-wrap items-center gap-4">
        <span lang="ja" className="font-serif text-4xl font-bold">
          文
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-display text-xl font-bold">My grammar review list</p>
          <p className="text-sm text-ink-soft">
            {keys.length
              ? `${keys.length} grammar point${keys.length === 1 ? '' : 's'} to work on. Get one right ${JLPT_LEARNED} times in a row in Grammar Review and it's learned.`
              : 'Empty for now: star (☆) a grammar point once you have answered it, in Grammar or To the Last.'}
          </p>
        </div>
        {keys.length > 0 && (
          <>
            <button type="button" onClick={() => setOpen(!open)} className="btn-paper rounded-md px-4 py-2 font-display text-sm font-bold">
              {open ? 'Hide the list' : 'See the list'}
            </button>
            <Link to="/jlpt/grammar-review" className="btn-accent rounded-md px-5 py-2 font-display font-bold tracking-wider">
              Review
            </Link>
          </>
        )}
      </div>
      {open && keys.length > 0 && (
        <ul className="grid gap-2 sm:grid-cols-2">
          {keys.map((k) => {
            const [level, ...rest] = k.split('|');
            const pattern = rest.join('|');
            const m = grammarMeaning(level, pattern, lang);
            return (
              <li key={k} className="flex items-center gap-3 rounded-md border border-rule px-3 py-2">
                <span lang="ja" className="font-serif text-xl font-bold">
                  {pattern}
                </span>
                <span className="min-w-0 flex-1 text-sm">
                  <span className="block text-xs text-ink-faint">{level}</span>
                  {m && <span className="block truncate text-ink-faint">{m.text}</span>}
                </span>
                <span className="font-display text-xs text-ink-faint">
                  {'●'.repeat(list[k])}
                  {'○'.repeat(Math.max(0, JLPT_LEARNED - list[k]))}
                </span>
                <button type="button" onClick={() => remove(k)} aria-label={`Take ${pattern} off the list`} className="px-1 text-ink-faint hover:text-miss">
                  ✕
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** A level's grammar: its patterns with gaps to play, and its list of points to show. */
function GrammarCard({ level, points, open, onToggle }: { level: string; points: number; open: boolean; onToggle: () => void }) {
  const best = useProgress((s) => s.bests[`jlpt:${level.toLowerCase()}-grammar`] ?? 0);
  return (
    <li className="page flex h-full flex-col rounded-md ring-2 ring-accent/40 transition hover:-translate-y-0.5">
      <Link to={`/jlpt/${level.toLowerCase()}-grammar`} className="flex flex-1 flex-col gap-1 p-5 pb-2">
        <span lang="ja" className="font-serif text-3xl font-bold">
          文
        </span>
        <span className="font-display text-xl font-bold">Grammar</span>
        <span className="mt-auto flex items-center justify-between pt-3 text-xs text-ink-faint">
          {points} points with gaps to fill
          {best > 0 && (
            <span className="inline-flex items-center gap-1 font-bold text-coral">
              <FlameIcon /> best {best}
            </span>
          )}
        </span>
      </Link>
      <button type="button" onClick={onToggle} className="px-5 pb-4 text-left text-xs text-ink-faint hover:text-ink hover:underline">
        {open ? 'Hide the list' : 'Show the list'}
      </button>
    </li>
  );
}

/** A level's Fill the Gap: sentences with a gap where a grammar point goes, to write in. */
function FillCard({ level }: { level: string }) {
  const best = useProgress((s) => s.bests[`jlpt:${level.toLowerCase()}-fill`] ?? 0);
  const fr = useProgress((s) => s.nameLang) === 'fr';
  return (
    <li>
      <Link to={`/jlpt/${level.toLowerCase()}-fill`} className="page flex h-full flex-col gap-1 rounded-md p-5 ring-2 ring-accent/40 transition hover:-translate-y-0.5">
        <span lang="ja" className="font-serif text-3xl font-bold">
          ＿
        </span>
        <span className="font-display text-xl font-bold">{fr ? 'Texte à trous' : 'Fill the Gap'}</span>
        <span className="mt-auto flex items-center justify-between pt-3 text-xs text-ink-faint">
          {fr ? 'la règle qui manque à la phrase' : 'the grammar a sentence is missing'}
          {best > 0 && (
            <span className="inline-flex items-center gap-1 font-bold text-coral">
              <FlameIcon /> best {best}
            </span>
          )}
        </span>
      </Link>
    </li>
  );
}

function DeckCard({ deck, glyph, title }: { deck: JlptDeck; glyph: string; title: string }) {
  const best = useProgress((s) => s.bests[`jlpt:${deck.id}`] ?? 0);
  return (
    <li>
      <Link to={`/jlpt/${deck.id}`} className="page flex h-full flex-col gap-1 rounded-md p-5 ring-2 ring-accent/40 transition hover:-translate-y-0.5">
        <span lang="ja" className="font-serif text-3xl font-bold">
          {glyph}
        </span>
        <span className="font-display text-xl font-bold">{title}</span>
        <span className="mt-auto flex items-center justify-between pt-3 text-xs text-ink-faint">
          {deck.entries.length.toLocaleString('en')} {deck.kind === 'kanji' ? 'kanji' : deck.kind === 'kana' ? 'signs' : 'words'}
          {best > 0 && (
            <span className="inline-flex items-center gap-1 font-bold text-coral">
              <FlameIcon /> best {best}
            </span>
          )}
        </span>
      </Link>
    </li>
  );
}

/** A kanji's readings as the list gives them, split: on'yomi in katakana, kun'yomi in hiragana. */
function readingsOf(reading: string) {
  const parts = reading.split(/[・、\s]+/).filter(Boolean);
  return { on: parts.filter((p) => /^[\u30a0-\u30ff]/.test(p)), kun: parts.filter((p) => !/^[\u30a0-\u30ff]/.test(p)) };
}

function DayCard({ kind, entry }: { kind: 'word' | 'kanji'; entry: JlptEntry }) {
  const r = readingsOf(entry.reading);
  return (
    <div className="page flex flex-col items-center gap-2 rounded-md p-6 text-center ring-2 ring-coral/50">
      <p className="font-display text-xs uppercase tracking-[0.25em] text-coral">{kind === 'word' ? 'Word of the day' : 'Kanji of the day'}</p>
      <p lang="ja" className="font-serif text-6xl font-bold leading-tight">
        {entry.text}
      </p>
      {kind === 'word' ? (
        <p lang="ja" className="text-xl text-ink-soft">
          {entry.reading}
        </p>
      ) : (
        <div lang="ja" className="space-y-0.5 text-ink-soft">
          {r.on.length > 0 && (
            <p>
              <span className="font-display text-xs text-ink-faint">On </span>
              {r.on.join('・')}
            </p>
          )}
          {r.kun.length > 0 && (
            <p>
              <span className="font-display text-xs text-ink-faint">Kun </span>
              {r.kun.join('・')}
            </p>
          )}
        </div>
      )}
      <p className="font-display text-lg font-semibold">{shortMeaning(entry.meaning, 5)}</p>
      <p className="text-xs text-ink-faint">JLPT {entry.level}</p>
      {/* A word written with kanji: what each of them means (the ones the list has). */}
      {kind === 'word' && kanjiOfWord(entry.text).length > 0 && (
        <ul className="mt-1 w-full space-y-1 border-t border-rule pt-2 text-left text-sm">
          {kanjiOfWord(entry.text).map((k) => (
            <li key={k.id} className="flex items-baseline gap-3">
              <span lang="ja" className="font-serif text-2xl font-bold">
                {k.text}
              </span>
              <span className="min-w-0 flex-1">
                <span className="font-semibold">{shortMeaning(k.meaning, 3)}</span>
                <span lang="ja" className="block text-xs text-ink-faint">
                  {k.reading} · {k.level}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
      <KeepButton id={entry.id} />
    </div>
  );
}

/**
 * The word and the kanji of the day (not a daily to play: something new to learn each day), with the
 * days before to look back on.
 */
function OfTheDay() {
  const today = todayKey();
  const [date, setDate] = useState(today);
  const { word, kanji } = ofTheDay(date);
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-sm uppercase tracking-[0.25em] text-ink-faint">{date === today ? 'Today' : formatLong(date)}</h2>
        <div className="flex gap-2">
          <button type="button" onClick={() => setDate(addDays(date, -1))} className="btn-paper rounded-md px-3 py-1 font-display text-sm font-bold" aria-label="The day before">
            ←
          </button>
          <button type="button" disabled={date >= today} onClick={() => setDate(addDays(date, 1))} className="btn-paper rounded-md px-3 py-1 font-display text-sm font-bold disabled:opacity-40" aria-label="The day after">
            →
          </button>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <DayCard kind="word" entry={word} />
        <DayCard kind="kanji" entry={kanji} />
      </div>
    </section>
  );
}

/** Saturday or Sunday (by the day's own date). */
const isWeekend = (day: string) => [0, 6].includes(new Date(`${day}T12:00:00Z`).getUTCDay());

const coinsText = (n: number) => n.toLocaleString('en');
const KIND_LABEL: Record<RecallKind, string> = { meaning: 'Meaning', on: 'On’yomi', kun: 'Kun’yomi', reading: 'Reading' };
/** What's asked of a kanji, and of a word. */
const RECALL_OF = { kanji: ['meaning', 'on', 'kun'], word: ['meaning', 'reading'] } as const satisfies Record<string, readonly RecallKind[]>;
type RecallOf = keyof typeof RECALL_OF;

/**
 * "Do you remember?" (the owner's call): every day, yesterday's kanji of the day, typed back — its meanings, its
 * on'yomi, its kun'yomi; at the weekend, the last seven days' kanji too. Each right answer pays RECALL.each, once a
 * day; a meaning, an on'yomi and a kun'yomi found (the kinds the kanji has) pay RECALL.bonus on top. RECALL.misses
 * wrong answers and the kanji is revealed. Once it's over, its readings and meanings all show (CLAUDE.md, JLPT).
 */
function KanjiRecall() {
  const today = todayKey();
  const yesterday = addDays(today, -1);
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 7));
  // The word of the day the same way (the owner's call): its meanings and its readings.
  const quizzes: { id: string; of: RecallOf; title: string; sub: string; days: string[] }[] = [
    { id: 'day', of: 'kanji', title: 'Do you remember yesterday’s kanji?', sub: formatLong(yesterday), days: [yesterday] },
    { id: 'word-day', of: 'word', title: 'Do you remember yesterday’s word?', sub: formatLong(yesterday), days: [yesterday] },
    ...(isWeekend(today)
      ? [
          { id: 'week', of: 'kanji' as const, title: 'Do you remember this week’s kanji?', sub: 'The last 7 kanji of the day', days: week },
          { id: 'word-week', of: 'word' as const, title: 'Do you remember this week’s words?', sub: 'The last 7 words of the day', days: week },
        ]
      : []),
  ];
  const [open, setOpen] = useState<string | null>(null);
  const quiz = quizzes.find((q) => q.id === open);
  return (
    <section className="space-y-3">
      <h2 className="font-display text-sm uppercase tracking-[0.25em] text-ink-faint">Remember the kanji of the day</h2>
      <p className="max-w-2xl text-sm text-ink-soft">
        Type back what you remember: a kanji’s meanings, on’yomi and kun’yomi, a word’s meanings and readings (kana or romaji). {coinsText(RECALL.each)} DleCoins
        for each right answer, and {coinsText(RECALL.bonus)} more once you have one of each. {RECALL.misses} wrong answers and it’s revealed.
      </p>
      {quiz ? (
        <RecallGame key={`${quiz.id}-${today}`} of={quiz.of} title={quiz.title} today={today} days={quiz.days} onClose={() => setOpen(null)} />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {quizzes.map((q) => (
            <li key={q.id}>
              <button type="button" onClick={() => setOpen(q.id)} className={`page flex h-full w-full flex-col items-start rounded-md p-4 text-left transition hover:-translate-y-0.5 ${q.id === 'week' ? 'ring-2 ring-coral/60' : ''}`}>
                <span className="font-display text-lg font-bold">{q.title}</span>
                <span className="text-sm text-ink-soft">{q.sub}</span>
                <span lang="ja" className="mt-2 font-serif text-3xl font-bold tracking-widest text-ink-faint">
                  {q.days.map(() => '？').join('')}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function RecallGame({ of, title, today, days, onClose }: { of: RecallOf; title: string; today: string; days: string[]; onClose: () => void }) {
  const [at, setAt] = useState(0);
  const day = days[at];
  return (
    <div className="page animate-round-in space-y-4 rounded-md p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="font-display text-sm font-bold">{title}</p>
        <button type="button" onClick={onClose} className="font-display text-xs font-semibold tracking-wider text-ink-soft hover:text-ink">
          ✕ Close
        </button>
      </div>
      {days.length > 1 && (
        <div className="flex items-center justify-between gap-2">
          <button type="button" disabled={at === 0} onClick={() => setAt((i) => i - 1)} className="btn-paper rounded-md px-3 py-1 font-display text-sm font-bold disabled:opacity-40">
            ←
          </button>
          <span className="text-xs text-ink-faint">
            {at + 1} / {days.length} · {formatLong(day)}
          </span>
          <button type="button" disabled={at >= days.length - 1} onClick={() => setAt((i) => i + 1)} className="btn-paper rounded-md px-3 py-1 font-display text-sm font-bold disabled:opacity-40">
            →
          </button>
        </div>
      )}
      {/* Kept by "<today>:<day>" for a kanji, "<today>:w:<day>" for a word. */}
      <RecallKanji key={`${of}-${day}`} of={of} recallKey={of === 'word' ? `${today}:w:${day}` : `${today}:${day}`} kanji={of === 'word' ? ofTheDay(day).word : ofTheDay(day).kanji} />
    </div>
  );
}

/** One kanji (or word) typed back: what's found (and paid), what's left, and once over everything it reads and means. */
function RecallKanji({ of, recallKey, kanji }: { of: RecallOf; recallKey: string; kanji: JlptEntry }) {
  const kinds = RECALL_OF[of];
  const answers = recallAnswers(kanji);
  const rec = useProgress((s) => s.kanjiRecall?.[recallKey]);
  const found = rec?.found ?? [];
  const miss = rec?.miss ?? 0;
  const over = !!rec?.over || miss >= RECALL.misses || found.length >= answers.length;
  const [text, setText] = useState('');
  const [say, setSay] = useState<{ ok: boolean; text: string } | null>(null);
  const complete = recallComplete(answers, found);
  const has = (kind: RecallKind) => answers.some((a) => a.kind === kind);
  const got = (kind: RecallKind) => answers.some((a) => a.kind === kind && found.includes(a.id));
  const submit = () => {
    if (over || !text.trim()) return;
    const hits = recallMatch(answers, text);
    const fresh = hits.find((a) => !found.includes(a.id));
    setText('');
    if (fresh) {
      const now = [...found, fresh.id];
      const coins = recallCoins(answers, now) - recallCoins(answers, found);
      useProgress.getState().recallFound(recallKey, fresh.id, coins);
      const bonus = !complete && recallComplete(answers, now);
      if (bonus) celebrateBig();
      sfx.correct();
      setSay({ ok: true, text: `✓ ${KIND_LABEL[fresh.kind]}: ${fresh.text} — +${coinsText(coins)} DleCoins${bonus ? ' (with the bonus!)' : ''}` });
    } else if (hits.length) {
      setSay({ ok: true, text: 'Already found — try another one.' });
    } else {
      useProgress.getState().recallMiss(recallKey, false);
      sfx.wrong();
      const left = RECALL.misses - miss - 1;
      setSay({ ok: false, text: left > 0 ? `✗ Not one of its meanings or readings · ${left} ${left === 1 ? 'try' : 'tries'} left` : '✗ No tries left — here it is.' });
    }
  };
  const earned = recallCoins(answers, found);
  return (
    <div className="space-y-4">
      <div className="text-center">
        <p lang="ja" className="font-serif text-7xl font-bold leading-tight">
          {kanji.text}
        </p>
        <p className="text-xs text-ink-faint">JLPT {kanji.level}</p>
      </div>
      <ul className="flex flex-wrap justify-center gap-2 text-sm">
        {kinds.map((kind) => (
          <li key={kind} className={`rounded-full border px-3 py-1 font-semibold ${!has(kind) ? 'border-rule text-ink-faint' : got(kind) ? 'border-hit/60 bg-hit/15' : 'border-rule-strong'}`}>
            {got(kind) ? '✓' : has(kind) ? '·' : '—'} {KIND_LABEL[kind]}
            {!has(kind) && ' (none)'}
          </li>
        ))}
        <li className={`rounded-full border px-3 py-1 font-semibold ${complete ? 'border-ochre bg-ochre/20' : 'border-rule text-ink-faint'}`}>
          {complete ? '★' : '☆'} +{coinsText(RECALL.bonus)}
        </li>
      </ul>
      {!over && (
        <div className="flex gap-2">
          <input
            value={text}
            onChange={(e) => (setText(e.target.value), setSay(null))}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
            placeholder={of === 'word' ? 'A meaning or a reading…' : 'A meaning, an on’yomi or a kun’yomi…'}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            className="min-w-0 flex-1 rounded-md border border-rule-strong bg-card px-3 py-2"
          />
          <button type="button" onClick={submit} disabled={!text.trim()} className="btn-accent rounded-md px-4 font-display font-bold disabled:opacity-40">
            Enter
          </button>
        </div>
      )}
      {say && <p className={`text-center text-sm font-semibold ${say.ok ? 'animate-pop text-hit' : 'text-coral'}`}>{say.text}</p>}
      <p className="text-center text-sm">
        <span className="font-display font-bold">{coinsText(earned)} DleCoins</span> <span className="text-ink-faint">earned on this {of} today · {found.length} found · {miss} / {RECALL.misses} misses</span>
      </p>
      {over ? (
        // Over: every reading and meaning, the ones found ticked.
        <div className="animate-pop space-y-2 border-t border-rule pt-3">
          {kinds.filter(has).map((kind) => (
            <p key={kind} className="text-sm">
              <span className="font-display text-xs uppercase tracking-wider text-ink-faint">{KIND_LABEL[kind]} </span>
              {answers
                .filter((a) => a.kind === kind)
                .map((a) => (
                  <span key={a.id} lang={kind === 'meaning' ? undefined : 'ja'} className={`mr-2 inline-block ${found.includes(a.id) ? 'font-bold text-hit' : ''}`}>
                    {found.includes(a.id) ? '✓ ' : ''}
                    {a.text}
                  </span>
                ))}
            </p>
          ))}
        </div>
      ) : (
        <>
          {found.length > 0 && (
            <ul className="flex flex-wrap justify-center gap-1.5 text-sm">
              {answers
                .filter((a) => found.includes(a.id))
                .map((a) => (
                  <li key={a.id} lang={a.kind === 'meaning' ? undefined : 'ja'} className="rounded-md border border-hit/50 bg-hit/10 px-2 py-0.5">
                    {a.text}
                  </li>
                ))}
            </ul>
          )}
          <button type="button" onClick={() => useProgress.getState().recallMiss(recallKey, true)} className="mx-auto block text-xs font-semibold text-ink-soft underline hover:text-ink">
            I’m done — show me the rest
          </button>
        </>
      )}
    </div>
  );
}

const PAGE = 120;

/**
 * A grammar point in a level's list: its pattern, what it means (in the player's language) and where that's from,
 * the pages that explain it in full, and its examples a tap away (the grammar note: sentences that use it).
 */
function GrammarRow({ level, pattern }: { level: string; pattern: string }) {
  const lang = useProgress((s) => s.nameLang);
  const fr = lang === 'fr';
  const meaning = grammarMeaning(level, pattern, lang);
  const pages = grammarPages(level, pattern);
  const [open, setOpen] = useState(false);
  return (
    <li className="page space-y-1 rounded-md px-4 py-3">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span lang="ja" className="font-serif text-xl font-bold">
          {pattern}
        </span>
        <span className="min-w-0 flex-1 text-sm">{meaning ? meaning.text : <span className="text-ink-faint">{fr ? 'Pas encore de sens trouvé pour cette règle.' : 'No meaning found for this one yet.'}</span>}</span>
      </div>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-ink-faint">
        {meaning && <span>{fr ? 'Sens' : 'Meaning'}: {meaning.src}</span>}
        {pages.map((p) => (
          <a key={p.url} href={p.url} target="_blank" rel="noreferrer" className="underline hover:text-ink">
            {fr ? `L’explication sur ${p.src}` : `Explained on ${p.src}`} ↗
          </a>
        ))}
        <button type="button" onClick={() => setOpen(!open)} className="font-semibold text-accent hover:underline">
          {open ? (fr ? 'Masquer les exemples' : 'Hide the examples') : fr ? 'Exemples' : 'Examples'}
        </button>
      </p>
      {open && (
        <div className="border-t border-rule pt-2">
          <GrammarNote level={level} pattern={pattern} />
        </div>
      )}
    </li>
  );
}

/** /jlpt/list/:level — everything the list has for one level: its kanji, its words and its grammar. */
function LevelList({ level }: { level: string }) {
  const l = JLPT_LEVELS.find((x) => x.level === level)!;
  const [tab, setTab] = useState<'kanji' | 'vocab' | 'grammar'>('kanji');
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState(PAGE);
  const q = query.trim().toLowerCase();
  const entries = tab === 'grammar' ? [] : l.decks.find((d) => d.kind === tab)!.entries.filter((e) => !q || e.text.includes(q) || e.reading.includes(q) || e.meaning.toLowerCase().includes(q));
  const lang = useProgress((s) => s.nameLang);
  // A grammar point is found by its pattern or by what it means.
  const grammar = tab === 'grammar' ? l.grammar.filter((g) => !q || g.includes(q) || (grammarMeaning(level, g, lang)?.text.toLowerCase().includes(q) ?? false)) : [];
  const count = tab === 'grammar' ? grammar.length : entries.length;
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <Link to="/jlpt" className="font-display text-sm font-semibold tracking-wider text-ink-soft hover:text-ink">
          ← Japanese
        </Link>
        <h1 className="text-4xl font-bold">{level} — everything on the list</h1>
        <p className="text-sm text-ink-soft">
          {l.decks[1].entries.length} kanji · {l.decks[0].entries.length.toLocaleString('en')} words · {l.grammar.length} grammar points
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {JLPT_LEVELS.map((x) => (
          <Link key={x.level} to={`/jlpt/list/${x.level.toLowerCase()}`} className={`rounded-full px-3 py-1 font-display text-sm font-bold ${x.level === level ? 'btn-ink' : 'btn-paper'}`}>
            {x.level}
          </Link>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {(['kanji', 'vocab', 'grammar'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => (setTab(t), setShown(PAGE))}
            className={`rounded-md px-4 py-2 font-display text-sm font-bold ${tab === t ? 'btn-accent' : 'btn-paper'}`}
          >
            {t === 'kanji' ? 'Kanji' : t === 'vocab' ? 'Vocabulary' : 'Grammar'}
          </button>
        ))}
        <input
          value={query}
          onChange={(e) => (setQuery(e.target.value), setShown(PAGE))}
          placeholder="Search (kanji, kana or English)…"
          className="min-w-0 flex-1 rounded-md border border-rule-strong bg-card px-3 py-2"
        />
      </div>
      <p className="text-xs text-ink-faint">{count.toLocaleString('en')} shown</p>
      {tab === 'grammar' ? (
        <ul className="space-y-2">
          {grammar.map((g) => (
            <GrammarRow key={g} level={level} pattern={g} />
          ))}
        </ul>
      ) : (
        <>
          <ul className="space-y-2">
            {entries.slice(0, shown).map((e) => {
              const r = readingsOf(e.reading);
              return (
                <li key={e.id} className="page flex items-center gap-4 rounded-md px-4 py-2">
                  <span lang="ja" className={`font-serif font-bold ${tab === 'kanji' ? 'w-14 text-4xl' : 'min-w-24 text-2xl'}`}>
                    {e.text}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span lang="ja" className="block text-ink-soft">
                      {tab === 'kanji' ? [r.on.join('・'), r.kun.join('・')].filter(Boolean).join(' · ') : e.reading !== e.text && e.reading}
                    </span>
                    <span className="block text-sm">{e.meaning}</span>
                  </span>
                  <KeepButton id={e.id} />
                </li>
              );
            })}
          </ul>
          {shown < entries.length && (
            <button type="button" onClick={() => setShown(shown + PAGE)} className="btn-paper w-full rounded-md py-2 font-display font-bold">
              Show more ({(entries.length - shown).toLocaleString('en')} left)
            </button>
          )}
        </>
      )}
      <p className="text-xs text-ink-faint">From {JLPT_SOURCE}.</p>
    </div>
  );
}

/** Name Them All, in Japanese: a whole level (its words, kanji or grammar) or every word of a theme, against the clock (src/arcade/lists.ts). */
function NameThemAllRow() {
  const bests = useProgress((s) => s.bests);
  const lists = NAME_LISTS.filter((l) => l.franchise === 'Japanese');
  const levelList = (level: string, kind: string) => lists.find((l) => l.id === `jlpt-${level.toLowerCase()}-${kind}`);
  const themes = lists.filter((l) => !/^jlpt-n\d-/.test(l.id));
  const score = (id: string, n: number) => `${bests[`ntl:${id}`] ? `${bests[`ntl:${id}`]}/` : ''}${n}`;
  return (
    <section className="space-y-3">
      <h2 className="font-display text-sm uppercase tracking-[0.25em] text-ink-faint">Name them all · in Japanese</h2>
      <p className="max-w-xl text-sm text-ink-soft">
        Name as many as you can before the clock runs out: a level&apos;s words, kanji or grammar, or a theme&apos;s words — in romaji (inu), in kana (いぬ) or in
        kanji (犬). A kanji counts by any of its readings.
      </p>
      <div className="overflow-x-auto">
        <table className="text-sm">
          <tbody>
            {JLPT_LEVELS.map((l) => (
              <tr key={l.level}>
                <th className="pr-3 text-left font-display">{l.level}</th>
                {(['vocab', 'kanji', 'grammar'] as const).map((kind) => {
                  const list = levelList(l.level, kind);
                  return (
                    <td key={kind} className="p-1">
                      {list && (
                        <Link to={`/name-them-all/${list.id}`} className="btn-paper inline-flex w-full items-center justify-between gap-2 rounded-full px-3 py-1.5 font-display font-bold">
                          {kind === 'vocab' ? '語 Words' : kind === 'kanji' ? '字 Kanji' : '文 Grammar'}
                          <span className="text-xs font-normal text-ink-faint">{score(list.id, list.answers.length)}</span>
                        </Link>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="flex flex-wrap gap-2">
        {/* The periodic table: every element's Japanese name, on the table as it's drawn (src/pages/JlptElementsName.tsx). */}
        <li>
          <Link to="/jlpt-elements/name" className="btn-paper inline-flex items-center gap-2 rounded-full px-4 py-2 font-display text-sm font-bold">
            ⚗ Tableau périodique
            <span className="text-xs font-normal text-ink-faint">{score('jlpt-elements', ELEMENTS.length)}</span>
          </Link>
        </li>
        {/* The owner's kanji table: the 214 radicals, and the kanji under them, board by board (src/arcade/kanjiKeys.ts). */}
        {KEY_BOARDS.map((b) => (
          <li key={b.id}>
            <Link to={`/jlpt-keys/${b.id}/name`} className="btn-paper inline-flex items-center gap-2 rounded-full px-4 py-2 font-display text-sm font-bold">
              {b.short}
              <span className="text-xs font-normal text-ink-faint">{score(`jlpt-keys-${b.id}`, b.items.length)}</span>
            </Link>
          </li>
        ))}
        {themes.map((l) => (
          <li key={l.id}>
            <Link to={`/name-them-all/${l.id}`} className="btn-paper inline-flex items-center gap-2 rounded-full px-4 py-2 font-display text-sm font-bold">
              {l.title.replace(' in Japanese', '')}
              <span className="text-xs font-normal text-ink-faint">{score(l.id, l.answers.length)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** To the Last: a whole level, item by item, until none is left (src/arcade/toTheLast.ts). */
function ToTheLastRow() {
  return (
    <section className="space-y-3">
      <h2 className="font-display text-sm uppercase tracking-[0.25em] text-ink-faint">To the last</h2>
      <p className="max-w-xl text-sm text-ink-soft">
        A whole level, one word, kanji or grammar point at a time: type the answer, and a right one never comes back. Clear them all to finish — your progress is
        kept, so a level can take as many sittings as it needs.
      </p>
      <div className="overflow-x-auto">
        <table className="text-sm">
          <tbody>
            {JLPT_LEVELS.map((l) => (
              <tr key={l.level}>
                <th className="pr-3 text-left font-display">{l.level}</th>
                {LAST_KINDS.map((kind) => {
                  const p = loadLast(l.level, kind);
                  const total = lastItems(l.level, kind).length;
                  return (
                    <td key={kind} className="p-1">
                      <Link to={`/jlpt-last/${l.level}/${kind}`} className="btn-paper inline-flex w-full items-center justify-between gap-2 rounded-full px-3 py-1.5 font-display font-bold">
                        {LAST_KIND_LABEL[kind]}
                        <span className="text-xs font-normal text-ink-faint">
                          {total - p.left.length}/{total}
                        </span>
                      </Link>
                    </td>
                  );
                })}
              </tr>
            ))}
            {/* The kana: the basic syllabary of each script. */}
            <tr>
              <th className="pr-3 text-left font-display">Kana</th>
              {KANA_KINDS.map((kind) => {
                const p = loadLast('Kana', kind);
                const total = lastItems('Kana', kind).length;
                return (
                  <td key={kind} className="p-1">
                    <Link to={`/jlpt-last/Kana/${kind}`} className="btn-paper inline-flex w-full items-center justify-between gap-2 rounded-full px-3 py-1.5 font-display font-bold">
                      {LAST_KIND_LABEL[kind]}
                      <span className="text-xs font-normal text-ink-faint">
                        {total - p.left.length}/{total}
                      </span>
                    </Link>
                  </td>
                );
              })}
            </tr>
            {/* The periodic table: every element's Japanese name, on the table as it's drawn (src/arcade/elements.ts). */}
            <tr>
              <th className="pr-3 text-left font-display" lang="ja">
                元素
              </th>
              <td className="p-1" colSpan={2}>
                <Link to="/jlpt-elements" className="btn-paper inline-flex w-full items-center justify-between gap-2 rounded-full px-3 py-1.5 font-display font-bold">
                  ⚗ Tableau périodique
                  <span className="text-xs font-normal text-ink-faint">
                    {ELEMENTS.length - loadElements().left.length}/{ELEMENTS.length}
                  </span>
                </Link>
              </td>
            </tr>
            {/* The owner's kanji table: the 214 radicals, and the kanji under them, board by board (src/arcade/kanjiKeys.ts). */}
            <tr>
              <th className="pr-3 text-left align-top font-display" lang="ja">
                部首
              </th>
              <td className="p-1" colSpan={3}>
                <ul className="flex flex-wrap gap-2">
                  {KEY_BOARDS.map((b) => (
                    <li key={b.id}>
                      <Link to={`/jlpt-keys/${b.id}`} className="btn-paper inline-flex items-center gap-2 rounded-full px-3 py-1.5 font-display font-bold">
                        {b.short}
                        <span className="text-xs font-normal text-ink-faint">
                          {b.items.length - loadKeys(b).left.length}/{b.items.length}
                        </span>
                      </Link>
                    </li>
                  ))}
                  {/* The kanji by the part that gives their sound (src/pages/JlptSounds.tsx). */}
                  <li>
                    <Link to="/jlpt-sounds" className="btn-paper inline-flex items-center gap-2 rounded-full px-3 py-1.5 font-display font-bold">
                      <span lang="ja">音</span> Familles par son
                    </Link>
                  </li>
                </ul>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** "Your deck" (Customise): the levels and kinds picked, mixed. */
const JLPT_OPTIONS = [
  ...JLPT_LEVELS.map((l) => ({ key: l.level, label: l.level, group: 'Levels' })),
  { key: 'vocab', label: '語 Words', group: 'Kinds' },
  { key: 'kanji', label: '字 Kanji', group: 'Kinds' },
];
function customDeck(picks: string[]): JlptDeck | undefined {
  const entries = JLPT_LEVELS.filter((l) => picks.includes(l.level)).flatMap((l) => l.decks.filter((d) => picks.includes(d.kind)).flatMap((d) => d.entries));
  return entries.length ? { id: 'custom', level: 'All', kind: 'theme', label: 'Your deck', icon: '🎛', entries } : undefined;
}

/** /jlpt and /jlpt/:deck ("review": the review list) */
export default function Jlpt() {
  const { deck: id, level } = useParams();
  const { picks, setPicks } = useCustomPicks('omnidle-custom-jlpt', JLPT_OPTIONS);
  const [grammar, setGrammar] = useState<string | null>(null);
  const nameLang = useProgress((s) => s.nameLang);
  const japaneseTitle = nameLang === 'fr' ? 'Japonais' : 'Japanese';
  if (level) {
    const l = JLPT_LEVELS.find((x) => x.level.toLowerCase() === level.toLowerCase());
    return l ? <LevelList key={l.level} level={l.level} /> : <Navigate to="/jlpt" replace />;
  }
  if (id === 'grammar-review') {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <div>
          <Link to="/jlpt" className="font-display text-sm font-semibold tracking-wider text-ink-soft hover:text-ink">
            ← Japanese
          </Link>
          <h1 className="text-4xl font-bold">🔁 Grammar Review</h1>
          <p className="text-sm text-ink-soft">The grammar points you kept, with gaps. No clock, and a miss doesn&apos;t end it. {JLPT_LEARNED} right in a row and a point is learned.</p>
        </div>
        <GrammarReview />
      </div>
    );
  }
  // Write: a level's kanji (n5-write…) or a kana script (kana-hiragana-write), drawn.
  const write = id && /^(.+)-write$/.exec(id);
  if (write) {
    const base = jlptDeck(/^n[1-5]$/.test(write[1]) ? `${write[1]}-kanji` : write[1]);
    if (!base || (base.kind !== 'kanji' && base.kind !== 'kana')) return <Navigate to="/jlpt" replace />;
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <div>
          <Link to="/jlpt" className="font-display text-sm font-semibold tracking-wider text-ink-soft hover:text-ink">
            ← Japanese
          </Link>
          <h1 className="text-4xl font-bold">✍️ {base.kind === 'kana' ? `Write ${base.label}` : `${base.level} · Write the kanji`}</h1>
          <p className="text-sm text-ink-soft">
            {base.kind === 'kana' ? 'Its romaji is given: draw the kana' : 'Its meaning and readings are given: draw the kanji'} with your finger or the mouse, then see it over your drawing and say
            whether you had it. No clock.
          </p>
        </div>
        <WriteGame key={base.id} deck={base} />
      </div>
    );
  }
  if (id) {
    // A level's grammar: its patterns with gaps to fill (the old sentence game's address leads there too).
    const fill = /^(n[1-5])-fill$/.exec(id);
    if (fill) return <FillPage key={id} level={fill[1].toUpperCase()} />;
    const grammar = /^(n[1-5])-(grammar|sentences)$/.exec(id);
    if (grammar) return grammar[2] === 'grammar' ? <GrammarPage key={id} level={grammar[1].toUpperCase()} /> : <Navigate to={`/jlpt/${grammar[1]}-grammar`} replace />;
    const deck = id === 'review' ? reviewDeck([]) : id === 'custom' ? customDeck(picks) : jlptDeck(id);
    if (!deck) return <Navigate to="/jlpt" replace />;
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <div>
          <Link to="/jlpt" className="font-display text-sm font-semibold tracking-wider text-ink-soft hover:text-ink">
            ← Japanese
          </Link>
          <h1 className="text-4xl font-bold">
            {deck.icon && `${deck.icon} `}
            {deck.label}
          </h1>
          {deck.kind === 'review' && <p className="text-sm text-ink-soft">No clock, and a miss doesn&apos;t end it. {JLPT_LEARNED} right in a row and a word is learned.</p>}
        </div>
        <Game key={deck.id} deck={deck} />
      </div>
    );
  }
  return (
    <div className="space-y-8">
      <div>
        <Link to="/games" className="font-display text-sm font-semibold tracking-wider text-ink-soft hover:text-ink">
          ← Games
        </Link>
        <h1 className="text-5xl font-bold">{japaneseTitle}</h1>
        <p className="max-w-xl text-ink-soft">
          Japanese from N5 to N1: a word or a kanji, four answers — its meaning or its reading. Faster and faster, until the first mistake. Keys 1–4 answer.
        </p>
      </div>
      <OfTheDay />
      <KanjiRecall />
      {/* For beginners: the two kana scripts, read in romaji. */}
      <section className="space-y-3">
        <h2 className="font-display text-sm uppercase tracking-[0.25em] text-ink-faint">Start here · the kana</h2>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {KANA_DECKS.map((d) => (
            <DeckCard key={d.id} deck={d} glyph={d.icon!} title={d.label} />
          ))}
          {KANA_DECKS.map((d) => (
            <WriteCard key={`${d.id}-write`} deck={d} title={`Write ${d.label}`} />
          ))}
        </ul>
      </section>
      <section className="space-y-3">
        <h2 className="font-display text-sm uppercase tracking-[0.25em] text-ink-faint">The list, level by level</h2>
        <ul className="flex flex-wrap gap-2">
          <li>
            <Link to="/jlpt/grammar" className="btn-accent inline-flex items-center gap-2 rounded-full px-4 py-2 font-display text-sm font-bold">
              📚 All the grammar
              <span className="text-xs font-normal opacity-80">the list + your books</span>
            </Link>
          </li>
          {JLPT_LEVELS.map((l) => (
            <li key={l.level}>
              <Link to={`/jlpt/list/${l.level.toLowerCase()}`} className="btn-paper inline-flex items-center gap-2 rounded-full px-4 py-2 font-display text-sm font-bold">
                📖 {l.level}
                <span className="text-xs font-normal text-ink-faint">
                  {l.decks[1].entries.length} kanji · {l.decks[0].entries.length} words · {l.grammar.length} grammar
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <section className="space-y-3">
        <h2 className="font-display text-sm uppercase tracking-[0.25em] text-ink-faint">Your books</h2>
        <ul className="flex flex-wrap gap-2">
          <li>
            <Link to="/jlpt/books/mimi-n2" className="btn-paper inline-flex items-center gap-2 rounded-full px-4 py-2 font-display text-sm font-bold">
              📕 <span lang="ja">耳から覚える 文法トレーニング N2</span>
              <span className="text-xs font-normal text-ink-faint">110 grammar · AI notes</span>
            </Link>
          </li>
          <li>
            <Link to="/jlpt/books/mimi-n3" className="btn-paper inline-flex items-center gap-2 rounded-full px-4 py-2 font-display text-sm font-bold">
              📘 <span lang="ja">耳から覚える 文法トレーニング N3</span>
              <span className="text-xs font-normal text-ink-faint">110 grammar · AI notes</span>
            </Link>
          </li>
          <li>
            <Link to="/jlpt/books/chukyu" className="btn-paper inline-flex items-center gap-2 rounded-full px-4 py-2 font-display text-sm font-bold">
              📗 <span lang="ja">中級へ行こう 文型と表現55</span>
              <span className="text-xs font-normal text-ink-faint">55 grammar · AI notes</span>
            </Link>
          </li>
        </ul>
      </section>
      <section className="space-y-3">
        <h2 className="font-display text-sm uppercase tracking-[0.25em] text-ink-faint">Your deck</h2>
        <Customise options={JLPT_OPTIONS} picks={picks} onChange={setPicks} noun="filter" problem={(customDeck(picks)?.entries.length ?? 0) < 8 ? 'Pick at least one level and one kind (words or kanji).' : null} />
        {(customDeck(picks)?.entries.length ?? 0) >= 8 && (
          <ul className="grid gap-4 sm:grid-cols-3">
            <DeckCard deck={customDeck(picks)!} glyph="🎛" title="Your deck" />
          </ul>
        )}
      </section>
      <ReviewList />
      <GrammarReviewList />
      <section className="space-y-3">
        <h2 className="font-display text-sm uppercase tracking-[0.25em] text-ink-faint">Themes · every level</h2>
        <ul className="grid gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {JLPT_THEMES.map((d) => (
            <DeckCard key={d.id} deck={d} glyph={d.icon!} title={d.label} />
          ))}
        </ul>
      </section>
      <PhraseThemes />
      <NameThemAllRow />
      <ToTheLastRow />
      {JLPT_LEVELS.map((l) => (
        <section key={l.level} className="space-y-3">
          <h2 className="font-display text-sm uppercase tracking-[0.25em] text-ink-faint">{l.level}</h2>
          <ul className="grid gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {l.decks.map((d) => (
              <DeckCard key={d.id} deck={d} glyph={d.kind === 'vocab' ? '語' : '字'} title={d.kind === 'vocab' ? 'Vocabulary' : 'Kanji'} />
            ))}
            <WriteCard deck={l.decks.find((d) => d.kind === 'kanji')!} title="Write the kanji" />
            <GrammarCard level={l.level} points={l.grammar.length} open={grammar === l.level} onToggle={() => setGrammar(grammar === l.level ? null : l.level)} />
            <FillCard level={l.level} />
          </ul>
          {grammar === l.level && (
            <ul lang="ja" className="page animate-pop flex flex-wrap gap-2 rounded-md p-4">
              {l.grammar.map((g) => (
                <li key={g} className="rounded-full border border-rule-strong px-3 py-1 text-sm" title={grammarMeaning(l.level, g, nameLang)?.text}>
                  {g}
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
      <p className="text-xs text-ink-faint">Lists: {JLPT_SOURCE}.</p>
    </div>
  );
}

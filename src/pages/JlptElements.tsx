import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CATEGORY_COLOUR, CATEGORY_NAME, ELEMENTS, afterAnswer, elementAsk, elementById, elementRight, freshElements, loadElements, saveElements, type ChemElement, type ElementCategory } from '../arcade/elements';
import { hashString } from '../lib/rng';
import { celebrateBig, shake } from '../lib/fx';
import { sfx } from '../lib/sfx';
import { useProgress } from '../store/progress';

const REVEAL_MS = 1300;
const KEY = 'jlpt-last:elements';
const QUESTION = { meaning: 'Which element is it — or how is it read?', reading: 'How is it read?' };
const PLACEHOLDER = { meaning: 'The element (English or French), its symbol, or the reading in kana or romaji…', reading: 'The reading, in kana or romaji…' };

/** /jlpt-elements — To the Last on the periodic table: every element's Japanese name, until none is left. */
export default function JlptElements() {
  const recordBest = useProgress((s) => s.recordBest);
  const payCleared = useProgress((s) => s.payCleared);
  const lang = useProgress((s) => s.nameLang) === 'fr' ? 'fr' : 'en';
  const [progress, setProgress] = useState(loadElements);
  const [typed, setTyped] = useState('');
  const [state, setState] = useState<'guess' | 'right' | 'wrong'>('guess');
  const [clearPay, setClearPay] = useState(-1);
  const [look, setLook] = useState<ChemElement | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const arena = useRef<HTMLDivElement>(null);

  const total = ELEMENTS.length;
  const entry = elementById(progress.left[0] ?? '');
  const seed = hashString(`${entry?.id}:${progress.right + progress.wrong}`);
  const ask = entry ? elementAsk(entry, seed) : 'meaning';
  const left = new Set(progress.left);

  useEffect(() => {
    if (state === 'guess') field.current?.focus();
  }, [state, entry]);

  const move = (right: boolean) => {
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
      window.setTimeout(() => move(true), REVEAL_MS);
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
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="mx-auto max-w-2xl">
        <Link to="/jlpt" className="font-display text-sm font-semibold tracking-wider text-ink-soft hover:text-ink">
          ← Japanese
        </Link>
        <h1 className="text-5xl font-bold leading-tight sm:text-6xl">To the Last</h1>
        <p className="mt-1 flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-ink px-3 py-1 font-display text-lg font-bold text-paper">元素</span>
          <span className="rounded-full border-2 border-ink px-3 py-0.5 font-display text-lg font-bold">⚗ Periodic table</span>
        </p>
        <p className="text-sm text-ink-soft">
          All {total} elements by their Japanese name, one at a time: say which element it is (in English or French, or its symbol) or how it&apos;s read. Right, and it
          takes its place in the table for good; wrong, and it comes back a little later. Fill the whole table to finish — your progress is kept on this device.
        </p>
      </div>
      <div className="mx-auto max-w-2xl space-y-1">
        <div className="flex items-end justify-between font-display text-sm text-ink-soft">
          <span>
            <span className="font-serif text-2xl font-bold text-ink">{done}</span> / {total} cleared · {progress.left.length} left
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
          <p className="font-display text-xl font-bold">All {total} elements cleared — the periodic table, to the last.</p>
          <p className="text-sm text-ink-soft">
            {progress.right} right answers, {progress.wrong} misses along the way.
          </p>
          {clearPay > 0 && <p className="animate-pop font-display text-lg font-bold text-ochre">🏆 +{clearPay} DleCoins for clearing it all!</p>}
          <button type="button" onClick={restart} className="btn-ink rounded-md px-6 py-3 font-display font-bold tracking-wider">
            Start over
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
                  {entry.forms.length > 1 && <span className="text-ink-faint"> · also {entry.forms.slice(1).join(', ')}</span>}
                </p>
                <p className="animate-pop text-sm text-ink-faint">
                  {entry.number} · {entry.symbol} · {entry.meaning[lang]}
                </p>
              </>
            )}
            {state === 'right' && <p className="animate-pop font-display text-sm font-bold text-hit">✓ In the table</p>}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (state === 'wrong') move(false);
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
            {state === 'wrong' ? (
              <button type="submit" autoFocus className="btn-ink rounded-md px-5 font-display font-bold tracking-wider">
                Next ↵
              </button>
            ) : (
              <button type="submit" disabled={state !== 'guess' || !typed.trim()} className="btn-ink rounded-md px-5 font-display font-bold tracking-wider disabled:opacity-50">
                ↵
              </button>
            )}
          </form>
          {state === 'wrong' && <p className="animate-pop text-center text-sm text-ink-soft">Not this time — it comes back a little later.</p>}
        </div>
      )}

      <PeriodicTable shown={shown} current={state !== 'guess' ? entry?.id : undefined} lang={lang} onLook={setLook} />
      {look && (
        <div className="page mx-auto flex max-w-md items-center gap-4 rounded-md p-4">
          <span className="grid size-16 shrink-0 place-items-center rounded font-sans text-2xl font-bold normal-case text-[#1b1530]" style={{ background: CATEGORY_COLOUR[look.category] }}>
            {look.symbol}
          </span>
          <div className="min-w-0 text-left">
            <p lang="ja" className="font-serif text-2xl font-bold">
              {look.forms.join(' / ')}
            </p>
            <p lang="ja" className="text-ink-soft">
              {look.reading}
            </p>
            <p className="text-sm text-ink-faint">
              {look.number} · {look.meaning[lang]} · {CATEGORY_NAME[look.category][lang]}
            </p>
          </div>
          <button type="button" onClick={() => setLook(null)} className="ml-auto self-start text-ink-faint hover:text-ink" aria-label="Close">
            ✕
          </button>
        </div>
      )}
      <div className="text-right">
        <button type="button" onClick={restart} className="text-xs text-ink-faint underline hover:text-ink">
          Start the table over
        </button>
      </div>
      <p className="text-xs text-ink-faint">Names and readings checked against JMdict (jisho.org, CC BY-SA). Layout and colours after Wikimedia&apos;s periodic table.</p>
    </div>
  );
}

const CATEGORIES = Object.keys(CATEGORY_COLOUR) as ElementCategory[];

/**
 * The table as it's usually drawn: 18 groups, 7 periods, the lanthanides and actinides in two rows below (their
 * place marked 57–71 and 89–103). In French, as on the owner's picture (their call): a cleared element shows its name,
 * number and symbol, and opens its card (with its Japanese name) on a tap; the others are only their category's colour, faded.
 */
function PeriodicTable({ shown, current, lang, onLook }: { shown: (e: ChemElement) => boolean; current?: string; lang: 'en' | 'fr'; onLook: (e: ChemElement) => void }) {
  return (
    <div className="space-y-3">
      <div className="overflow-x-auto pb-2">
        <div className="mx-auto grid min-w-[760px] max-w-5xl gap-[3px]" style={{ gridTemplateColumns: 'repeat(18, minmax(0, 1fr))', gridTemplateRows: 'repeat(7, auto) 10px repeat(2, auto)' }}>
          {ELEMENTS.map((e) => {
            const open = shown(e);
            const here = e.id === current;
            return (
              <button
                type="button"
                key={e.id}
                disabled={!open}
                onClick={() => onLook(e)}
                title={open ? `${e.number} ${e.symbol} · ${e.text} (${e.reading}) · ${e.meaning[lang]}` : undefined}
                className={`relative flex aspect-[4/5] min-w-0 flex-col items-center justify-center overflow-hidden rounded-[3px] border text-[#1b1530] transition ${here ? 'z-10 scale-125 border-2 border-[#1b1530] shadow-lg' : 'border-black/25'} ${open ? 'animate-pop cursor-pointer hover:brightness-95' : 'cursor-default opacity-30'}`}
                style={{ gridColumn: e.col, gridRow: e.row, background: CATEGORY_COLOUR[e.category] }}
              >
                {open && (
                  <>
                    <span lang="fr" className="line-clamp-2 max-w-full hyphens-auto break-words px-0.5 text-center text-[7px] leading-[1.1] sm:text-[9px]">
                      {e.meaning.fr[0].toUpperCase() + e.meaning.fr.slice(1)}
                    </span>
                    <span className="text-[8px] font-bold leading-none sm:text-[10px]">{e.number}</span>
                    <span className="font-sans text-sm font-bold normal-case leading-none sm:text-lg">{e.symbol}</span>
                  </>
                )}
              </button>
            );
          })}
          {/* Where the lanthanides and actinides go. */}
          <span className="flex items-center justify-center rounded-[3px] border border-black/25 text-[9px] font-bold text-[#1b1530]" style={{ gridColumn: 3, gridRow: 6, background: CATEGORY_COLOUR.lanthanide }}>
            57–71
          </span>
          <span className="flex items-center justify-center rounded-[3px] border border-black/25 text-[9px] font-bold text-[#1b1530]" style={{ gridColumn: 3, gridRow: 7, background: CATEGORY_COLOUR.actinide }}>
            89–103
          </span>
        </div>
      </div>
      <ul className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-xs text-ink-soft">
        {CATEGORIES.map((c) => (
          <li key={c} className="flex items-center gap-1">
            <span className="inline-block size-3 rounded-sm border border-black/25" style={{ background: CATEGORY_COLOUR[c] }} />
            {CATEGORY_NAME[c].fr}
          </li>
        ))}
      </ul>
    </div>
  );
}

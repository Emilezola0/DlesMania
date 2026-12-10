import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { type ChemElement } from '../arcade/elements';
import { ES_ELEMENTS, ES_ELEMENTS_SOURCE, esElementAliases, esElementOf } from '../arcade/elementsEs';
import { PeriodicTable, cap } from '../components/PeriodicTable';
import { Coins } from '../components/DleCoin';
import { clearedToday, clearReward } from '../gacha/economy';
import { matchAnswer } from '../lib/boss';
import { todayKey } from '../lib/date';
import { useTypeToFocus } from '../lib/focus';
import { celebrateBig } from '../lib/fx';
import { sfx } from '../lib/sfx';
import { useProgress } from '../store/progress';
import { EsElementCard, esTitle } from './EspanolElements';

/** Its best and reward key, as Name Them All's lists ("ntl:…"). */
const KEY = 'ntl:es-elements';
/** 30 minutes for the 118 (the owner's call). */
const SECONDS = 30 * 60;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`;
/** The list as Name Them All matches it: each element by its Spanish name, any spelling the RAE accepts, with its article or not. */
const PROMPT = { prompt: 'Tabla periódica', count: ES_ELEMENTS.length, answers: ES_ELEMENTS.map((e) => ({ name: e.name, aliases: esElementAliases(e) })) };
const BY_NAME = new Map(ES_ELEMENTS.map((e) => [e.name, e]));
const ELEMENTS = ES_ELEMENTS.map((e) => e.element);
/** The Spanish name an element is found by. */
const nameOf = (e: ChemElement) => esElementOf(e.id)!.name;

/**
 * /espagnol/elements/nomme — Name Them All on the periodic table: every element's Spanish name against the clock, each
 * one taking its place in the table as it's named. All in French but the names (the owner's call).
 */
export default function EspanolElementsName() {
  const best = useProgress((s) => s.bests[KEY] ?? 0);
  const recordBest = useProgress((s) => s.recordBest);
  const payCleared = useProgress((s) => s.payCleared);
  const reward = clearReward(ELEMENTS.length, SECONDS);
  const doneToday = clearedToday(useProgress((s) => s.econ), KEY, todayKey());
  const [state, setState] = useState<'ready' | 'playing' | 'over'>('ready');
  const [found, setFound] = useState<string[]>([]);
  const [left, setLeft] = useState(SECONDS);
  const [text, setText] = useState('');
  const [note, setNote] = useState<{ text: string; good: boolean; key: number } | null>(null);
  const [clearPay, setClearPay] = useState(-1);
  const [look, setLook] = useState<ChemElement | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useTypeToFocus(input);
  const total = ELEMENTS.length;
  const got = useMemo(() => new Set(found), [found]);

  useEffect(() => {
    if (state !== 'playing') return;
    input.current?.focus({ preventScroll: true });
    const t = window.setInterval(() => setLeft((s) => s - 1), 1000);
    return () => window.clearInterval(t);
  }, [state]);
  useEffect(() => {
    if (state === 'playing' && left <= 0) finish(found);
  }, [left]);

  const finish = (names: string[]) => {
    setState('over');
    recordBest(KEY, names.length, { reached: names.length / 3 });
    setClearPay(names.length === total ? payCleared(KEY, total, SECONDS) : -1);
    if (names.length === total) window.setTimeout(() => (sfx.streak(), celebrateBig()), 300);
    else sfx.wrong();
  };
  const accept = (name: string, typo: boolean) => {
    const next = [...found, name];
    setFound(next);
    setText('');
    const e = BY_NAME.get(name)!;
    // What was named, with its article and what it is: learnt as it's named.
    setNote({ text: `${e.art} ${e.name} — ${cap(e.element.meaning.fr)} (${e.element.symbol})${typo ? ' · faute pardonnée' : ''}`, good: true, key: Date.now() });
    sfx.correct();
    if (next.length === total) finish(next);
  };
  // An exact, unambiguous spelling counts as soon as it's typed; Enter forgives typos.
  const onType = (value: string) => {
    setText(value);
    const m = matchAnswer(PROMPT, value, got);
    if (m && m.exact && !m.already) accept(m.name, false);
  };
  const onEnter = () => {
    const m = matchAnswer(PROMPT, text, got, true);
    if (!m) return setNote({ text: `« ${text.trim()} » n'est pas dans le tableau`, good: false, key: Date.now() });
    if (m.already) {
      setText('');
      return setNote({ text: `${m.name} — déjà trouvé`, good: false, key: Date.now() });
    }
    accept(m.name, m.typo);
  };
  const start = () => {
    sfx.click();
    setFound([]);
    setLeft(SECONDS);
    setText('');
    setNote(null);
    setLook(null);
    setClearPay(-1);
    setState('playing');
  };

  const missed = ELEMENTS.filter((e) => !got.has(nameOf(e)));
  return (
    <div lang="fr" className="mx-auto max-w-5xl space-y-5">
      <div className="mx-auto max-w-2xl">
        <Link to="/espagnol" className="font-display text-sm font-semibold tracking-wider text-ink-soft hover:text-ink">
          ← Espagnol
        </Link>
        <h1 className="text-5xl font-bold leading-tight sm:text-6xl">Nomme-les tous</h1>
        <p className="mt-1 flex flex-wrap items-center gap-2">
          <span lang="es" className="rounded-full bg-ink px-3 py-1 font-display text-lg font-bold text-paper">
            Elementos
          </span>
          <span className="rounded-full border-2 border-ink px-3 py-0.5 font-display text-lg font-bold">⚗ Tableau périodique</span>
        </p>
        <p className="text-sm text-ink-soft">
          Nomme le plus d&apos;éléments possible avant la fin du temps, en espagnol (hidrógeno, el hidrógeno : un accent oublié passe). Chacun prend sa place dans le tableau dès
          qu&apos;il est trouvé.
        </p>
      </div>

      <div className="mx-auto max-w-2xl space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <p className="font-serif text-3xl font-bold tabular-nums">
            {found.length}
            <span className="text-base text-ink-faint"> / {total}</span>
          </p>
          <p className={`font-serif text-3xl font-bold tabular-nums ${state === 'playing' && left <= 10 ? 'text-coral' : ''}`}>{clock(left)}</p>
        </div>
        {state === 'ready' && (
          <div className="page space-y-3 rounded-md p-6 text-center">
            <p className="text-ink-soft">
              {total} éléments à trouver en {clock(SECONDS)}. Tape un nom : il compte dès qu&apos;il est bien écrit (Entrée pardonne une faute de frappe).
            </p>
            {best > 0 && (
              <p className="text-sm text-ink-faint">
                Ton record : {best} / {total}
              </p>
            )}
            <p className="text-sm text-ink-soft">
              Les trouver tous : {doneToday ? 'déjà fait aujourd’hui (une petite récompense seulement)' : <>+<Coins n={reward} /></>}
            </p>
            <button type="button" data-next onClick={start} className="btn-ink rounded-md px-6 py-3 font-display font-bold tracking-wider">
              Commencer
            </button>
          </div>
        )}
        {state === 'playing' && (
          <div className="flex gap-2">
            <input
              ref={input}
              value={text}
              onChange={(e) => onType(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && text.trim() && onEnter()}
              lang="es"
              placeholder="Un élément, en espagnol…"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              className="w-full rounded-xl border border-rule-strong bg-card/90 px-4 py-3 text-lg outline-none ring-accent/30 transition placeholder:text-ink-faint focus:border-accent focus:ring-4"
            />
            <button type="button" onClick={() => finish(found)} className="btn-paper shrink-0 rounded-md px-4 font-display text-sm font-semibold">
              Abandonner
            </button>
          </div>
        )}
        <p className="min-h-5 text-center text-sm font-semibold" aria-live="polite">
          {note && state === 'playing' && (
            <span key={note.key} lang="es" className={`animate-pop inline-block ${note.good ? 'text-hit' : 'text-coral'}`}>
              {note.good ? `✓ ${note.text}` : note.text}
            </span>
          )}
        </p>
        {state === 'over' && (
          <div className="animate-pop space-y-3 rounded-md border border-rule-strong bg-card p-5 text-center">
            <p className="font-display text-sm uppercase tracking-widest text-ink-soft">{found.length === total ? 'Tous trouvés !' : left <= 0 ? 'Temps écoulé' : 'Terminé'}</p>
            <p className="font-serif text-5xl font-bold">
              {found.length}
              <span className="text-xl text-ink-faint"> / {total}</span>
            </p>
            {clearPay > 0 && (
              <p className="animate-pop font-display text-lg font-bold text-ochre">
                🏆 +<Coins n={clearPay} /> pour le tableau complet !
              </p>
            )}
            {found.length > best ? <p className="font-display text-sm font-bold text-ochre">★ Nouveau record</p> : <p className="text-sm text-ink-soft">Record : {best} / {total}</p>}
            <button type="button" onClick={start} className="btn-ink rounded-md px-6 py-3 font-display font-bold tracking-wider">
              Rejouer
            </button>
          </div>
        )}
      </div>

      {/* Found ones in the table as they come; once over, the missed ones too, with a dashed red border. */}
      <PeriodicTable shown={(e) => got.has(nameOf(e)) || state === 'over'} missed={state === 'over' ? (e) => !got.has(nameOf(e)) : undefined} onLook={setLook} titleOf={esTitle} />
      {look && <EsElementCard element={look} onClose={() => setLook(null)} />}
      {/* Once over, the ones missed with their Spanish name, to learn them. */}
      {state === 'over' && missed.length > 0 && (
        <div className="page space-y-2 rounded-md p-4">
          <p className="font-display text-sm font-bold uppercase tracking-widest text-ink-soft">Pas trouvés · {missed.length}</p>
          <ul className="grid grid-cols-2 gap-1.5 text-sm sm:grid-cols-3 lg:grid-cols-4">
            {missed.map((e) => (
              <li key={e.id} className="truncate rounded-md border border-miss/50 bg-miss/10 px-2.5 py-1.5">
                <span lang="es" className="font-semibold">
                  {esElementOf(e.id)!.art} {nameOf(e)}
                </span>{' '}
                <span className="text-xs text-ink-faint">· {cap(e.meaning.fr)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-xs text-ink-faint">{ES_ELEMENTS_SOURCE} Disposition et couleurs d&apos;après le tableau périodique de Wikimédia.</p>
    </div>
  );
}

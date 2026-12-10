import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { bare, boardVerbs, conjBoardId, conjNameKey, formsOf, kindRank, personsOf, savePick, type Conj, type ConjLevel, type ConjTense } from '../arcade/espanolConj';
import { Coins } from '../components/DleCoin';
import { clearedToday, clearReward, listSeconds } from '../gacha/economy';
import { todayKey } from '../lib/date';
import { useTypeToFocus } from '../lib/focus';
import { celebrateBig } from '../lib/fx';
import { sfx } from '../lib/sfx';
import { useProgress } from '../store/progress';
import { ConjPicker, kindStyle, useConj } from './EspanolConj';
import { AccentKeys } from '../components/AccentKeys';
import { parseBoard } from './EspanolConjLast';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`;
const low = (s: string) => s.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();

/** /espagnol/conjugaison/nomme/:board — Name Them All: every form of a level's verbs in one tense, against the clock. */
export default function EspanolConjName() {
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
  const id = conjBoardId(tense.id, level);
  const key = conjNameKey(id);
  const best = useProgress((s) => s.bests[key] ?? 0);
  const recordBest = useProgress((s) => s.recordBest);
  const payCleared = useProgress((s) => s.payCleared);
  const doneToday = clearedToday(
    useProgress((s) => s.econ),
    key,
    todayKey(),
  );
  const persons = personsOf(c, tense);
  const verbs = useMemo(() => boardVerbs(c, tense, level, true).sort((a, b) => kindRank(a.kind) - kindRank(b.kind) || a.inf.localeCompare(b.inf, 'es')), [c, tense, level]);
  /** Every square (« hablar#0 ») and its forms; the squares by form as written, and without accents. */
  const { cells, exact, loose } = useMemo(() => {
    const cells = new Map<string, string[]>();
    const exact = new Map<string, string[]>();
    const loose = new Map<string, string[]>();
    const add = (m: Map<string, string[]>, k: string, cell: string) => m.set(k, [...(m.get(k) ?? []), cell]);
    for (const v of verbs)
      formsOf(c, v, tense)!.forEach((fs, i) => {
        if (!fs.length) return;
        const cell = `${v.inf}#${i}`;
        cells.set(cell, fs);
        for (const f of fs) {
          add(exact, low(f), cell);
          add(loose, bare(f), cell);
        }
      });
    return { cells, exact, loose };
  }, [c, verbs, tense]);
  const total = cells.size;
  const seconds = listSeconds(total);
  const reward = clearReward(total, seconds);
  const [state, setState] = useState<'ready' | 'playing' | 'over'>('ready');
  const [found, setFound] = useState<Set<string>>(new Set());
  const [left, setLeft] = useState(seconds);
  const [text, setText] = useState('');
  const [note, setNote] = useState<{ text: string; good: boolean; key: number } | null>(null);
  const [clearPay, setClearPay] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  useTypeToFocus(input);

  useEffect(() => {
    if (state !== 'playing') return;
    input.current?.focus({ preventScroll: true });
    const t = window.setInterval(() => setLeft((s) => s - 1), 1000);
    return () => window.clearInterval(t);
  }, [state]);
  useEffect(() => {
    if (state === 'playing' && left <= 0) finish(found);
  }, [left]);

  const finish = (got: Set<string>) => {
    setState('over');
    recordBest(key, got.size, { reached: got.size / 3 });
    setClearPay(got.size === total ? payCleared(key, total, seconds) : -1);
    if (got.size === total) window.setTimeout(() => (sfx.streak(), celebrateBig()), 300);
    else sfx.wrong();
  };
  const accept = (hits: string[], typed: string, accent: boolean) => {
    const fresh = hits.filter((h) => !found.has(h));
    if (!fresh.length) {
      setText('');
      return setNote({ text: `${typed} — déjà trouvé`, good: false, key: Date.now() });
    }
    const next = new Set([...found, ...fresh]);
    setFound(next);
    setText('');
    const who = fresh.map((h) => `${persons[+h.split('#')[1]]} · ${h.split('#')[0]}`);
    setNote({ text: `${cells.get(fresh[0])![0]} — ${who.slice(0, 3).join(', ')}${who.length > 3 ? '…' : ''}${accent ? ' · accent oublié' : ''}`, good: true, key: Date.now() });
    sfx.correct();
    if (next.size === total) finish(next);
  };
  /** As soon as it's written right, unless a form still to find goes on from it (come… comemos). */
  const onType = (value: string) => {
    setText(value);
    const k = low(value);
    const hits = exact.get(k);
    if (!hits || hits.every((h) => found.has(h))) return;
    const longer = [...exact.keys()].some((f) => f !== k && f.startsWith(k) && exact.get(f)!.some((h) => !found.has(h)));
    if (!longer) accept(hits, value.trim(), false);
  };
  const onEnter = () => {
    const k = low(text);
    const hits = exact.get(k);
    if (hits) return accept(hits, text.trim(), false);
    const near = loose.get(bare(text));
    if (near) return accept(near, text.trim(), true);
    setNote({ text: `« ${text.trim()} » n'est pas sur le tableau`, good: false, key: Date.now() });
  };
  const start = () => {
    if (state === 'playing' && found.size && !window.confirm(`Recommencer ? Les ${found.size} formes trouvées seront perdues.`)) return;
    sfx.click();
    setFound(new Set());
    setLeft(seconds);
    setText('');
    setNote(null);
    setClearPay(-1);
    setState('playing');
    input.current?.focus({ preventScroll: true });
  };
  const insert = (k: string) => {
    onType(text + k);
    input.current?.focus();
  };

  return (
    <div lang="fr" className="mx-auto max-w-5xl space-y-5">
      <div>
        <Link to="/espagnol/conjugaison" className="font-display text-sm font-semibold tracking-wider text-ink-soft hover:text-ink">
          ← Conjugaison
        </Link>
        <h1 className="text-5xl font-bold leading-tight sm:text-6xl">Nomme-les tous</h1>
        <p className="text-sm text-ink-soft">
          Toutes les formes des {verbs.length} verbes du {level} au {tense.fr.toLowerCase()}, avant la fin du temps. Une forme écrite remplit toutes les cases où elle va ; un accent
          oublié passe avec Entrée.
        </p>
      </div>
      <ConjPicker
        c={c}
        tense={tense.id}
        level={level}
        onChange={(p) => {
          savePick(p);
          navigate(`/espagnol/conjugaison/nomme/${conjBoardId(p.tense, p.level)}`);
        }}
      />
      <div className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <p className="font-serif text-3xl font-bold tabular-nums">
            {found.size}
            <span className="text-base text-ink-faint"> / {total}</span>
          </p>
          <p className={`font-serif text-3xl font-bold tabular-nums ${state === 'playing' && left <= 10 ? 'text-coral' : ''}`}>{clock(left)}</p>
        </div>
        {state === 'ready' && (
          <div className="page space-y-3 rounded-md p-6 text-center">
            <p className="text-ink-soft">
              {total} formes à trouver en {clock(seconds)}.
            </p>
            {best > 0 && (
              <p className="text-sm text-ink-faint">
                Ton record : {best} / {total}
              </p>
            )}
            <p className="text-sm text-ink-soft">
              Les trouver toutes :{' '}
              {doneToday ? (
                'déjà fait aujourd’hui (une petite récompense seulement)'
              ) : (
                <>
                  +<Coins n={reward} />
                </>
              )}
            </p>
            <button type="button" data-next onClick={start} className="btn-ink rounded-md px-6 py-3 font-display font-bold tracking-wider">
              Commencer
            </button>
          </div>
        )}
        {state === 'playing' && (
          <div className="space-y-2">
            <div className="flex gap-2">
              <input
                ref={input}
                value={text}
                lang="es"
                onChange={(e) => onType(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && text.trim() && onEnter()}
                placeholder="Une forme conjuguée…"
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                className="w-full rounded-xl border border-rule-strong bg-card/90 px-4 py-3 text-lg outline-none ring-accent/30 transition placeholder:text-ink-faint focus:border-accent focus:ring-4"
              />
              <button type="button" onClick={start} className="btn-paper shrink-0 rounded-md px-3 font-display text-sm font-semibold">
                ↺ Recommencer
              </button>
              <button type="button" onClick={() => finish(found)} className="btn-paper shrink-0 rounded-md px-3 font-display text-sm font-semibold">
                Abandonner
              </button>
            </div>
            <AccentKeys onKey={insert} />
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
            <p className="font-display text-sm uppercase tracking-widest text-ink-soft">{found.size === total ? 'Toutes trouvées !' : left <= 0 ? 'Temps écoulé' : 'Terminé'}</p>
            <p className="font-serif text-5xl font-bold">
              {found.size}
              <span className="text-xl text-ink-faint"> / {total}</span>
            </p>
            {clearPay > 0 && (
              <p className="animate-pop font-display text-lg font-bold text-ochre">
                🏆 +<Coins n={clearPay} /> pour le tableau entier !
              </p>
            )}
            {found.size > best ? (
              <p className="font-display text-sm font-bold text-ochre">★ Nouveau record</p>
            ) : (
              <p className="text-sm text-ink-soft">
                Record : {best} / {total}
              </p>
            )}
            <button type="button" onClick={start} className="btn-ink rounded-md px-6 py-3 font-display font-bold tracking-wider">
              Rejouer
            </button>
          </div>
        )}
      </div>

      <div className="page overflow-x-auto rounded-md p-3">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-ink-faint" lang="es">
              <th className="px-1 py-1" />
              {persons.map((p) => (
                <th key={p} className="px-1 py-1 font-normal">
                  {p}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {verbs.map((v) => (
              <tr key={v.inf} className="border-t border-rule">
                <th className="whitespace-nowrap px-1 py-0.5 text-left" title={v.fr}>
                  <span lang="es" className="rounded border px-1.5 font-serif" style={kindStyle(v.kind, true)}>
                    {v.inf}
                  </span>
                </th>
                {persons.map((_, i) => {
                  const cell = `${v.inf}#${i}`;
                  if (!cells.has(cell)) return <td key={i} className="px-1 text-ink-faint">—</td>;
                  const got = found.has(cell);
                  const show = got || state === 'over';
                  return (
                    <td key={i} lang="es" className={`whitespace-nowrap px-1 py-0.5 font-serif ${got ? 'text-hit' : show ? 'text-miss' : ''}`}>
                      {show ? cells.get(cell)!.join(' / ') : <span className="text-ink-faint">·</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-ink-faint">{c.source}.</p>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ES_LEVEL_NAME, GENDER_NAME, withArticle, type EsEntry } from '../arcade/espanol';
import { dictationSaid, dictationWords, judgeDictation, type DictationVerdict } from '../arcade/espanolDictee';
import { AccentKeys } from '../components/AccentKeys';
import { celebrateBig, shake } from '../lib/fx';
import { sfx } from '../lib/sfx';
import { canSpeak, speakEs } from '../lib/spanishVoice';
import { useProgress } from '../store/progress';
import { EsKeep, SayButton } from './Espanol';

// /espagnol/dictee/:level — the dictation (src/arcade/espanolDictee.ts): a word said, to write. All in French.

/** Whether the browser has a Spanish voice, once its voices are there (they come late in some browsers). */
function useSpanishVoice() {
  const [ok, setOk] = useState(canSpeak);
  useEffect(() => {
    if (ok || typeof speechSynthesis === 'undefined') return;
    const check = () => setOk(canSpeak());
    speechSynthesis.addEventListener?.('voiceschanged', check);
    const late = window.setTimeout(check, 1500);
    return () => {
      speechSynthesis.removeEventListener?.('voiceschanged', check);
      window.clearTimeout(late);
    };
  }, [ok]);
  return ok;
}

export default function EspanolDictee() {
  const level = (useParams().level ?? '').toUpperCase();
  const words = useMemo(() => dictationWords(level), [level]);
  const voice = useSpanishVoice();
  if (!words.length) return <Navigate to="/espagnol" replace />;
  return (
    <div lang="fr" className="mx-auto max-w-2xl space-y-6">
      <div>
        <Link to="/espagnol" className="font-display text-sm font-semibold tracking-wider text-ink-soft hover:text-ink">
          ← Espagnol
        </Link>
        <h1 className="text-4xl font-bold">🎧 Dictée · {level}</h1>
        <p className="text-sm text-ink-soft">
          Un mot du niveau {level} ({ES_LEVEL_NAME[level]}) dit en espagnol, un nom avec son article : écris-le, l&apos;article si tu veux. Pas de chrono, jusqu&apos;à la
          première erreur. Un accent oublié passe, sauf s&apos;il fait un autre mot (papa, papá) ; un mot qui se dit pareil passe aussi (hola, ola). Entrée sans rien écrire :
          réécouter.
        </p>
      </div>
      {voice ? <Game key={level} level={level} words={words} /> : <NoVoice />}
      <p className="text-xs text-ink-faint">Mots : Plan Curricular del Instituto Cervantes · voix : celle de ton navigateur · français écrit par IA, à vérifier.</p>
    </div>
  );
}

/** No Spanish voice in this browser: where to find one. */
function NoVoice() {
  return (
    <div className="page space-y-2 rounded-md p-5 text-sm text-ink-soft">
      <p className="font-display font-bold text-ink">Ton navigateur n&apos;a pas de voix espagnole, et la dictée en a besoin.</p>
      <p>
        Sous Windows : Paramètres → Heure et langue → Voix, ajoute une voix espagnole. Sur Mac : Réglages Système → Accessibilité → Contenu énoncé. Sur un téléphone, la voix du
        système suffit en général. Puis recharge la page.
      </p>
    </div>
  );
}

/** A level's dictation: a word said, written, to the first mistake. */
function Game({ level, words }: { level: string; words: EsEntry[] }) {
  const key = `es:${level.toLowerCase()}-dictee`;
  const best = useProgress((s) => s.bests[key] ?? 0);
  const recordBest = useProgress((s) => s.recordBest);
  const addReview = useProgress((s) => s.addEsReview);
  const recent = useRef<string[]>([]);
  const draw = () => {
    const fresh = words.filter((e) => !recent.current.includes(e.id));
    const pool = fresh.length ? fresh : words;
    const e = pool[Math.floor(Math.random() * pool.length)];
    recent.current = [e.id, ...recent.current].slice(0, Math.floor(words.length / 2));
    return e;
  };
  const [entry, setEntry] = useState(draw);
  // The browser speaks only after a tap or a key: the first word waits for ▶.
  const [started, setStarted] = useState(false);
  const [typed, setTyped] = useState('');
  const [verdict, setVerdict] = useState<DictationVerdict | null>(null);
  const [score, setScore] = useState(0);
  const [before, setBefore] = useState(best);
  const field = useRef<HTMLInputElement>(null);
  const arena = useRef<HTMLDivElement>(null);
  const say = (e: EsEntry = entry, slow = false) => speakEs(dictationSaid(e), slow ? 0.6 : undefined);
  const focus = () => window.setTimeout(() => field.current?.focus(), 0);

  const start = () => {
    sfx.click();
    setStarted(true);
    say();
    focus();
  };
  const submit = () => {
    if (verdict) return;
    // Nothing written: the word again.
    if (!typed.trim()) return say();
    const v = judgeDictation(entry, typed);
    setVerdict(v);
    if (v.right) {
      sfx.correct();
      setScore(score + 1);
      return;
    }
    sfx.wrong();
    shake(arena.current, 10, 420);
    // A word missed goes on the review list.
    addReview([entry.id]);
    setBefore(best);
    if (score > best) window.setTimeout(() => (sfx.streak(), celebrateBig()), 500);
    recordBest(key, score, { reached: score / 2 });
  };
  const next = () => {
    const e = draw();
    setEntry(e);
    setTyped('');
    setVerdict(null);
    say(e);
    focus();
  };
  const restart = () => {
    sfx.click();
    setScore(0);
    next();
  };
  // Once answered, Enter goes on.
  useEffect(() => {
    if (!verdict) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== 'Enter') return;
      ev.preventDefault();
      if (verdict.right) next();
      else restart();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  /** An accented letter, where the caret is. */
  const insert = (k: string) => {
    const el = field.current;
    if (!el || verdict) return;
    const at = el.selectionStart ?? typed.length;
    const end = el.selectionEnd ?? at;
    setTyped(typed.slice(0, at) + k + typed.slice(end));
    window.setTimeout(() => {
      el.focus();
      el.setSelectionRange(at + k.length, at + k.length);
    }, 0);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between">
        <p className="font-serif text-lg italic text-ink-soft">Écoute, écris</p>
        <p className="font-display text-sm text-ink-soft">
          Série <span className="font-serif text-2xl font-bold text-ink">{score}</span> · record {Math.max(best, verdict && !verdict.right ? score : 0)}
        </p>
      </div>
      {!started ? (
        <div className="page space-y-3 rounded-md p-6 text-center">
          <p className="text-ink-soft">{words.length} mots du niveau {level}. Monte le son.</p>
          <button type="button" onClick={start} className="btn-ink rounded-md px-6 py-3 font-display font-bold tracking-wider">
            ▶ Commencer
          </button>
        </div>
      ) : (
        <>
          <div ref={arena} className="page space-y-4 rounded-md p-5 text-center sm:p-7">
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button type="button" onMouseDown={(ev) => ev.preventDefault()} onClick={() => say()} className="btn-paper rounded-full px-5 py-2 text-lg font-bold">
                🔊 Réécouter
              </button>
              <button type="button" onMouseDown={(ev) => ev.preventDefault()} onClick={() => say(entry, true)} className="btn-paper rounded-full px-4 py-2 font-display text-sm font-bold">
                🐢 Lentement
              </button>
            </div>
            <form
              onSubmit={(ev) => {
                ev.preventDefault();
                submit();
              }}
              className="flex gap-2"
            >
              <input
                ref={field}
                lang="es"
                value={typed}
                readOnly={!!verdict}
                onChange={(ev) => setTyped(ev.target.value)}
                placeholder="Écris ce que tu entends…"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                name="dictee"
                className="min-w-0 flex-1 rounded-md border-2 border-rule-strong bg-card px-4 py-3 font-serif text-xl outline-none focus:border-ink"
              />
              <button type="submit" disabled={!!verdict} className="btn-ink rounded-md px-5 font-display font-bold tracking-wider disabled:opacity-50">
                ↵
              </button>
            </form>
            {!verdict && (
              <div className="flex justify-center">
                <AccentKeys onKey={insert} />
              </div>
            )}
            {verdict && (
              <p className={`animate-pop font-display text-sm font-bold ${verdict.right ? 'text-hit' : 'text-coral'}`}>{verdict.right ? '✓ Juste' : '✗ Raté'}</p>
            )}
            {verdict?.note && <p className="text-sm text-ink-soft">{verdict.note}</p>}
          </div>

          {verdict && (
            <>
              {/* The word as it's written, said again, with its French (the point is to learn it). */}
              <div className="page animate-pop space-y-1 rounded-md p-4 text-center">
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <p lang="es" className="font-serif text-4xl font-bold">
                    {withArticle(entry)}
                  </p>
                  <SayButton text={dictationSaid(entry)} big />
                </div>
                {!verdict.right && verdict.typed && (
                  <p className="text-sm text-ink-soft">
                    Tu as écrit : <s lang="es">{verdict.typed}</s>
                  </p>
                )}
                <p className="text-lg">{entry.meaning}</p>
                <p className="text-xs text-ink-faint">
                  {entry.level}
                  {entry.gender && ` · ${GENDER_NAME[entry.gender]}`} · français écrit par IA, à vérifier
                </p>
                <div className="flex justify-center pt-1">
                  <EsKeep id={entry.id} />
                </div>
              </div>
              {verdict.right ? (
                <div className="flex justify-end">
                  <button type="button" onClick={next} className="btn-ink rounded-md px-6 py-3 font-display font-bold tracking-wider">
                    Suivant ↵
                  </button>
                </div>
              ) : (
                <div className="animate-pop space-y-3 rounded-md border border-miss/50 bg-miss/10 p-5 text-center">
                  <p className="font-display text-sm uppercase tracking-widest text-ink-soft">Série terminée</p>
                  <p className="font-serif text-5xl font-bold">{score}</p>
                  {score > before ? <p className="font-display text-sm font-bold text-ochre">★ Nouveau record</p> : <p className="text-sm text-ink-soft">Record : {best}</p>}
                  <p className="text-xs text-ink-faint">Le mot raté va dans ta liste de révision.</p>
                  <button type="button" onClick={restart} className="btn-ink rounded-md px-6 py-3 font-display font-bold tracking-wider">
                    Rejouer ↵
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}

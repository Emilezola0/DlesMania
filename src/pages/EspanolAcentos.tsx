import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ES_LEVEL_NAME, withArticle } from '../arcade/espanol';
import { accentWords, pickable, withTildeAt, type Accent } from '../arcade/espanolAcentos';
import { celebrateBig, shake } from '../lib/fx';
import { sfx } from '../lib/sfx';
import { useProgress } from '../store/progress';
import { EsKeep, SayButton } from './Espanol';

// /espagnol/accents/:level — the accents (src/arcade/espanolAcentos.ts): a PCIC word shown without its written accent,
// the player taps the vowel that takes one, or « pas d'accent ». To the first mistake. All in French.

export default function EspanolAcentos() {
  const level = (useParams().level ?? '').toUpperCase();
  const words = useMemo(() => accentWords(level), [level]);
  if (!words.marked.length) return <Navigate to="/espagnol" replace />;
  return (
    <div lang="fr" className="mx-auto max-w-2xl space-y-6">
      <div>
        <Link to="/espagnol" className="font-display text-sm font-semibold tracking-wider text-ink-soft hover:text-ink">
          ← Espagnol
        </Link>
        <h1 className="text-4xl font-bold">´ Les accents · {level}</h1>
        <p className="text-sm text-ink-soft">
          Un mot du niveau {level} ({ES_LEVEL_NAME[level]}) écrit sans son accent : touche la voyelle qui le prend, ou « pas d&apos;accent ». Un mot sur deux en a un. Jusqu&apos;à
          la première erreur ; chaque réponse montre les syllabes et la règle.
        </p>
      </div>
      <Game key={level} level={level} words={words} />
      <details className="page rounded-md p-4 text-sm text-ink-soft">
        <summary className="cursor-pointer font-display font-bold text-ink">Les règles de l&apos;accent écrit</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>
            <b>Aguda</b> (accent tonique sur la dernière syllabe) : accent écrit si elle finit par une voyelle, -n ou -s (can<b>ción</b>, ca<b>fé</b>), sinon non (re<b>loj</b>).
          </li>
          <li>
            <b>Llana</b> (sur l&apos;avant-dernière), le cas le plus courant : accent écrit si elle ne finit <i>pas</i> par une voyelle, -n ou -s (<b>ár</b>bol, <b>lá</b>piz), sinon
            non (<b>ca</b>sa).
          </li>
          <li>
            <b>Esdrújula</b> et <b>sobresdrújula</b> (plus tôt) : toujours (te<b>lé</b>fono).
          </li>
          <li>
            <b>Hiatus</b> : un i ou un u accentué à côté d&apos;une autre voyelle prend toujours l&apos;accent (pa<b>ís</b>, <b>dí</b>a).
          </li>
          <li>Un -y final compte comme une consonne (vi<b>rrey</b>). Les mots d&apos;une syllabe n&apos;en prennent pas, sauf pour se distinguer d&apos;un autre (él, el) : ils ne sont pas dans ce jeu.</li>
        </ul>
      </details>
      <p className="text-xs text-ink-faint">Mots : Plan Curricular del Instituto Cervantes · règles : Ortografía de la lengua española (RAE) · français écrit par IA, à vérifier.</p>
    </div>
  );
}

/** A level's accents: a word, its accent placed, to the first mistake. */
function Game({ level, words }: { level: string; words: { marked: Accent[]; plain: Accent[] } }) {
  const key = `es:${level.toLowerCase()}-accents`;
  const best = useProgress((s) => s.bests[key] ?? 0);
  const recordBest = useProgress((s) => s.recordBest);
  const addReview = useProgress((s) => s.addEsReview);
  const recent = useRef<string[]>([]);
  // Half the words with an accent, half without, so « pas d'accent » isn't always right.
  const draw = () => {
    const pool = Math.random() < 0.5 ? words.marked : words.plain;
    const fresh = pool.filter((a) => !recent.current.includes(a.entry.id));
    const from = fresh.length ? fresh : pool;
    const a = from[Math.floor(Math.random() * from.length)];
    recent.current = [a.entry.id, ...recent.current].slice(0, 40);
    return a;
  };
  const [word, setWord] = useState(draw);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [before, setBefore] = useState(best);
  const arena = useRef<HTMLDivElement>(null);
  const answered = picked !== null;
  const right = answered && picked === word.at;

  const pick = (at: number) => {
    if (answered) return;
    setPicked(at);
    if (at === word.at) {
      sfx.correct();
      setScore(score + 1);
      return;
    }
    sfx.wrong();
    shake(arena.current, 10, 420);
    addReview([word.entry.id]);
    setBefore(best);
    if (score > best) window.setTimeout(() => (sfx.streak(), celebrateBig()), 500);
    recordBest(key, score, { reached: score / 2 });
  };
  const next = () => {
    setWord(draw());
    setPicked(null);
  };
  const restart = () => {
    sfx.click();
    setScore(0);
    next();
  };
  // Once answered, Enter goes on.
  useEffect(() => {
    if (!answered) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== 'Enter') return;
      ev.preventDefault();
      if (right) next();
      else restart();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const letters = [...word.bare];
  const can = pickable(word.bare);
  const shown = answered ? [...word.entry.text] : letters;
  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between">
        <p className="font-serif text-lg italic text-ink-soft">Où va l&apos;accent ?</p>
        <p className="font-display text-sm text-ink-soft">
          Série <span className="font-serif text-2xl font-bold text-ink">{score}</span> · record {Math.max(best, answered && !right ? score : 0)}
        </p>
      </div>
      <div ref={arena} className="page space-y-4 rounded-md p-5 text-center sm:p-7">
        <p lang="es" key={word.entry.id} className="animate-round-in flex flex-wrap justify-center gap-1">
          {shown.map((c, i) =>
            can[i] ? (
              <button
                type="button"
                key={i}
                disabled={answered}
                onClick={() => pick(i)}
                className={`min-w-10 rounded-md border-2 px-2 py-1 font-serif text-4xl font-bold transition sm:text-5xl ${
                  answered && i === word.at ? 'border-hit bg-hit/15' : answered && i === picked ? 'border-miss bg-miss/15' : 'border-accent/60 bg-card hover:-translate-y-0.5 hover:border-accent'
                }`}
              >
                {c}
              </button>
            ) : (
              <span key={i} className="min-w-6 px-0.5 py-1 font-serif text-4xl font-bold text-ink-soft sm:text-5xl">
                {c}
              </span>
            ),
          )}
        </p>
        <button
          type="button"
          disabled={answered}
          onClick={() => pick(-1)}
          className={`rounded-full border-2 px-5 py-2 font-display text-sm font-bold ${
            answered && word.at < 0 ? 'border-hit bg-hit/15' : answered && picked === -1 ? 'border-miss bg-miss/15' : 'btn-paper'
          }`}
        >
          Pas d&apos;accent
        </button>
        {answered && <p className={`animate-pop font-display text-sm font-bold ${right ? 'text-hit' : 'text-coral'}`}>{right ? '✓ Juste' : '✗ Raté'}</p>}
      </div>

      {answered && (
        <>
          {/* The word as written, its syllables with the stressed one, the rule, and its French. */}
          <div className="page animate-pop space-y-2 rounded-md p-4 text-center">
            <div className="flex flex-wrap items-center justify-center gap-3">
              <p lang="es" className="font-serif text-4xl font-bold">
                {withArticle(word.entry)}
              </p>
              <SayButton text={withArticle(word.entry)} big />
            </div>
            {!right && picked !== null && (
              <p className="text-sm text-ink-soft">
                Tu as choisi : <s lang="es">{withTildeAt(word.bare, picked)}</s>
              </p>
            )}
            <p lang="es" className="font-serif text-2xl tracking-wide">
              {word.syllables.map((s, i) => (
                <span key={i}>
                  {i > 0 && <span className="text-ink-faint">·</span>}
                  <span className={i === word.stressed ? 'font-bold text-accent underline decoration-2 underline-offset-4' : ''}>{s}</span>
                </span>
              ))}
            </p>
            <p className="text-sm">{word.why}</p>
            <p className="text-lg">{word.entry.meaning}</p>
            <p className="text-xs text-ink-faint">{word.entry.level} · français écrit par IA, à vérifier</p>
            <div className="flex justify-center pt-1">
              <EsKeep id={word.entry.id} />
            </div>
          </div>
          {right ? (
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
    </div>
  );
}

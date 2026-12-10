import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ES_LEVEL_NAME, ES_THEME_INFO, GENDER_NAME, shortMeaning, withArticle } from '../arcade/espanol';
import { markGuess, type LetterMark } from '../arcade/wordle';
import {
  ES_ANSWERS,
  ES_LENGTHS,
  ES_TRIES,
  ES_WORDLE_LEVELS,
  esEntriesFor,
  esGuessNote,
  esTiles,
  esWordOfTheDay,
  loadEsWordle,
  type EsWordleList,
  type EsWordleWord,
} from '../arcade/wordleEs';
import { useCustomPicks } from '../components/Customise';
import { fromKey, todayKey } from '../lib/date';
import { celebrateBig, shake } from '../lib/fx';
import { sfx } from '../lib/sfx';
import { useProgress } from '../store/progress';
import { EsKeep, SayButton } from './Espanol';

// /espagnol/wordle — the Spanish Wordle (src/arcade/wordleEs.ts): the day's word, a word of the PCIC's list. All in French.

const MARK_CLASS: Record<LetterMark, string> = {
  hit: 'border-hit bg-hit text-on-strong',
  near: 'border-near bg-near text-on-pastel',
  miss: 'border-rule bg-tile text-ink-faint opacity-70',
};
const RANK: Record<LetterMark, number> = { miss: 0, near: 1, hit: 2 };
/** A Spanish keyboard: Ñ after L. */
const KEYS = ['QWERTYUIOP', 'ASDFGHJKLÑ', 'ZXCVBNM'];

/** The aids: each one tells something more, and takes a fifth off the win's DleCoins. */
type Aid = 'level' | 'theme' | 'nature' | 'meaning';
const AIDS: { id: Aid; label: string; blurb: string }[] = [
  { id: 'level', label: 'Niveau', blurb: 'son niveau (A1 à C2)' },
  { id: 'theme', label: 'Thème', blurb: 'son thème dans la liste du PCIC' },
  { id: 'nature', label: 'Nature', blurb: 'nom (et son genre), verbe ou autre mot' },
  { id: 'meaning', label: 'Sens', blurb: 'ce qu’il veut dire' },
];
const AID_COST = 0.2;

/** The day's guesses, kept on this device (the word is the same for everyone), by its word. */
const storeKey = (date: string, tiles: string) => `omnidle-wordle-es:${date}:${tiles}`;
const readStrings = (key: string): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
};
const keep = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Not kept, that's all.
  }
};

const dateFr = (key: string) => fromKey(key).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

/** The settings: the lengths and the levels the word can have (all of them by default: the same word for everyone). */
const LENGTH_KEYS = ES_LENGTHS.map((n) => `len-${n}`);
const PICK_OPTIONS = [
  ...ES_LENGTHS.map((n) => ({ key: `len-${n}`, label: `${n} lettres`, hint: `${ES_ANSWERS.filter((w) => w.tiles.length === n).length} mots` })),
  ...ES_WORDLE_LEVELS.map((l) => ({ key: l, label: l, hint: `${ES_LEVEL_NAME[l]} · ${ES_ANSWERS.filter((w) => w.entry.level === l).length} mots` })),
];

/** What the word is, in French: a noun and its gender, a verb, or another word. */
const natureOf = (w: EsWordleWord, list: EsWordleList | null) =>
  w.entry.gender ? GENDER_NAME[w.entry.gender] ?? 'nom' : list?.verbs.has(w.entry.text) ? 'verbe' : 'ni nom ni verbe (adjectif, adverbe…)';

export default function EspanolWordle() {
  const date = todayKey();
  const { picks, setPicks, custom } = useCustomPicks('omnidle-custom-wordle-es', PICK_OPTIONS);
  const lengths = ES_LENGTHS.filter((n) => picks.includes(`len-${n}`));
  const levels = ES_WORDLE_LEVELS.filter((l) => picks.includes(l));
  // A group left empty counts as all of it.
  const word = esWordOfTheDay(date, lengths.length ? lengths : ES_LENGTHS, levels.length ? levels : ES_WORDLE_LEVELS);
  return (
    <div lang="fr" className="mx-auto max-w-xl space-y-5">
      <Game key={word.tiles} date={date} word={word} custom={custom}>
        <Settings picks={picks} onChange={setPicks} lengths={lengths} levels={levels} />
      </Game>
    </div>
  );
}

const chip = (on: boolean) =>
  `rounded-full border-2 px-3 py-1.5 text-sm font-semibold transition ${on ? 'border-ink bg-ink text-paper' : 'border-rule-strong bg-card text-ink-soft hover:border-ink'}`;

/** ⚙ Réglages: the lengths and the levels the day's word can have. */
function Settings({ picks, onChange, lengths, levels }: { picks: string[]; onChange: (p: string[]) => void; lengths: number[]; levels: string[] }) {
  const [open, setOpen] = useState(false);
  const toggle = (k: string) => (sfx.click(), onChange(picks.includes(k) ? picks.filter((x) => x !== k) : [...picks, k]));
  const someLengths = lengths.length > 0 && lengths.length < ES_LENGTHS.length;
  const someLevels = levels.length > 0 && levels.length < ES_WORDLE_LEVELS.length;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => (sfx.click(), setOpen((o) => !o))} aria-expanded={open} className="btn-paper rounded-full px-4 py-2 font-display text-sm font-bold">
          ⚙ {open ? 'Masquer les réglages' : 'Réglages'}
        </button>
        <span className="text-sm text-ink-soft">
          {someLengths ? `${lengths.join(', ')} lettres` : 'Toutes les longueurs'} · {someLevels ? levels.join(', ') : 'tous les niveaux'}
        </span>
      </div>
      {open && (
        <div className="animate-pop space-y-3 rounded-md border border-rule-strong bg-card p-4">
          {[
            { title: 'Longueur', keys: LENGTH_KEYS },
            { title: 'Niveau', keys: ES_WORDLE_LEVELS },
          ].map((g) => (
            <div key={g.title} className="space-y-1.5">
              <p className="font-display text-sm font-bold">{g.title}</p>
              <div className="flex flex-wrap gap-1.5">
                {g.keys.map((k) => {
                  const o = PICK_OPTIONS.find((x) => x.key === k)!;
                  return (
                    <button key={k} type="button" aria-pressed={picks.includes(k)} title={o.hint} onClick={() => toggle(k)} className={chip(picks.includes(k))}>
                      {o.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          <p className="text-xs text-ink-faint">
            Le mot du jour change avec les réglages : c&apos;est le même pour tous ceux qui ont les mêmes. Un groupe sans rien de choisi compte en entier.
          </p>
        </div>
      )}
    </div>
  );
}

function Game({ date, word, custom, children }: { date: string; word: EsWordleWord; custom: boolean; children: React.ReactNode }) {
  const recordBest = useProgress((s) => s.recordBest);
  const addReview = useProgress((s) => s.addEsReview);
  const [list, setList] = useState<EsWordleList | null>(null);
  const [guesses, setGuesses] = useState<string[]>(() => readStrings(storeKey(date, word.tiles)));
  const [typed, setTyped] = useState('');
  const [note, setNote] = useState<string | null>(null);
  // The aids used today on this word (kept with the guesses).
  const aidsKey = `${storeKey(date, word.tiles)}:aids`;
  const [aids, setAids] = useState<Aid[]>(() => readStrings(aidsKey).filter((a): a is Aid => AIDS.some((x) => x.id === a)));
  const len = word.tiles.length;
  const won = guesses.at(-1) === word.tiles;
  const done = won || guesses.length >= ES_TRIES;

  // The words a guess may be: loaded once, when the game opens.
  useEffect(() => {
    let live = true;
    loadEsWordle().then(
      (l) => live && setList(l),
      () => live && setNote('La liste des mots acceptés n’a pas pu se charger : recharge la page.'),
    );
    return () => {
      live = false;
    };
  }, []);

  const takeAid = (a: Aid) => {
    if (aids.includes(a)) return;
    sfx.select();
    const next = [...aids, a];
    setAids(next);
    keep(aidsKey, next);
  };

  // Best mark seen for each letter, for the keyboard.
  const keyMarks = new Map<string, LetterMark>();
  for (const g of guesses) {
    markGuess(g, word.tiles).forEach((m, i) => {
      const prev = keyMarks.get(g[i]);
      if (!prev || RANK[m] > RANK[prev]) keyMarks.set(g[i], m);
    });
  }

  const refuse = (why: string) => {
    setNote(why);
    shake(document.getElementById('wordle-es-row'), 6, 300);
    sfx.wrong();
  };
  const submit = () => {
    if (done) return;
    if (typed.length !== len) return refuse(`${len} lettres.`);
    if (!list) return setNote('Un instant : la liste des mots se charge…');
    if (!list.valid.has(typed)) return refuse('Pas un mot de la liste.');
    if (guesses.includes(typed)) return refuse('Déjà essayé.');
    const next = [...guesses, typed];
    setGuesses(next);
    setTyped('');
    setNote(null);
    keep(storeKey(date, word.tiles), next);
    if (typed === word.tiles) {
      sfx.streak();
      // Found without aids: a full win; each aid used takes a fifth off.
      recordBest('wordle:es', 1, aids.length ? { ratio: Math.max(0, 1 - aids.length * AID_COST) } : { won: true });
      window.setTimeout(() => celebrateBig(), 300);
    } else if (next.length >= ES_TRIES) {
      sfx.wrong();
      recordBest('wordle:es', 0, { won: false });
      // A missed word goes on the Spanish review list.
      addReview([word.entry.id]);
    } else sfx.click();
  };

  const press = (k: string) => {
    if (done) return;
    if (k === 'ENTER') return submit();
    setNote(null);
    if (k === 'BACK') return setTyped((t) => t.slice(0, -1));
    if (/^[A-ZÑ]$/.test(k)) setTyped((t) => (t.length < len ? t + k : t));
  };

  // The keyboard: letters (an accented one is its letter, ñ is Ñ), Enter, Backspace.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        press('ENTER');
      } else if (e.key === 'Backspace') press('BACK');
      else if (e.key.length === 1) {
        const t = esTiles(e.key);
        if (/^[A-ZÑ]$/.test(t)) press(t);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const others = esEntriesFor(word.tiles).filter((e) => e.id !== word.entry.id);
  const theme = ES_THEME_INFO[word.entry.theme];
  const rows = [...guesses, ...(done ? [] : [typed])];
  const size = `min(3.25rem, calc((min(100vw, 36rem) - 3rem) / ${Math.max(5, len)} - 0.375rem))`;
  return (
    <>
      <div>
        <Link to="/espagnol" className="font-display text-sm font-semibold tracking-wider text-ink-soft hover:text-ink">
          ← Espagnol
        </Link>
        <h1 className="text-4xl font-bold">🇪🇸 Wordle espagnol</h1>
        <p className="text-sm text-ink-soft">
          {dateFr(date)} · un nouveau mot chaque jour, le même pour tous{custom ? ' ceux qui ont les mêmes réglages' : ''} · {ES_ANSWERS.length} mots du PCIC à trouver
        </p>
        <p className="mt-2 max-w-xl text-sm text-ink-soft">
          Trouve le mot en six essais : aujourd&apos;hui, il a {len} lettres. Les accents ne comptent pas (á est un A, ü un U), mais Ñ est une lettre à part. Tu peux
          essayer tout mot de la liste du PCIC, ses pluriels, ses féminins et les formes de ses verbes. Vert : bonne lettre, bonne place ; jaune : ailleurs dans le mot.
        </p>
        <div className="mt-3">{children}</div>
      </div>

      <div className="mx-auto grid w-fit gap-1.5">
        {rows.map((letters, row) => {
          const g = row < guesses.length ? letters : null;
          const marks = g ? markGuess(g, word.tiles) : null;
          const said = g ? esGuessNote(list, g) : null;
          return (
            <div key={row} id={g ? undefined : 'wordle-es-row'} className="relative flex gap-1.5">
              {/* A word tried: what it is, small, to its left (its accents, the word it's a form of)… */}
              {said && (
                <span className="absolute right-full top-1/2 mr-2 line-clamp-2 w-[min(7.5rem,calc((100vw-100%)/2-1.25rem))] -translate-y-1/2 text-right text-[11px] leading-tight text-ink-faint">
                  {said.form ? (
                    <>
                      de <i lang="es">{said.text}</i> : {shortMeaning(said.meaning, 1)}
                    </>
                  ) : (
                    <>
                      {esTiles(said.text) !== said.text.toUpperCase() && <i lang="es">{said.text} : </i>}
                      {shortMeaning(said.meaning, 2)}
                    </>
                  )}
                </span>
              )}
              {/* …and a star to its right, to put its word on the review list. */}
              {said?.entry && (
                <span className="absolute left-full top-1/2 ml-2 -translate-y-1/2">
                  <EsKeep id={said.entry.id} label="" />
                </span>
              )}
              {Array.from({ length: len }, (_, i) => (
                <span
                  key={i}
                  className={`grid aspect-square place-items-center rounded-md border-2 font-display text-[clamp(1rem,5vw,1.6rem)] font-bold ${
                    marks ? `animate-pop ${MARK_CLASS[marks[i]]}` : letters[i] ? 'border-ink' : 'border-dashed border-rule'
                  }`}
                  style={{ width: size, ...(marks ? { animationDelay: `${i * 70}ms` } : {}) }}
                >
                  {letters[i] ?? ''}
                </span>
              ))}
            </div>
          );
        })}
        {!done &&
          Array.from({ length: ES_TRIES - rows.length }, (_, r) => (
            <div key={`e${r}`} className="flex gap-1.5 opacity-40">
              {Array.from({ length: len }, (_, i) => (
                <span key={i} className="aspect-square rounded-md border-2 border-dashed border-rule" style={{ width: size }} />
              ))}
            </div>
          ))}
      </div>

      {done ? (
        <div className={`animate-pop space-y-1.5 rounded-md border p-5 text-center ${won ? 'border-hit/50 bg-hit/10' : 'border-miss/50 bg-miss/10'}`}>
          <p className="font-display text-sm uppercase tracking-widest text-ink-soft">{won ? `Trouvé en ${guesses.length}` : 'Plus d’essais'}</p>
          {/* The word with its accents and its article, its French (the point is to learn it). */}
          <div className="flex flex-wrap items-center justify-center gap-3">
            <p lang="es" className="font-serif text-5xl font-bold">
              {withArticle(word.entry)}
            </p>
            <SayButton text={withArticle(word.entry)} big />
          </div>
          <p className="text-lg">{word.entry.meaning}</p>
          <p className="text-sm text-ink-soft">
            {natureOf(word, list)} · {word.entry.level} ({ES_LEVEL_NAME[word.entry.level]}){theme && ` · ${theme.icon} ${theme.title}`}
          </p>
          {others.length > 0 && (
            <p className="text-sm text-ink-soft">
              Aussi :{' '}
              {others.map((e, i) => (
                <span key={e.id}>
                  {i > 0 && ', '}
                  <b lang="es">{withArticle(e)}</b> ({shortMeaning(e.meaning, 2)})
                </span>
              ))}
            </p>
          )}
          <p className="text-xs text-ink-faint">français écrit par IA, à vérifier</p>
          <div className="flex justify-center pt-1">
            <EsKeep id={word.entry.id} />
          </div>
          <p className="pt-2 text-sm text-ink-faint">Un nouveau mot demain.</p>
        </div>
      ) : (
        <p className="min-h-5 text-center text-sm font-semibold text-coral">{note}</p>
      )}

      {/* The aids: each tells something more, and takes a fifth off the win's DleCoins. */}
      {!done && (
        <div className="space-y-2 rounded-md border border-rule-strong bg-card p-3">
          <p className="text-center text-xs text-ink-faint">Bloqué ? Chaque aide retire un cinquième des DleCoins gagnés en le trouvant.</p>
          <div className="flex flex-wrap justify-center gap-2">
            {AIDS.map((a) => (
              <button
                key={a.id}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => takeAid(a.id)}
                disabled={aids.includes(a.id)}
                title={`Montre ${a.blurb}`}
                className={`rounded-full border px-3 py-1 text-sm font-semibold ${aids.includes(a.id) ? 'border-ochre bg-ochre/15 text-ochre' : 'border-rule-strong hover:border-ink'}`}
              >
                💡 {a.label}
              </button>
            ))}
          </div>
          {aids.length > 0 && (
            <ul className="space-y-0.5 text-center text-sm">
              {aids.includes('level') && (
                <li>
                  Niveau : <b>{word.entry.level}</b> ({ES_LEVEL_NAME[word.entry.level]})
                </li>
              )}
              {aids.includes('theme') && (
                <li>
                  Thème : <b>{theme ? `${theme.icon} ${theme.title}` : '—'}</b>
                </li>
              )}
              {aids.includes('nature') && (
                <li>
                  Nature : <b>{natureOf(word, list)}</b>
                </li>
              )}
              {aids.includes('meaning') && (
                <li>
                  Sens : <b>{shortMeaning(word.entry.meaning, 2)}</b>
                </li>
              )}
            </ul>
          )}
        </div>
      )}

      {/* The keyboard: tap to type, each letter in the colour of its best result so far. */}
      {!done && (
        <div className="space-y-1.5">
          {KEYS.map((row, r) => (
            <div key={row} className="flex justify-center gap-1">
              {r === 2 && (
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => press('ENTER')} className="rounded-md border border-rule-strong bg-card px-2 font-display text-xs font-bold sm:px-3">
                  Entrée
                </button>
              )}
              {[...row].map((k) => {
                const m = keyMarks.get(k);
                return (
                  <button
                    key={k}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => press(k)}
                    className={`h-11 w-7 rounded-md border font-display text-sm font-bold sm:w-9 ${m ? MARK_CLASS[m] : 'border-rule-strong bg-card'}`}
                  >
                    {k}
                  </button>
                );
              })}
              {r === 2 && (
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => press('BACK')} aria-label="Effacer" className="rounded-md border border-rule-strong bg-card px-2 font-display text-sm font-bold sm:px-3">
                  ⌫
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <p className="text-xs text-ink-faint">{list?.source ?? 'Mots à trouver : Plan Curricular del Instituto Cervantes'} · français écrit par IA, à vérifier.</p>
    </>
  );
}

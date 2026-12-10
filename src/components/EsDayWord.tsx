// The Spanish word of the day, as the Japanese section has it (src/pages/Jlpt.tsx, OfTheDay and KanjiRecall): the
// days before to look back on, and « Te souviens-tu ? », yesterday's word (and at the weekend the week's) typed back,
// its French senses, paid as the Japanese word of the day is (RECALL). All in French.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ES_THEME_INFO, GENDER_NAME, esKey, esOfTheDay, withArticle, type EsEntry } from '../arcade/espanol';
import { RECALL } from '../arcade/jlpt';
import { addDays, todayKey } from '../lib/date';
import { celebrateBig } from '../lib/fx';
import { sfx } from '../lib/sfx';
import { useProgress } from '../store/progress';
import { EsKeep, SayButton } from '../pages/Espanol';

const longFr = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const coinsText = (n: number) => n.toLocaleString('fr-FR');
/** Saturday or Sunday. */
const isWeekend = (day: string) => [0, 6].includes(new Date(`${day}T12:00:00Z`).getUTCDay());

/** The word of the day: the same for everyone, a new one each day, and the days before. */
export function EsDayWord() {
  const today = todayKey();
  const [date, setDate] = useState(today);
  const e = esOfTheDay(date);
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-sm uppercase tracking-[0.25em] text-ink-faint">{date === today ? 'Le mot du jour' : longFr(date)}</h2>
        <div className="flex gap-2">
          <button type="button" onClick={() => setDate(addDays(date, -1))} className="btn-paper rounded-md px-3 py-1 font-display text-sm font-bold" aria-label="Le jour d’avant">
            ←
          </button>
          <button type="button" disabled={date >= today} onClick={() => setDate(addDays(date, 1))} className="btn-paper rounded-md px-3 py-1 font-display text-sm font-bold disabled:opacity-40" aria-label="Le jour d’après">
            →
          </button>
        </div>
      </div>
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

interface Sense {
  id: string;
  text: string;
  keys: Set<string>;
}
/** A word's French senses, each one an answer (with or without its bracket, its article). */
function senses(e: EsEntry): Sense[] {
  const out: Sense[] = [];
  const seen = new Set<string>();
  for (const s of e.meaning
    .split(/[;,/]\s*/)
    .map((x) => x.trim())
    .filter(Boolean)) {
    const keys = new Set([s, s.replace(/\([^)]*\)/g, ' ')].map(esKey).filter(Boolean));
    if (!keys.size || [...keys].some((k) => seen.has(k))) continue;
    keys.forEach((k) => seen.add(k));
    out.push({ id: `meaning:${out.length}`, text: s, keys });
  }
  return out;
}
/** What the senses found are worth: each one, and the bonus once one is found (a Spanish word has no reading to find). */
const coinsFor = (found: string[]) => found.length * RECALL.each + (found.length ? RECALL.bonus : 0);

/** « Te souviens-tu ? »: yesterday's word every day, the last seven at the weekend. */
export function EsRecall() {
  const today = todayKey();
  const yesterday = addDays(today, -1);
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 7));
  const quizzes = [
    { id: 'day', title: 'Te souviens-tu du mot d’hier ?', sub: longFr(yesterday), days: [yesterday] },
    ...(isWeekend(today) ? [{ id: 'week', title: 'Te souviens-tu des mots de la semaine ?', sub: 'Les 7 derniers mots du jour', days: week }] : []),
  ];
  const [open, setOpen] = useState<string | null>(null);
  const quiz = quizzes.find((q) => q.id === open);
  return (
    <section className="space-y-3">
      <h2 className="font-display text-sm uppercase tracking-[0.25em] text-ink-faint">Te souviens-tu du mot du jour ?</h2>
      <p className="max-w-2xl text-sm text-ink-soft">
        Écris ce qu&apos;il veut dire en français : {coinsText(RECALL.each)} DleCoins par sens trouvé, et {coinsText(RECALL.bonus)} de plus au premier. {RECALL.misses} erreurs et il
        est révélé.
      </p>
      {quiz ? (
        <RecallGame key={`${quiz.id}-${today}`} title={quiz.title} today={today} days={quiz.days} onClose={() => setOpen(null)} />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {quizzes.map((q) => (
            <li key={q.id}>
              <button type="button" onClick={() => setOpen(q.id)} className={`page flex h-full w-full flex-col items-start rounded-md p-4 text-left transition hover:-translate-y-0.5 ${q.id === 'week' ? 'ring-2 ring-coral/60' : ''}`}>
                <span className="font-display text-lg font-bold">{q.title}</span>
                <span className="text-sm text-ink-soft">{q.sub}</span>
                <span className="mt-2 font-serif text-3xl font-bold tracking-widest text-ink-faint">{q.days.map(() => '¿?').join(' ')}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function RecallGame({ title, today, days, onClose }: { title: string; today: string; days: string[]; onClose: () => void }) {
  const [at, setAt] = useState(0);
  const day = days[at];
  return (
    <div className="page animate-round-in space-y-4 rounded-md p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="font-display text-sm font-bold">{title}</p>
        <button type="button" onClick={onClose} className="font-display text-xs font-semibold tracking-wider text-ink-soft hover:text-ink">
          ✕ Fermer
        </button>
      </div>
      {days.length > 1 && (
        <div className="flex items-center justify-between gap-2">
          <button type="button" disabled={at === 0} onClick={() => setAt((i) => i - 1)} className="btn-paper rounded-md px-3 py-1 font-display text-sm font-bold disabled:opacity-40">
            ←
          </button>
          <span className="text-xs text-ink-faint">
            {at + 1} / {days.length} · {longFr(day)}
          </span>
          <button type="button" disabled={at >= days.length - 1} onClick={() => setAt((i) => i + 1)} className="btn-paper rounded-md px-3 py-1 font-display text-sm font-bold disabled:opacity-40">
            →
          </button>
        </div>
      )}
      {/* Kept by "<today>:es:<day>", next to the Japanese ones. */}
      <RecallWord key={day} recallKey={`${today}:es:${day}`} word={esOfTheDay(day)} />
    </div>
  );
}

/** One word typed back: its senses found (and paid), and once over all of them. */
function RecallWord({ recallKey, word }: { recallKey: string; word: EsEntry }) {
  const answers = senses(word);
  const rec = useProgress((s) => s.kanjiRecall?.[recallKey]);
  const found = rec?.found ?? [];
  const miss = rec?.miss ?? 0;
  const over = !!rec?.over || miss >= RECALL.misses || found.length >= answers.length;
  const [text, setText] = useState('');
  const [say, setSay] = useState<{ ok: boolean; text: string } | null>(null);
  const submit = () => {
    if (over || !text.trim()) return;
    const k = esKey(text);
    const hits = k ? answers.filter((a) => a.keys.has(k)) : [];
    const fresh = hits.find((a) => !found.includes(a.id));
    setText('');
    if (fresh) {
      const coins = coinsFor([...found, fresh.id]) - coinsFor(found);
      useProgress.getState().recallFound(recallKey, fresh.id, coins);
      if (!found.length) celebrateBig();
      sfx.correct();
      setSay({ ok: true, text: `✓ ${fresh.text} — +${coinsText(coins)} DleCoins${!found.length ? ' (avec le bonus !)' : ''}` });
    } else if (hits.length) {
      setSay({ ok: true, text: 'Déjà trouvé — essaie un autre sens.' });
    } else {
      useProgress.getState().recallMiss(recallKey, false);
      sfx.wrong();
      const left = RECALL.misses - miss - 1;
      setSay({ ok: false, text: left > 0 ? `✗ Ce n’est pas un de ses sens · encore ${left} essai${left > 1 ? 's' : ''}` : '✗ Plus d’essais — le voici.' });
    }
  };
  return (
    <div className="space-y-4">
      <div className="text-center">
        <p lang="es" className="flex items-center justify-center gap-3 font-serif text-5xl font-bold leading-tight">
          {withArticle(word)} <SayButton text={withArticle(word)} />
        </p>
        <p className="text-xs text-ink-faint">{word.level}</p>
      </div>
      {!over && (
        <div className="flex gap-2">
          <input
            value={text}
            onChange={(e) => (setText(e.target.value), setSay(null))}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
            placeholder="Un de ses sens en français…"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            className="min-w-0 flex-1 rounded-md border border-rule-strong bg-card px-3 py-2"
          />
          <button type="button" onClick={submit} disabled={!text.trim()} className="btn-accent rounded-md px-4 font-display font-bold disabled:opacity-40">
            Entrée
          </button>
        </div>
      )}
      {say && <p className={`text-center text-sm font-semibold ${say.ok ? 'animate-pop text-hit' : 'text-coral'}`}>{say.text}</p>}
      <p className="text-center text-sm">
        <span className="font-display font-bold">{coinsText(coinsFor(found))} DleCoins</span>{' '}
        <span className="text-ink-faint">
          gagnés sur ce mot aujourd&apos;hui · {found.length} trouvé{found.length > 1 ? 's' : ''} · {miss} / {RECALL.misses} erreurs
        </span>
      </p>
      {over ? (
        // Over: every sense, the ones found ticked (the point is to learn it).
        <p className="animate-pop border-t border-rule pt-3 text-center text-sm">
          {answers.map((a) => (
            <span key={a.id} className={`mr-2 inline-block ${found.includes(a.id) ? 'font-bold text-hit' : ''}`}>
              {found.includes(a.id) ? '✓ ' : ''}
              {a.text}
            </span>
          ))}
          <span className="block text-xs text-ink-faint">français écrit par IA, à vérifier</span>
        </p>
      ) : (
        <>
          {found.length > 0 && (
            <ul className="flex flex-wrap justify-center gap-1.5 text-sm">
              {answers
                .filter((a) => found.includes(a.id))
                .map((a) => (
                  <li key={a.id} className="rounded-md border border-hit/50 bg-hit/10 px-2 py-0.5">
                    {a.text}
                  </li>
                ))}
            </ul>
          )}
          <button type="button" onClick={() => useProgress.getState().recallMiss(recallKey, true)} className="mx-auto block text-xs font-semibold text-ink-soft underline hover:text-ink">
            J&apos;ai fini — montre-moi le reste
          </button>
        </>
      )}
    </div>
  );
}

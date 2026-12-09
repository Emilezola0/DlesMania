import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CONJ_LEVELS,
  conjBoardId,
  formsOf,
  kindExample,
  kindHue,
  kindName,
  kindRank,
  levelIndex,
  loadConj,
  loadPick,
  personsOf,
  savePick,
  type Conj,
  type ConjLevel,
  type ConjTense,
  type ConjVerb,
} from '../arcade/espanolConj';
import { ES_LEVEL_NAME } from '../arcade/espanolLevels';
import { SayButton } from './Espanol';

/** The conjugation data, loaded once for every conjugation page. */
let shared: Conj | null = null;
export function useConj() {
  const [c, setC] = useState(shared);
  useEffect(() => {
    if (c) return;
    let live = true;
    void loadConj().then((x) => {
      shared = x;
      if (live) setC(x);
    });
    return () => {
      live = false;
    };
  }, [c]);
  return c;
}

/** A square's colours: its family's hue. */
export const kindStyle = (k: string, strong = false) => ({
  backgroundColor: `hsl(${kindHue(k)} 70% 50% / ${strong ? 0.28 : 0.13})`,
  borderColor: `hsl(${kindHue(k)} 60% 45% / 0.55)`,
});

/** One tense of a verb: its persons and forms, 🔊 to hear them all. */
export function TenseRows({ c, v, t, mark }: { c: Conj; v: ConjVerb; t: ConjTense; mark?: number }) {
  const forms = formsOf(c, v, t);
  if (!forms) return <p className="text-sm text-ink-faint">Pas de {t.fr.toLowerCase()} pour ce verbe.</p>;
  const persons = personsOf(c, t);
  return (
    <div>
      <p className="flex items-center gap-2 font-display text-xs font-bold uppercase tracking-widest text-ink-faint">
        <span>
          {t.fr} <span className="font-normal normal-case tracking-normal" lang="es">({t.es})</span> · {t.level}
        </span>
        <SayButton text={forms.filter((f) => f.length).map((f) => f[0]).join(', ')} />
      </p>
      <table className="mt-1 text-sm">
        <tbody>
          {forms.map((f, i) => (
            <tr key={i} className={mark === i ? 'bg-hit/15 font-bold' : ''}>
              <td className="pr-3 text-ink-faint" lang="es">
                {persons[i]}
              </td>
              <td lang="es" className="font-serif text-base">
                {f.length ? f.join(' / ') : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A verb's card: its French, its family, every tense (those above the level chosen in a lighter ink). */
export function VerbCard({ c, v, level, onClose }: { c: Conj; v: ConjVerb; level?: string; onClose?: () => void }) {
  return (
    <div className="page space-y-4 rounded-md border-l-8 p-5" style={{ borderLeftColor: kindStyle(v.kind).borderColor }}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="flex items-center gap-2">
            <span lang="es" className="font-serif text-4xl font-bold">
              {v.inf}
            </span>
            <SayButton text={v.inf} />
          </p>
          <p className="text-ink-soft">{v.fr}</p>
          <p className="mt-1 text-xs text-ink-faint">
            {v.level} · {kindName(v.kind)}
            {kindExample(v.kind) && ` (${kindExample(v.kind)})`} · gérondif <span lang="es">{v.ger}</span> · participe <span lang="es">{v.pp}</span>
          </p>
        </div>
        {onClose && (
          <button type="button" onClick={onClose} className="btn-paper rounded-full px-3 py-1 text-sm font-bold" aria-label="Fermer">
            ✕
          </button>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {c.tenses.map((t) => (
          <div key={t.id} className={level && levelIndex(t.level) > levelIndex(level) ? 'opacity-50' : ''}>
            <TenseRows c={c} v={v} t={t} />
          </div>
        ))}
      </div>
      <p className="text-xs text-ink-faint">{c.source}.</p>
    </div>
  );
}

/** The level and tense chips, shared by the table and its games' pages. */
export function ConjPicker({ c, tense, level, onChange }: { c: Conj; tense: string; level: ConjLevel; onChange: (p: { tense: string; level: ConjLevel }) => void }) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5 text-sm">
        <span className="text-ink-faint">Niveau :</span>
        {CONJ_LEVELS.map((l) => (
          <button
            key={l}
            type="button"
            aria-pressed={l === level}
            title={ES_LEVEL_NAME[l]}
            onClick={() => onChange({ tense: levelIndex(c.tenses.find((t) => t.id === tense)!.level) <= levelIndex(l) ? tense : 'pres', level: l })}
            className={`rounded-full border-2 px-3 py-0.5 font-display font-bold ${l === level ? 'border-ink bg-ink text-paper' : 'border-rule-strong text-ink-soft'}`}
          >
            {l}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1.5 text-sm">
        <span className="text-ink-faint">Temps :</span>
        {c.tenses.map((t) => {
          const open = levelIndex(t.level) <= levelIndex(level);
          return (
            <button
              key={t.id}
              type="button"
              disabled={!open}
              aria-pressed={t.id === tense}
              title={open ? t.es : `${t.es} : à partir du ${t.level}`}
              onClick={() => onChange({ tense: t.id, level })}
              className={`rounded-full border-2 px-3 py-0.5 ${t.id === tense ? 'border-ink bg-ink font-bold text-paper' : 'border-rule-strong text-ink-soft'} disabled:opacity-35`}
            >
              {t.fr}
              {!open && <span className="ml-1 text-xs">{t.level}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** /espagnol/conjugaison — the table: the PCIC's verbs up to a level, by how they conjugate; a verb opens its card. */
export default function EspanolConj() {
  const c = useConj();
  const [pick, setPick] = useState(loadPick);
  const [open, setOpen] = useState<string | null>(null);
  const [find, setFind] = useState('');
  const card = useRef<HTMLDivElement>(null);
  const change = (p: { tense: string; level: ConjLevel }) => {
    setPick(p);
    savePick(p);
  };
  const shown = useMemo(() => {
    if (!c) return [];
    const k = find.trim().toLowerCase();
    return c.verbs.filter((v) => levelIndex(v.level) <= levelIndex(pick.level) && (!k || v.inf.includes(k) || v.fr.toLowerCase().includes(k)));
  }, [c, pick.level, find]);
  const bands = useMemo(() => {
    const m = new Map<string, ConjVerb[]>();
    for (const v of shown) m.set(v.kind, [...(m.get(v.kind) ?? []), v]);
    return [...m].sort((a, b) => kindRank(a[0]) - kindRank(b[0]) || a[0].localeCompare(b[0]));
  }, [shown]);
  const show = (inf: string) => {
    setOpen(inf);
    window.setTimeout(() => card.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30);
  };

  if (!c) return <p className="p-8 text-center text-ink-faint">Chargement des conjugaisons…</p>;
  const tense = c.tenses.find((t) => t.id === pick.tense) ?? c.tenses[0];
  const verb = open ? c.byInf.get(open) : undefined;
  const id = conjBoardId(tense.id, pick.level);
  const onLevel = c.verbs.filter((v) => v.level === pick.level && formsOf(c, v, tense)).length;
  return (
    <div lang="fr" className="space-y-6">
      <div>
        <Link to="/espagnol" className="font-display text-sm font-semibold tracking-wider text-ink-soft hover:text-ink">
          ← Espagnol
        </Link>
        <h1 className="text-5xl font-bold">📝 Conjugaison</h1>
        <p className="max-w-2xl text-ink-soft">
          Les {c.verbs.length} verbes de la liste de l&apos;Instituto Cervantes, rangés par façon de se conjuguer, et les temps au niveau où on les apprend. Touche un verbe pour voir
          tous ses temps.
        </p>
      </div>
      <ConjPicker c={c} tense={tense.id} level={pick.level} onChange={change} />
      <div className="flex flex-wrap gap-2">
        <Link to={`/espagnol/conjugaison/dernier/${id}`} className="btn-ink rounded-md px-5 py-2 font-display font-bold tracking-wider">
          ▶ Jusqu&apos;au dernier
        </Link>
        <Link to={`/espagnol/conjugaison/nomme/${id}`} className="btn-accent rounded-md px-5 py-2 font-display font-bold tracking-wider">
          ⏱ Nomme-les tous
        </Link>
        <span className="self-center text-xs text-ink-faint">
          {tense.fr} · les {onLevel} verbes du {pick.level}
        </span>
      </div>
      <div ref={card} className="scroll-mt-20">
        {verb && <VerbCard c={c} v={verb} level={pick.level} onClose={() => setOpen(null)} />}
      </div>
      <input
        value={find}
        onChange={(e) => setFind(e.target.value)}
        placeholder="Chercher un verbe (espagnol ou français)…"
        className="w-full max-w-md rounded-md border-2 border-rule-strong bg-card px-3 py-2 outline-none focus:border-ink"
      />
      <div className="space-y-4">
        {bands.map(([kind, vs]) => (
          <section key={kind} className="space-y-1.5">
            <h2 className="flex flex-wrap items-baseline gap-2 font-display text-sm font-bold">
              <span className="inline-block h-3 w-3 rounded-sm border" style={kindStyle(kind, true)} />
              {kindName(kind)}
              <span className="font-normal text-ink-faint">
                {vs.length} · <span lang="es">{kindExample(kind)}</span>
              </span>
            </h2>
            <ul className="flex flex-wrap gap-1">
              {vs.map((v) => (
                <li key={v.inf}>
                  <button
                    type="button"
                    onClick={() => show(v.inf)}
                    title={`${v.fr} · ${v.level}`}
                    aria-pressed={open === v.inf}
                    className={`rounded border px-2 py-1 text-left leading-tight transition hover:-translate-y-0.5 ${open === v.inf ? 'ring-2 ring-ink' : ''}`}
                    style={kindStyle(kind, v.level === pick.level)}
                  >
                    <span lang="es" className="block font-serif font-bold">
                      {v.inf}
                    </span>
                    <span className="block max-w-[9rem] truncate text-[11px] text-ink-soft">{v.fr.split(/[;,]/)[0]}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {!bands.length && <p className="text-ink-faint">Aucun verbe trouvé.</p>}
      </div>
      <p className="text-xs text-ink-faint">
        {c.source}. Les traductions françaises sont écrites par IA, à vérifier. Plus foncés : les verbes du niveau {pick.level}.
      </p>
    </div>
  );
}

import { Link } from "react-router-dom";
import {
  ES_LISTS,
  esLastKey,
  esNameKey,
  loadEsLast,
  type EsList,
} from "../arcade/espanolLists";
import { useProgress } from "../store/progress";

// The Spanish hub's rows of Name Them All and To the Last (src/pages/Espanol.tsx): a level or a theme each.

function NameLink({ list }: { list: EsList }) {
  const best = useProgress((s) => s.bests[esNameKey(list)] ?? 0);
  return (
    <li>
      <Link
        to={`/espagnol/nomme/${list.id}`}
        className="btn-paper inline-flex items-center gap-2 rounded-full px-3 py-1.5 font-display text-sm font-bold"
      >
        {list.icon} {list.title}
        <span className="text-xs font-normal text-ink-faint">
          {best ? `${best} / ${list.entries.length}` : list.entries.length}
        </span>
      </Link>
    </li>
  );
}

function LastLink({ list }: { list: EsList }) {
  const won = useProgress((s) => (s.bests[esLastKey(list)] ?? 0) > 0);
  const p = loadEsLast(list);
  const done = list.entries.length - p.left.length;
  return (
    <li>
      <Link
        to={`/espagnol/dernier/${list.id}`}
        className="btn-paper inline-flex items-center gap-2 rounded-full px-3 py-1.5 font-display text-sm font-bold"
      >
        {list.icon} {list.title}
        <span className="text-xs font-normal text-ink-faint">
          {won && "🏆 "}
          {done} / {list.entries.length}
        </span>
      </Link>
    </li>
  );
}

export function EsExtraRows() {
  const levels = ES_LISTS.filter((l) => /^[abc][12]$/.test(l.id));
  const themes = ES_LISTS.filter((l) => !/^[abc][12]$/.test(l.id));
  return (
    <>
      <section className="space-y-3">
        <h2 className="font-display text-sm uppercase tracking-[0.25em] text-ink-faint">
          Nomme-les tous · en espagnol
        </h2>
        <p className="text-sm text-ink-soft">
          Tous les mots d&apos;un niveau ou d&apos;un thème, en espagnol, contre
          la montre.
        </p>
        <ul className="flex flex-wrap gap-2">
          {levels.map((l) => (
            <NameLink key={l.id} list={l} />
          ))}
        </ul>
        <ul className="flex flex-wrap gap-2">
          {themes.map((l) => (
            <NameLink key={l.id} list={l} />
          ))}
        </ul>
      </section>
      <section className="space-y-3">
        <h2 className="font-display text-sm uppercase tracking-[0.25em] text-ink-faint">
          Jusqu&apos;au dernier
        </h2>
        <p className="text-sm text-ink-soft">
          Chaque mot d&apos;une liste, un par un, jusqu&apos;à ce qu&apos;il
          n&apos;en reste plus aucun : ta progression est gardée.
        </p>
        <ul className="flex flex-wrap gap-2">
          {levels.map((l) => (
            <LastLink key={l.id} list={l} />
          ))}
        </ul>
        <ul className="flex flex-wrap gap-2">
          {themes.map((l) => (
            <LastLink key={l.id} list={l} />
          ))}
        </ul>
      </section>
    </>
  );
}

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { loadEsPhrases, type EsPhrases } from '../arcade/espanolPhrases';
import { useProgress } from '../store/progress';

// The Spanish hub's phrases (src/pages/Espanol.tsx): its link to all of them and each level's game
// (src/pages/EspanolPhrases.tsx). Loaded once, shown when it's there.

let shared: EsPhrases | null = null;
function useEsPhrases() {
  const [d, setD] = useState(shared);
  useEffect(() => {
    if (d) return;
    let live = true;
    void loadEsPhrases().then((x) => {
      shared = x;
      if (live) setD(x);
    });
    return () => {
      live = false;
    };
  }, [d]);
  return d;
}

/** 💬 Toutes les phrases, beside the word lists. */
export function EsPhrasesLink() {
  const d = useEsPhrases();
  if (!d?.phrases.length) return null;
  return (
    <li>
      <Link to="/espagnol/phrases" className="btn-accent inline-flex items-center gap-2 rounded-full px-4 py-2 font-display text-sm font-bold">
        💬 Toutes les phrases
        <span className="text-xs font-normal opacity-80">{d.phrases.length} phrases</span>
      </Link>
    </li>
  );
}

/** A level's phrases game (nothing for a level not in French yet). */
export function EsPhraseCard({ level }: { level: string }) {
  const d = useEsPhrases();
  const id = level.toLowerCase();
  const record = useProgress((s) => s.bests[`es:${id}-phrases`] ?? 0);
  const n = d?.phrases.filter((p) => p.level === level).length ?? 0;
  if (!n) return null;
  return (
    <li>
      <Link to={`/espagnol/phrases/${id}`} className="page flex h-full flex-col gap-1 rounded-md p-5 ring-2 ring-accent/40 transition hover:-translate-y-0.5">
        <span className="font-serif text-3xl font-bold">💬</span>
        <span className="font-display text-lg font-bold">Phrases</span>
        <span className="text-xs text-ink-faint">
          {n} phrases · leur sens parmi quatre
          {record > 0 && ` · record ${record}`}
        </span>
      </Link>
    </li>
  );
}

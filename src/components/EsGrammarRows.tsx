import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { gapsOf, loadEsGrammar, type EsGrammar } from '../arcade/espanolGrammar';
import { JLPT_LEARNED, REVIEW_DAY_COINS, useProgress } from '../store/progress';

// The Spanish hub's grammar (src/pages/Espanol.tsx): its link to all of it, its review list and each level's two games
// (src/pages/EspanolGrammar.tsx). The grammar is a big file: loaded once, shown when it's there.

let shared: EsGrammar | null = null;
function useEsGrammar() {
  const [g, setG] = useState(shared);
  useEffect(() => {
    if (g) return;
    let live = true;
    void loadEsGrammar().then((x) => {
      shared = x;
      if (live) setG(x);
    });
    return () => {
      live = false;
    };
  }, [g]);
  return g;
}

/** 📚 Toute la grammaire, beside the word lists. */
export function EsGrammarLink() {
  const g = useEsGrammar();
  if (!g?.points.length) return null;
  return (
    <li>
      <Link to="/espagnol/grammaire" className="btn-accent inline-flex items-center gap-2 rounded-full px-4 py-2 font-display text-sm font-bold">
        📚 Toute la grammaire
        <span className="text-xs font-normal opacity-80">{g.points.length} points</span>
      </Link>
    </li>
  );
}

/** The grammar review list: how many points are on it, and its Review. */
export function EsGrammarReviewBox() {
  const list = useProgress((s) => s.esGrammarReview);
  const n = Object.keys(list).length;
  return (
    <section className="space-y-3">
      <h2 className="font-display text-sm uppercase tracking-[0.25em] text-ink-faint">Ta liste de grammaire</h2>
      <div className="page flex flex-wrap items-center justify-between gap-3 rounded-md p-5">
        <p className="text-sm text-ink-soft">
          {n
            ? `${n} point${n > 1 ? 's' : ''} de grammaire à revoir : pas de chrono, et une erreur ne l’arrête pas. ${JLPT_LEARNED} bonnes réponses de suite et un point est appris (+${REVIEW_DAY_COINS} DleCoins par point et par jour).`
            : 'Vide pour l’instant : les points ratés dans Grammaire et Texte à trous y arrivent tout seuls, et tu peux en ajouter avec ☆.'}
        </p>
        {n > 0 && (
          <Link to="/espagnol/grammaire/revision" className="btn-accent rounded-md px-5 py-2 font-display font-bold tracking-wider">
            🔁 Réviser
          </Link>
        )}
      </div>
    </section>
  );
}

function GameCard({ to, glyph, title, sub, best }: { to: string; glyph: string; title: string; sub: string; best: string }) {
  const record = useProgress((s) => s.bests[best] ?? 0);
  return (
    <li>
      <Link to={to} className="page flex h-full flex-col gap-1 rounded-md p-5 ring-2 ring-accent/40 transition hover:-translate-y-0.5">
        <span className="font-serif text-3xl font-bold">{glyph}</span>
        <span className="font-display text-lg font-bold">{title}</span>
        <span className="text-xs text-ink-faint">
          {sub}
          {record > 0 && ` · record ${record}`}
        </span>
      </Link>
    </li>
  );
}

/** A level's grammar games, beside its words (nothing for a level not in French yet). */
export function EsGrammarCards({ level }: { level: string }) {
  const g = useEsGrammar();
  const points = g?.points.filter((p) => p.level === level) ?? [];
  const n = gapsOf(points).length;
  if (!n) return null;
  const id = level.toLowerCase();
  return (
    <>
      <GameCard to={`/espagnol/grammaire/${id}`} glyph="✏️" title="Grammaire" sub={`${points.length} points · le bon mot parmi quatre`} best={`es:${id}-grammar`} />
      <GameCard to={`/espagnol/trous/${id}`} glyph="🕳️" title="Texte à trous" sub={`${n} phrases · écris ce qui manque`} best={`es:${id}-fill`} />
    </>
  );
}

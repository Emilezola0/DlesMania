import { Link } from 'react-router-dom';
import { FlameIcon } from './Layout';
import { ALL_PHRASES, PHRASE_THEMES, phraseKey, type PhraseTheme } from '../arcade/jlptPhrases';
import { useProgress } from '../store/progress';

function ThemeCard({ theme }: { theme: PhraseTheme }) {
  const best = useProgress((s) => s.bests[phraseKey(theme.id)] ?? 0);
  return (
    <li>
      <Link to={`/jlpt-phrases/${theme.id}`} className="page flex h-full flex-col gap-1 rounded-md p-5 ring-2 ring-accent/40 transition hover:-translate-y-0.5">
        <span className="text-3xl">{theme.icon}</span>
        <span className="font-display text-lg font-bold leading-tight">{theme.title}</span>
        <span className="mt-auto flex items-center justify-between pt-3 text-xs text-ink-faint">
          {theme.phrases.length} expressions
          {best > 0 && (
            <span className="inline-flex items-center gap-1 font-bold text-coral">
              <FlameIcon /> record {best}
            </span>
          )}
        </span>
      </Link>
    </li>
  );
}

/** The group on /jlpt: every theme of the deck, and all of them at once. */
export function PhraseThemes() {
  return (
    <section lang="fr" className="space-y-3">
      <h2 className="font-display text-sm uppercase tracking-[0.25em] text-ink-faint">Vie quotidienne · 800 expressions</h2>
      <ul className="grid gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {[...PHRASE_THEMES, ALL_PHRASES].map((t) => (
          <ThemeCard key={t.id} theme={t} />
        ))}
      </ul>
    </section>
  );
}

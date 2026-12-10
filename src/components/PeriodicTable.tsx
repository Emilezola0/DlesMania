// The periodic table, as the owner's picture draws it, for the Japanese section's two games on it (and the Spanish
// section's, src/pages/EspanolElements.tsx and EspanolElementsName.tsx) (To the Last,
// src/pages/JlptElements.tsx, and Name Them All, src/pages/JlptElementsName.tsx). All in French, the owner's call.
import { CATEGORY_COLOUR, CATEGORY_NAME, ELEMENTS, type ChemElement, type ElementCategory } from '../arcade/elements';

/** A name as the table writes it: Hydrogène. */
export const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** An element's card: its Japanese name (every form), its reading, and what it is. */
export function ElementCard({ element: look, onClose }: { element: ChemElement; onClose: () => void }) {
  return (
    <div className="page mx-auto flex max-w-md items-center gap-4 rounded-md p-4">
      <span
        className="grid size-16 shrink-0 place-items-center rounded font-sans text-2xl font-bold normal-case text-[#1b1530]"
        style={{ background: CATEGORY_COLOUR[look.category] }}
      >
        {look.symbol}
      </span>
      <div className="min-w-0 text-left">
        <p lang="ja" className="font-serif text-2xl font-bold">
          {look.forms.join(' / ')}
        </p>
        <p lang="ja" className="text-ink-soft">
          {look.reading}
        </p>
        <p className="text-sm text-ink-faint">
          {look.number} · {cap(look.meaning.fr)} · {CATEGORY_NAME[look.category].fr}
        </p>
      </div>
      <button type="button" onClick={() => onClose()} className="ml-auto self-start text-ink-faint hover:text-ink" aria-label="Fermer">
        ✕
      </button>
    </div>
  );
}

const CATEGORIES = Object.keys(CATEGORY_COLOUR) as ElementCategory[];

/**
 * The table as it's usually drawn: 18 groups, 7 periods, the lanthanides and actinides in two rows below (their
 * place marked 57–71 and 89–103). In French, as on the owner's picture (their call): a cleared element shows its name,
 * number and symbol, and opens its card (with its Japanese name) on a tap; the others are only their category's colour, faded.
 * `missed`: shown with a dashed red border (Name Them All's names not found).
 */
export function PeriodicTable({
  shown,
  current,
  missed,
  onLook,
  titleOf,
}: {
  shown: (e: ChemElement) => boolean;
  current?: string;
  missed?: (e: ChemElement) => boolean;
  onLook: (e: ChemElement) => void;
  /** A cleared box's tooltip (the Spanish table's: its Spanish name); the Japanese name by default. */
  titleOf?: (e: ChemElement) => string;
}) {
  return (
    <div className="space-y-3">
      <div className="overflow-x-auto pb-2">
        <div
          className="mx-auto grid min-w-[760px] max-w-5xl gap-[3px]"
          style={{ gridTemplateColumns: 'repeat(18, minmax(0, 1fr))', gridTemplateRows: 'repeat(7, auto) 10px repeat(2, auto)' }}
        >
          {ELEMENTS.map((e) => {
            const open = shown(e);
            const here = e.id === current;
            return (
              <button
                type="button"
                key={e.id}
                disabled={!open}
                onClick={() => onLook(e)}
                title={open ? (titleOf?.(e) ?? `${e.number} ${e.symbol} · ${e.text} (${e.reading}) · ${e.meaning.fr}`) : undefined}
                className={`relative flex aspect-[4/5] min-w-0 flex-col items-center justify-center overflow-hidden rounded-[3px] border text-[#1b1530] transition ${here ? 'z-10 scale-125 border-2 border-[#1b1530] shadow-lg' : missed?.(e) ? 'border-2 border-dashed border-[#c0392b]' : 'border-black/25'} ${open ? 'animate-pop cursor-pointer hover:brightness-95' : 'cursor-default opacity-30'}`}
                style={{ gridColumn: e.col, gridRow: e.row, background: CATEGORY_COLOUR[e.category] }}
              >
                {open && (
                  <>
                    <span lang="fr" className="line-clamp-2 max-w-full hyphens-auto break-words px-0.5 text-center text-[7px] leading-[1.1] sm:text-[9px]">
                      {cap(e.meaning.fr)}
                    </span>
                    <span className="text-[8px] font-bold leading-none sm:text-[10px]">{e.number}</span>
                    <span className="font-sans text-sm font-bold normal-case leading-none sm:text-lg">{e.symbol}</span>
                  </>
                )}
              </button>
            );
          })}
          {/* Where the lanthanides and actinides go. */}
          <span
            className="flex items-center justify-center rounded-[3px] border border-black/25 text-[9px] font-bold text-[#1b1530]"
            style={{ gridColumn: 3, gridRow: 6, background: CATEGORY_COLOUR.lanthanide }}
          >
            57–71
          </span>
          <span
            className="flex items-center justify-center rounded-[3px] border border-black/25 text-[9px] font-bold text-[#1b1530]"
            style={{ gridColumn: 3, gridRow: 7, background: CATEGORY_COLOUR.actinide }}
          >
            89–103
          </span>
        </div>
      </div>
      <ul className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-xs text-ink-soft">
        {CATEGORIES.map((c) => (
          <li key={c} className="flex items-center gap-1">
            <span className="inline-block size-3 rounded-sm border border-black/25" style={{ background: CATEGORY_COLOUR[c] }} />
            {CATEGORY_NAME[c].fr}
          </li>
        ))}
      </ul>
    </div>
  );
}

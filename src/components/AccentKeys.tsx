// The Spanish section's accented letters (the conjugation games, the dictation), to type them without a Spanish keyboard.

const ACCENTS = ['á', 'é', 'í', 'ó', 'ú', 'ü', 'ñ'];

/** The accented letters, to type them without a Spanish keyboard (they keep the field's focus). */
export function AccentKeys({ onKey }: { onKey: (k: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1">
      {ACCENTS.map((k) => (
        <button
          key={k}
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onKey(k)}
          lang="es"
          className="btn-paper min-w-[2.25rem] rounded px-2 py-1 font-serif text-lg font-bold"
        >
          {k}
        </button>
      ))}
    </div>
  );
}

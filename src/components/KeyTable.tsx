// The owner's kanji table, for the boards of src/arcade/kanjiKeys.ts (To the Last, src/pages/JlptKeys.tsx, and Name
// Them All, src/pages/JlptKeysName.tsx): one band per family, its head square first (thick border), its squares after,
// in the table's colours. The player keeps or takes off families, and packs the bands without starting each on a new
// line (the owner's request). All in French, but what's learnt.
import { GRADE_NAME, KANJI_BY_TEXT, PLACE, SOUND_FAMILIES, SOUNDS_SOURCE, examplesOf, familyOfPart, soundBand, soundFamilyOf, type SoundFamily, PLACES, PLACE_GROUPS, RADICALS, SOUNDS, inView, laidOut, placeKey, radicalForms, type BoardView, type KeyBoard, type KeyFamily, type KeyItem, type Place, type Radical } from '../arcade/kanjiKeys';
import notes from '../data/jlpt-radical-notes.json';

const NOTES = notes.notes as Record<string, string>;

/**
 * Where a radical's names come from and what it means where it sits (the owner's request, 9 December 2026): folded,
 * under it once answered, and on its card. Its shapes and places from the data; the explanation written by AI.
 */
export function RadicalNotes({ r, onOpen, title, noteOnly }: { r: Radical; onOpen?: () => void; title?: string; /** On a radical's card, which shows its shapes and places already. */ noteOnly?: boolean }) {
  const note = NOTES[r.number];
  const forms = noteOnly ? [] : radicalForms(r);
  const placed = noteOnly ? [] : r.places.filter((p) => p.place);
  const examples = examplesOf(r);
  if (!note && forms.length < 2 && !placed.length && !examples.length) return null;
  return (
    <details onToggle={(e) => (e.currentTarget as HTMLDetailsElement).open && onOpen?.()} className="w-full max-w-lg text-left text-sm">
      <summary className="cursor-pointer text-center font-display text-xs font-semibold text-ink-faint hover:text-ink">{title ?? 'D’où viennent ses noms ?'}</summary>
      <div className="mt-2 space-y-2 rounded-md border border-rule p-3">
        {forms.length > 1 && (
          <p>
            <span className="font-semibold">Ses formes</span> ·{' '}
            <span lang="ja" className="font-serif text-lg">
              {forms.join(' ')}
            </span>
          </p>
        )}
        {placed.length > 0 && (
          <ul className="space-y-0.5">
            {placed.map((p) => (
              <li key={p.name} className="flex items-center gap-2">
                <PlaceBox place={p.place as Place} size={16} />
                <span>
                  <span lang="ja" className="font-semibold">
                    {p.name}
                  </span>{' '}
                  · {PLACE.get(p.place as Place)!.fr}
                  {p.shape && (
                    <>
                      {' '}
                      (<span lang="ja">{p.shape}</span>)
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
        {note && <p className="whitespace-pre-line text-ink-soft">{note}</p>}
        {/* Kanji built on it, from the table (the most common first). */}
        <div>
          <p className="font-semibold">Exemples</p>
          {examples.length ? (
            <ul className="mt-1 flex flex-wrap gap-1.5">
              {examples.map((k) => (
                <li key={k.id} className="flex items-center gap-1.5 rounded-md border border-rule px-2 py-1">
                  <span lang="ja" className="font-serif text-2xl font-bold leading-none">
                    {k.text}
                  </span>
                  <span className="text-xs leading-tight">
                    <span lang="ja" className="block text-ink-soft">
                      {k.reading}
                    </span>
                    <span className="block text-ink-faint">{k.meaning}</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-ink-faint">Aucun kanji du tableau n&apos;a cette clé.</p>
          )}
        </div>
        {note && <p className="text-[11px] text-ink-faint">Explication écrite par IA, à vérifier.</p>}
      </div>
    </details>
  );
}

/** A sound family's kanji, each with its reading and meaning; the one asked marked. */
export function FamilyKanji({ family, here }: { family: SoundFamily; here?: string }) {
  return (
    <ul className="flex flex-wrap gap-1.5">
      {family.kanji.map((c) => {
        const k = KANJI_BY_TEXT.get(c);
        return (
          <li key={c} className={`flex items-center gap-1.5 rounded-md border px-2 py-1 ${c === here ? 'border-ink bg-ink/10' : 'border-rule'}`}>
            <span lang="ja" className={`font-serif text-2xl font-bold leading-none ${c === family.part ? 'text-accent' : ''}`}>
              {c}
            </span>
            {k && (
              <span className="text-xs leading-tight">
                <span lang="ja" className="block text-ink-soft" title={family.read?.[c] ? `Lecture venue du son de ${family.part} ; sa lecture courante : ${k.reading}` : undefined}>
                  {family.read?.[c] ?? k.reading}
                  {family.read?.[c] && <span className="ml-1 text-ink-faint">({k.reading})</span>}
                </span>
                <span className="block text-ink-faint">{k.meaning}</span>
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * A kanji's sound family (the owner's request, 9 December 2026): the part that gives its sound and the kanji that share
 * it, folded; and the family it gives its own sound to, when it's a part itself. Nothing when it's in no family.
 */
export function SoundFamilyBox({ kanji, onOpen }: { kanji: string; onOpen?: () => void }) {
  const own = soundFamilyOf(kanji);
  const gives = familyOfPart(kanji);
  const fams = [own?.family, gives].filter((x, i, a): x is SoundFamily => !!x && a.indexOf(x) === i);
  if (!fams.length) return null;
  const head = own ? own.family : gives!;
  return (
    <details onToggle={(e) => (e.currentTarget as HTMLDetailsElement).open && onOpen?.()} className="w-full max-w-lg text-left text-sm">
      <summary className="cursor-pointer text-center font-display text-xs font-semibold text-ink-faint hover:text-ink">
        Famille par son :{' '}
        <span lang="ja" className="font-serif text-sm text-ink">
          {head.part}
        </span>{' '}
        → <span lang="ja">{head.reading}</span>
      </summary>
      <div className="mt-2 space-y-3 rounded-md border border-rule p-3">
        {own && own.family.part !== kanji && (
          <div className="space-y-1">
            <p>
              Dans <span lang="ja" className="font-serif text-lg font-bold">{kanji}</span>, c&apos;est{' '}
              <span lang="ja" className="font-serif text-lg font-bold text-accent">
                {own.family.part}
              </span>{' '}
              qui donne le son (<span lang="ja">{own.family.reading}</span>) ; la clé donne le sens.
              {own.via && (
                <span className="text-ink-faint">
                  {' '}
                  (vu dans sa forme ancienne <span lang="ja">{own.via}</span>)
                </span>
              )}
            </p>
            <FamilyKanji family={own.family} here={kanji} />
          </div>
        )}
        {gives && (
          <div className="space-y-1">
            <p>
              <span lang="ja" className="font-serif text-lg font-bold text-accent">
                {kanji}
              </span>{' '}
              donne aussi son son à d&apos;autres kanji :
            </p>
            <FamilyKanji family={gives} here={kanji} />
          </div>
        )}
        <p className="text-[11px] text-ink-faint">Le son est un indice, pas une règle : il a parfois changé (寺 ジ, mais 待 タイ). {SOUNDS_SOURCE}</p>
      </div>
    </details>
  );
}

/** A place in a kanji, drawn: a square with the part a radical takes there in grey. */
function PlaceBox({ place, size = 40 }: { place: Place; size?: number }) {
  const zone = 'absolute bg-ink/30';
  const band = Math.round(size * 0.3);
  return (
    <span aria-hidden className="relative inline-block shrink-0 border border-ink/40 bg-card" style={{ width: size, height: size }}>
      {place === 'hen' && <span className={zone} style={{ left: 0, top: 0, bottom: 0, width: '38%' }} />}
      {place === 'tsukuri' && <span className={zone} style={{ right: 0, top: 0, bottom: 0, width: '38%' }} />}
      {place === 'kanmuri' && <span className={zone} style={{ left: 0, right: 0, top: 0, height: '34%' }} />}
      {place === 'ashi' && <span className={zone} style={{ left: 0, right: 0, bottom: 0, height: '34%' }} />}
      {place === 'tare' && (
        <>
          <span className={zone} style={{ left: 0, right: 0, top: 0, height: band }} />
          <span className={zone} style={{ left: 0, top: band, bottom: 0, width: band }} />
        </>
      )}
      {place === 'nyou' && (
        <>
          <span className={zone} style={{ left: 0, top: 0, bottom: 0, width: band }} />
          <span className={zone} style={{ left: band, right: 0, bottom: 0, height: band }} />
        </>
      )}
      {place === 'kamae' && <span className="absolute inset-0 border-ink/30" style={{ borderWidth: band * 0.75 }} />}
    </span>
  );
}

const PLACE_COUNT = (() => {
  const n = RADICALS.map((r) => new Set(r.places.map((p) => p.place).filter(Boolean)).size);
  return { placed: n.filter((x) => x > 0).length, twice: n.reduce((a, x) => a + Math.max(0, x - 1), 0) };
})();

/**
 * The seven places a radical takes in a kanji and their names (the owner's request, beside the 214 radicals): drawn,
 * with kanji built so; and, when the answers may show, the radicals that take each place, by the name they take there.
 */
export function KeyPlaces({ names }: { names: boolean }) {
  return (
    <details open className="page rounded-md p-3 text-sm">
      <summary className="cursor-pointer font-display font-bold">Les 7 emplacements des clés</summary>
      <p className="mt-2 text-ink-soft">
        Dans un kanji, une clé prend souvent un autre nom selon sa place (<span lang="ja">人</span> : <span lang="ja">にんべん</span> à gauche, <span lang="ja">ひとやね</span> en haut). Ces noms
        sont aussi de bonnes réponses ; touche une clé du tableau pour voir les siens.
      </p>
      <p className="mt-1 text-xs text-ink-faint">
        {PLACE_COUNT.placed} des 214 clés ont un nom propre à une place, et {PLACE_COUNT.twice} en ont à deux places (<span lang="ja">人</span> à gauche et en haut,{' '}
        <span lang="ja">山</span>…) : d&apos;où {PLACE_COUNT.placed + PLACE_COUNT.twice} ci-dessous. Les {214 - PLACE_COUNT.placed} autres gardent le même nom où qu&apos;elles soient (
        <span lang="ja">一 いち</span>, <span lang="ja">力 ちから</span>…).
      </p>
      <ul className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {PLACES.map((p) => {
          const here = RADICALS.flatMap((r) => r.places.filter((x) => x.place === p.place).map((x) => ({ r, ...x })));
          return (
            <li key={p.place} className="flex items-start gap-3">
              <PlaceBox place={p.place} />
              <div className="min-w-0 space-y-1">
                <p>
                  <span lang="ja" className="font-bold">
                    {p.name}
                  </span>{' '}
                  <span lang="ja" className="text-ink-faint">
                    {p.kanji}
                  </span>{' '}
                  · {p.fr}
                </p>
                <p lang="ja" className="font-serif">
                  {p.examples.map(([rad, rest, kanji]) => (
                    <span key={kanji} className="mr-3 inline-block whitespace-nowrap">
                      {p.place === 'tsukuri' ? (
                        <>
                          {rest} + <b className="text-accent">{rad}</b>
                        </>
                      ) : (
                        <>
                          <b className="text-accent">{rad}</b> + {rest}
                        </>
                      )}{' '}
                      = {kanji}
                    </span>
                  ))}
                </p>
                <details>
                  <summary className="cursor-pointer text-xs font-semibold text-ink-faint">
                    Les clés à cette place · {new Set(here.map((x) => x.r.number)).size}
                  </summary>
                  {names ? (
                    <p className="mt-1 flex flex-wrap gap-1">
                      {here.map((x) => (
                        <span key={`${x.r.number}-${x.name}`} lang="ja" title={`Clé ${x.r.number} ${x.r.char} (${x.r.meaning})`} className="rounded-full border border-rule-strong px-2 py-0.5 text-xs">
                          <span className="font-serif font-bold">{x.shape ?? x.r.char}</span> {x.name}
                        </span>
                      ))}
                    </p>
                  ) : (
                    <p className="mt-1 text-xs text-ink-faint">Affiche les réponses pour voir leurs noms.</p>
                  )}
                </details>
              </div>
            </li>
          );
        })}
      </ul>
    </details>
  );
}

/** A square's card: the kanji or radical, its reading or names, what it means, and where it comes from. */
export function KeyCard({ item, onClose }: { item: KeyItem; onClose: () => void }) {
  const r = item.radical!;
  return (
    <div className="page mx-auto flex max-w-lg items-start gap-4 rounded-md p-4">
      <span lang="ja" className="grid size-16 shrink-0 place-items-center rounded border border-black/25 font-serif text-4xl font-bold text-[#141414]" style={{ background: item.colour }}>
        {item.text}
      </span>
      <div className="min-w-0 flex-1 space-y-1 text-left">
        <p lang="ja" className="text-lg text-ink-soft">
          {item.kind === 'radical' ? r.names.join('・') : item.reading}
        </p>
        <p className="font-semibold">{item.meaning}</p>
        <p className="text-sm text-ink-faint">
          {item.kind === 'kanji' ? (
            <>
              Clé {r.number} <span lang="ja">{r.char}</span> ({r.meaning}) · {GRADE_NAME[item.grade!]}
              {item.book ? ` · n° ${item.book} du livre` : ''}
            </>
          ) : (
            <>
              Clé {r.number} · {r.strokes} trait{r.strokes > 1 ? 's' : ''}
              {radicalForms(r).length > 1 && (
                <>
                  {' '}
                  · aussi <span lang="ja">{radicalForms(r).slice(1).join(' ')}</span>
                </>
              )}
            </>
          )}
        </p>
        {/* A radical's names by place (にんべん: へん, à gauche, 亻): each a right answer too. */}
        {item.kind === 'radical' && r.places.length > 0 && (
          <ul className="mt-1 space-y-0.5 text-sm">
            {r.places.map((p) => (
              <li key={p.name} className="flex items-center gap-2">
                {p.place && <PlaceBox place={p.place} size={16} />}
                <span>
                  <span lang="ja" className="font-semibold">
                    {p.name}
                  </span>
                  {p.place ? (
                    <>
                      {' '}
                      · <span lang="ja">{PLACE.get(p.place)!.name}</span>, {PLACE.get(p.place)!.fr}
                      {p.shape && (
                        <>
                          {' '}
                          (<span lang="ja">{p.shape}</span>)
                        </>
                      )}
                    </>
                  ) : (
                    ' · autre nom'
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
        {item.kind === 'kanji' && <SoundFamilyBox kanji={item.text} />}
        <RadicalNotes r={r} noteOnly={item.kind === 'radical'} title={item.kind === 'kanji' ? `La clé ${r.char} : d’où viennent ses noms ?` : undefined} />
      </div>
      <button type="button" onClick={() => onClose()} className="ml-auto self-start text-ink-faint hover:text-ink" aria-label="Fermer">
        ✕
      </button>
    </div>
  );
}

/** Which families are on the board, and whether the bands are packed: the player's choice. */
export function BoardOptions({
  board,
  view,
  onChange,
  locked,
  orderable,
}: {
  board: KeyBoard;
  view: BoardView;
  onChange: (v: BoardView) => void;
  locked?: boolean;
  /** To the Last: asked in the table's order, or at random. */
  orderable?: boolean;
}) {
  const off = new Set(view.off);
  const kept = board.families.filter((f) => !off.has(f.id));
  const soundsOff = new Set(board.kind === 'kanji' ? (view.soundsOff ?? []) : []);
  const placesOff = new Set(board.kind === 'radical' ? (view.placesOff ?? []) : []);
  const familiesOff = new Set(board.kind === 'kanji' ? (view.familiesOff ?? []) : []);
  const bandCount = new Map<string, number>();
  if (board.kind === 'kanji') for (const i of board.items) bandCount.set(soundBand(i.text), (bandCount.get(soundBand(i.text)) ?? 0) + 1);
  const toggle = (f: KeyFamily) =>
    onChange({
      ...view,
      off: off.has(f.id) ? view.off.filter((n) => n !== f.id) : [...view.off, f.id],
    });
  return (
    <details className="page rounded-md p-3 text-sm">
      <summary className="cursor-pointer font-display font-bold">
        {board.kind === 'kanji' ? 'Clés' : 'Groupes'} gardées : {kept.length} / {board.families.length}
        {soundsOff.size > 0 && ` · sons : ${SOUNDS.length - soundsOff.size} / ${SOUNDS.length}`}
        {familiesOff.size > 0 && ` · familles : ${SOUND_FAMILIES.length + 1 - familiesOff.size} / ${SOUND_FAMILIES.length + 1}`}
        {placesOff.size > 0 && ` · emplacements : ${PLACE_GROUPS.length - placesOff.size} / ${PLACE_GROUPS.length}`} · {board.items.filter(inView(view)).length} cases
      </summary>
      <div className="mt-3 space-y-3">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={view.packed} onChange={(e) => onChange({ ...view, packed: e.target.checked })} />
          Coller les clés les unes aux autres, sans sauter de ligne
        </label>
        {orderable && (
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={!!view.ordered} onChange={(e) => onChange({ ...view, ordered: e.target.checked })} />
            Dans l&apos;ordre
          </label>
        )}
        {board.kind === 'kanji' && (
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={!!view.bySound} onChange={(e) => onChange({ ...view, bySound: e.target.checked })} />
            Ranger les kanjis par famille de son (<span lang="ja">青</span> : <span lang="ja">晴 清 精…</span>) plutôt que par clé
          </label>
        )}
        {board.kind === 'radical' && (
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={!!view.byPlace} onChange={(e) => onChange({ ...view, byPlace: e.target.checked })} />
            Ranger les clés par emplacement (へん, つくり…) plutôt que par traits
          </label>
        )}
        {locked ? (
          <p className="text-ink-faint">Les clés se choisissent avant de commencer.</p>
        ) : (
          <>
            {/* The kanji by sound family, each family kept or taken off (the owner's request). */}
            {board.kind === 'kanji' && (
              <details open={!!view.bySound}>
                <summary className="cursor-pointer text-xs font-semibold text-ink-faint">
                  Par famille de son (le petit chiffre : combien de kanjis) · {SOUND_FAMILIES.length + 1 - familiesOff.size} / {SOUND_FAMILIES.length + 1}
                </summary>
                <p className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                  <button type="button" onClick={() => onChange({ ...view, familiesOff: [] })} className="btn-paper rounded-full px-2 py-0.5 font-semibold">
                    Tout garder
                  </button>
                  <button type="button" onClick={() => onChange({ ...view, familiesOff: [...SOUND_FAMILIES.map((x) => x.part), 'none'] })} className="btn-paper rounded-full px-2 py-0.5 font-semibold">
                    Tout enlever
                  </button>
                  <button type="button" onClick={() => onChange({ ...view, familiesOff: ['none'] })} className="btn-paper rounded-full px-2 py-0.5 font-semibold">
                    Seulement les familles
                  </button>
                </p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {[...SOUND_FAMILIES.map((x) => ({ key: x.part, label: x.part, reading: x.reading })), { key: 'none', label: 'sans famille', reading: '' }].map((x) => {
                    const on = !familiesOff.has(x.key);
                    const n = bandCount.get(x.key) ?? 0;
                    if (!n) return null;
                    return (
                      <button
                        key={x.key}
                        type="button"
                        aria-pressed={on}
                        onClick={() => onChange({ ...view, familiesOff: on ? [...familiesOff, x.key] : [...familiesOff].filter((y) => y !== x.key) })}
                        title={`${on ? 'Enlever' : 'Garder'} : ${x.key === 'none' ? 'les kanjis sans famille' : `la famille de ${x.label} (${x.reading})`}`}
                        className={`rounded-full border-2 px-2 py-0.5 text-xs font-bold ${on ? 'border-ink bg-ink text-paper' : 'border-rule-strong opacity-60'}`}
                      >
                        <span lang="ja">{x.label}</span> <span className="font-normal opacity-70">{n}</span>
                      </button>
                    );
                  })}
                </div>
              </details>
            )}
            {/* The radicals by the place they take, each place kept or taken off (the owner's request). */}
            {board.kind === 'radical' && (
              <details open={!!view.byPlace}>
                <summary className="cursor-pointer text-xs font-semibold text-ink-faint">Par emplacement (le petit chiffre : combien de clés)</summary>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {PLACE_GROUPS.map((g) => {
                    const on = !placesOff.has(g.key);
                    const n = board.items.filter((i) => placeKey(i.radical!) === g.key).length;
                    return (
                      <button
                        key={g.key}
                        type="button"
                        aria-pressed={on}
                        onClick={() => onChange({ ...view, placesOff: on ? [...placesOff, g.key] : [...placesOff].filter((x) => x !== g.key) })}
                        title={`${on ? 'Enlever' : 'Garder'} : ${g.label}`}
                        className={`inline-flex items-center gap-1.5 rounded-full border-2 px-2 py-0.5 text-xs font-bold ${on ? 'border-ink bg-ink text-paper' : 'border-rule-strong opacity-60'}`}
                      >
                        {g.key !== 'none' && <PlaceBox place={g.key as Place} size={12} />}
                        <span lang="ja">{g.key === 'none' ? 'sans place' : g.sub}</span> <span className="font-normal opacity-70">{n}</span>
                      </button>
                    );
                  })}
                </div>
              </details>
            )}
            {/* The kanji board: its kanji by their sound, each sound kept or taken off (the owner's request), with its count. */}
            {board.kind === 'kanji' && (
              <details className="space-y-1">
                <summary className="cursor-pointer text-xs font-semibold text-ink-faint">
                  Par prononciation (le petit chiffre : combien de kanjis) · {SOUNDS.length - soundsOff.size} / {SOUNDS.length} sons
                </summary>
                <p className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                  <button type="button" onClick={() => onChange({ ...view, soundsOff: [] })} className="btn-paper rounded-full px-2 py-0.5 font-semibold">
                    Tout garder
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...view,
                        soundsOff: SOUNDS.map((x) => x.sound),
                      })
                    }
                    className="btn-paper rounded-full px-2 py-0.5 font-semibold"
                  >
                    Tout enlever
                  </button>
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {SOUNDS.map((x) => {
                    const on = !soundsOff.has(x.sound);
                    return (
                      <button
                        key={x.sound}
                        type="button"
                        aria-pressed={on}
                        onClick={() =>
                          onChange({
                            ...view,
                            soundsOff: on ? [...soundsOff, x.sound] : [...soundsOff].filter((y) => y !== x.sound),
                          })
                        }
                        title={`${on ? 'Enlever' : 'Garder'} les ${x.count} kanji${x.count > 1 ? 's' : ''} qui se lisent ${x.label}`}
                        className={`rounded-full border-2 px-2 py-0.5 text-xs font-bold ${on ? 'border-ink bg-ink text-paper' : 'border-rule-strong opacity-60'}`}
                      >
                        <span lang="ja">{x.label}</span> <span className="font-normal opacity-70">{x.count}</span>
                      </button>
                    );
                  })}
                </div>
              </details>
            )}
            {/* The kanji board: the radicals by how many kanji they have (一: 18), each count kept or taken off at once (the owner's request). */}
            {board.kind === 'kanji' && (
              <details>
                <summary className="cursor-pointer text-xs font-semibold text-ink-faint">Par nombre de kanjis dans la clé (le petit chiffre : combien de clés)</summary>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {[...new Set(board.families.map((f) => f.items.length))]
                    .sort((a, b) => a - b)
                    .map((n) => {
                      const fams = board.families.filter((f) => f.items.length === n);
                      const ids = new Set(fams.map((f) => f.id));
                      const on = fams.filter((f) => !off.has(f.id)).length;
                      const allOn = on === fams.length;
                      return (
                        <button
                          key={n}
                          type="button"
                          onClick={() =>
                            onChange({
                              ...view,
                              off: allOn ? [...view.off.filter((x) => !ids.has(x)), ...ids] : view.off.filter((x) => !ids.has(x)),
                            })
                          }
                          title={`${allOn ? 'Enlever' : 'Garder'} les ${fams.length} clé${fams.length > 1 ? 's' : ''} de ${n} kanji${n > 1 ? 's' : ''} : ${fams.map((f) => f.head).join(' ')}`}
                          className={`rounded-full border-2 px-2 py-0.5 text-xs font-bold ${allOn ? 'border-ink bg-ink text-paper' : on ? 'border-ink' : 'border-rule-strong opacity-60'}`}
                        >
                          {n} <span className="font-normal opacity-70">×{fams.length}</span>
                        </button>
                      );
                    })}
                </div>
              </details>
            )}
            <details open>
              <summary className="cursor-pointer text-xs font-semibold text-ink-faint">
                {board.kind === 'kanji' ? 'Par clé, rangées par traits (le petit chiffre : combien de kanjis)' : 'Par groupe de traits (le petit chiffre : combien de clés)'} · {kept.length} /{' '}
                {board.families.length}
              </summary>
              <div className="mt-1 space-y-3">
                <div className="flex gap-2">
                  <button type="button" onClick={() => onChange({ ...view, off: [] })} className="btn-paper rounded-full px-3 py-1 font-semibold">
                    Tout garder
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...view,
                        off: board.families.map((f) => f.id),
                      })
                    }
                    className="btn-paper rounded-full px-3 py-1 font-semibold"
                  >
                    Tout enlever
                  </button>
                </div>
                {/* The kanji board's radicals by their strokes, each group kept or taken off at once; the radicals' board as it is. */}
                {[...new Set(board.families.map((f) => f.group ?? 0))].map((g) => {
                  const fams = board.families.filter((f) => (f.group ?? 0) === g);
                  const allOn = fams.every((f) => !off.has(f.id));
                  const ids = new Set(fams.map((f) => f.id));
                  return (
                    <div key={g} className="flex flex-wrap items-center gap-1.5">
                      {g > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            onChange({
                              ...view,
                              off: allOn ? [...view.off.filter((n) => !ids.has(n)), ...ids] : view.off.filter((n) => !ids.has(n)),
                            })
                          }
                          title={allOn ? 'Enlever toutes ces clés' : 'Garder toutes ces clés'}
                          className={`w-20 shrink-0 rounded-full border-2 px-2 py-0.5 text-left text-xs font-bold ${allOn ? 'border-ink bg-ink text-paper' : 'border-rule-strong'}`}
                        >
                          {g} trait{g > 1 ? 's' : ''}
                        </button>
                      )}
                      <ul className="flex flex-wrap gap-1.5">
                        {fams.map((f) => (
                          <li key={f.id}>
                            <button
                              type="button"
                              aria-pressed={!off.has(f.id)}
                              onClick={() => toggle(f)}
                              title={f.label}
                              className={`inline-flex items-center gap-1.5 rounded-full border-2 px-2.5 py-0.5 ${off.has(f.id) ? 'border-rule-strong opacity-50 line-through' : 'border-ink'}`}
                            >
                              <span
                                lang="ja"
                                className="inline-grid size-6 place-items-center rounded font-serif font-bold text-[#141414]"
                                style={{
                                  background: board.kind === 'kanji' ? f.colour : '#e8e8e8',
                                }}
                              >
                                {f.head}
                              </span>
                              <span className="text-xs text-ink-faint">{f.items.length}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            </details>
          </>
        )}
      </div>
    </details>
  );
}

/** Shows every square's answer on the board, or hides them again (to study the table). */
export function PeekToggle({ on, onChange, note }: { on: boolean; onChange: (on: boolean) => void; note?: string }) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-2 text-xs">
      {on && note && <span className="text-ink-faint">{note}</span>}
      <button type="button" aria-pressed={on} onClick={() => onChange(!on)} className="btn-paper rounded-full px-3 py-1 font-semibold">
        {on ? '🙈 Masquer les réponses' : '👁 Afficher les réponses'}
      </button>
    </div>
  );
}

/**
 * The board: each kept family a band, its head square at the start of a line (or right after the band before, packed).
 * A kanji shows once found (with its reading); a radical always shows, faded until named. `missed`: a dashed red border.
 */
export function KeyTable({
  board,
  view,
  shown,
  current,
  missed,
  onLook,
  onAsk,
}: {
  board: KeyBoard;
  view: BoardView;
  shown: (i: KeyItem) => boolean;
  current?: string;
  missed?: (i: KeyItem) => boolean;
  onLook: (i: KeyItem) => void;
  /** To the Last: a square not found yet, touched, becomes the question. */
  onAsk?: (i: KeyItem) => void;
}) {
  const on = inView(view);
  const families = laidOut(board, view).families.map((f) => ({ ...f, items: f.items.filter(on) })).filter((f) => f.items.length);
  if (!families.length) return <p className="text-center text-sm text-ink-faint">Aucune clé gardée : choisis-en au moins une.</p>;
  return (
    <div className="grid gap-[3px]" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(46px, 1fr))' }}>
      {families.map((f) => [
        <div
          key={`h${f.id}`}
          title={f.label}
          className={`relative flex aspect-square flex-col items-center justify-center rounded-[3px] border-[3px] border-black ${board.kind === 'kanji' ? 'text-[#141414]' : 'text-white'}`}
          style={{
            background: f.colour,
            gridColumnStart: view.packed ? undefined : 1,
          }}
        >
          <span className="absolute left-0.5 top-0 text-[8px] font-bold leading-tight opacity-70">{board.kind === 'kanji' && f.id < 1000 ? f.id : ''}</span>
          {board.kind === 'kanji' ? (
            <>
              <span lang="ja" className="font-serif text-xl font-bold leading-none sm:text-2xl">
                {f.head}
              </span>
              {f.headVariant && (
                <span lang="ja" className="font-serif text-xs font-bold leading-none opacity-80">
                  {f.headVariant}
                </span>
              )}
            </>
          ) : (
            <>
              <span lang="ja" className="font-serif text-xl font-bold leading-none">
                {f.head}
              </span>
              <span lang="ja" className="max-w-full truncate px-0.5 text-[8px] leading-none">
                {f.sub}
              </span>
            </>
          )}
        </div>,
        ...f.items.map((i) => {
          const open = shown(i);
          const here = i.id === current;
          const visible = open || i.kind === 'radical';
          return (
            <button
              type="button"
              key={i.id}
              disabled={!open && !onAsk}
              onClick={() => (open ? onLook(i) : onAsk?.(i))}
              title={open ? `${i.text} · ${i.reading} · ${i.meaning}` : onAsk ? 'Répondre sur cette case' : undefined}
              className={`relative flex aspect-square min-w-0 flex-col items-center justify-center overflow-hidden rounded-[3px] border text-[#141414] transition ${here ? 'z-10 scale-125 border-2 border-[#141414] shadow-lg' : missed?.(i) ? 'border-2 border-dashed border-[#c0392b]' : 'border-black/25'} ${open ? 'animate-pop cursor-pointer hover:brightness-95' : `${onAsk ? 'cursor-pointer hover:opacity-75' : 'cursor-default'} ${visible ? 'opacity-45' : 'opacity-30'}`}`}
              style={{ background: i.colour }}
            >
              {visible && (
                <span lang="ja" className="font-serif text-xl font-bold leading-none sm:text-2xl">
                  {i.text}
                </span>
              )}
              {/* A radical's other shapes (氵 氺 for 水), small in the corner. */}
              {visible && i.kind === 'radical' && radicalForms(i.radical!).length > 1 && (
                <span lang="ja" className="absolute right-0.5 top-0 font-serif text-[9px] font-bold leading-tight opacity-80">
                  {radicalForms(i.radical!).slice(1).join('')}
                </span>
              )}
              {open && (
                <span lang="ja" className="max-w-full truncate px-0.5 text-[8px] leading-tight sm:text-[9px]">
                  {i.kind === 'radical' ? i.radical!.names[0] : i.reading}
                </span>
              )}
            </button>
          );
        }),
      ])}
    </div>
  );
}

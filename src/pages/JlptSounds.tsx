import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { KANJI_BY_TEXT, SOUND_FAMILIES, SOUNDS_SOURCE } from '../arcade/kanjiKeys';
import { FamilyKanji } from '../components/KeyTable';
import { toHiragana } from '../lib/romaji';

// /jlpt-sounds — the kanji table's sound families (the owner's request, 9 December 2026): the kanji that share the part
// giving their sound (青: 晴 清 精 請 静 情), to revise. All in French, like the kanji table.

export default function JlptSounds() {
  const [query, setQuery] = useState('');
  const [min, setMin] = useState(2);
  const shown = useMemo(() => {
    const q = query.trim();
    const kana = toHiragana(q);
    return SOUND_FAMILIES.filter(
      (f) =>
        f.kanji.length >= min &&
        (!q || f.kanji.some((k) => k.includes(q) || toHiragana(KANJI_BY_TEXT.get(k)?.reading ?? '') === kana) || toHiragana(f.reading) === kana || f.part === q),
    );
  }, [query, min]);
  const total = SOUND_FAMILIES.reduce((n, f) => n + f.kanji.length, 0);
  return (
    <div lang="fr" className="mx-auto max-w-4xl space-y-6">
      <div>
        <Link to="/jlpt" className="font-display text-sm font-semibold tracking-wider text-ink-soft hover:text-ink">
          ← Japonais
        </Link>
        <h1 className="text-5xl font-bold">
          <span lang="ja">音</span> Familles par son
        </h1>
        <p className="text-sm text-ink-soft">
          La plupart des kanjis sont faits de deux parties : la clé donne le sens, l&apos;autre le son. Ces {SOUND_FAMILIES.length} familles réunissent les {total} kanjis de ton tableau qui
          partagent la même partie sonore (<span lang="ja">青</span> → <span lang="ja">晴 清 精 請 静 情</span>, tous セイ). Le son est un indice, pas une règle : il a parfois changé
          avec le temps (<span lang="ja">寺 ジ</span>, mais <span lang="ja">待 タイ</span>). Quand la lecture venue du son n&apos;est pas la plus courante, elle est
          montrée d&apos;abord et la lecture courante entre parenthèses (<span lang="ja">箸 チョ (はし)</span>).
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Un kanji ou un son (セイ, せい)…"
          className="min-w-0 flex-1 rounded-md border-2 border-rule-strong bg-card px-3 py-2 outline-none focus:border-ink"
        />
        <label className="flex items-center gap-2 text-sm">
          Au moins
          <select value={min} onChange={(e) => setMin(Number(e.target.value))} className="rounded-md border-2 border-rule-strong bg-card px-2 py-1">
            {[2, 3, 4, 5, 6, 8].map((n) => (
              <option key={n} value={n}>
                {n} kanjis
              </option>
            ))}
          </select>
        </label>
        <span className="text-sm text-ink-faint">{shown.length} familles</span>
      </div>
      <ul className="space-y-3">
        {shown.map((f) => (
          <li key={f.part} className="page flex flex-col gap-3 rounded-md p-4 sm:flex-row sm:items-start">
            <div className="flex shrink-0 items-baseline gap-2 sm:w-28 sm:flex-col sm:items-center">
              <span lang="ja" className="font-serif text-5xl font-bold text-accent">
                {f.part}
              </span>
              <span lang="ja" className="text-lg text-ink-soft">
                {f.reading}
              </span>
              <span className="text-xs text-ink-faint">{f.kanji.length} kanjis</span>
            </div>
            <FamilyKanji family={f} />
          </li>
        ))}
      </ul>
      <p className="text-xs text-ink-faint">{SOUNDS_SOURCE}</p>
    </div>
  );
}

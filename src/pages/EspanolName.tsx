import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { withArticle } from "../arcade/espanol";
import {
  esList,
  esListPrompt,
  esListSeconds,
  esNameKey,
  type EsList,
} from "../arcade/espanolLists";
import { Coins } from "../components/DleCoin";
import { clearedToday, clearReward } from "../gacha/economy";
import { matchAnswer } from "../lib/boss";
import { todayKey } from "../lib/date";
import { useTypeToFocus } from "../lib/focus";
import { celebrateBig } from "../lib/fx";
import { sfx } from "../lib/sfx";
import { useProgress } from "../store/progress";
import { EsKeep, SayButton } from "./Espanol";

const clock = (s: number) =>
  `${Math.floor(s / 60)}:${String(Math.max(0, s) % 60).padStart(2, "0")}`;

/** /espagnol/nomme/:list — Name Them All on a Spanish list: every word of a level or a theme, in Spanish, against the clock. */
export default function EspanolName() {
  const list = esList(useParams().list);
  if (!list) return <Navigate to="/espagnol" replace />;
  return <Game key={list.id} list={list} />;
}

function Game({ list }: { list: EsList }) {
  const key = esNameKey(list);
  const best = useProgress((s) => s.bests[key] ?? 0);
  const recordBest = useProgress((s) => s.recordBest);
  const payCleared = useProgress((s) => s.payCleared);
  const addReview = useProgress((s) => s.addEsReview);
  const seconds = esListSeconds(list);
  const reward = clearReward(list.entries.length, seconds);
  const doneToday = clearedToday(
    useProgress((s) => s.econ),
    key,
    todayKey(),
  );
  const prompt = useMemo(() => esListPrompt(list), [list]);
  const byName = useMemo(
    () => new Map(list.entries.map((e) => [withArticle(e), e])),
    [list],
  );
  const [state, setState] = useState<"ready" | "playing" | "over">("ready");
  const [found, setFound] = useState<string[]>([]);
  const [left, setLeft] = useState(seconds);
  const [text, setText] = useState("");
  const [note, setNote] = useState<{
    text: string;
    good: boolean;
    key: number;
  } | null>(null);
  const [clearPay, setClearPay] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  useTypeToFocus(input);
  const total = list.entries.length;
  const got = useMemo(() => new Set(found), [found]);

  useEffect(() => {
    if (state !== "playing") return;
    input.current?.focus({ preventScroll: true });
    const t = window.setInterval(() => setLeft((s) => s - 1), 1000);
    return () => window.clearInterval(t);
  }, [state]);
  useEffect(() => {
    if (state === "playing" && left <= 0) finish(found);
  }, [left]);

  const finish = (names: string[]) => {
    setState("over");
    recordBest(key, names.length, { reached: names.length / 3 });
    setClearPay(names.length === total ? payCleared(key, total, seconds) : -1);
    if (names.length === total)
      window.setTimeout(() => (sfx.streak(), celebrateBig()), 300);
    else sfx.wrong();
  };
  const accept = (name: string, typo: boolean) => {
    const next = [...found, name];
    setFound(next);
    setText("");
    const e = byName.get(name)!;
    setNote({
      text: `${name} — ${e.meaning}${typo ? " · faute pardonnée" : ""}`,
      good: true,
      key: Date.now(),
    });
    sfx.correct();
    if (next.length === total) finish(next);
  };
  const onType = (value: string) => {
    setText(value);
    const m = matchAnswer(prompt, value, got);
    if (m && m.exact && !m.already) accept(m.name, false);
  };
  const onEnter = () => {
    const m = matchAnswer(prompt, text, got, true);
    if (!m)
      return setNote({
        text: `« ${text.trim()} » n'est pas dans la liste`,
        good: false,
        key: Date.now(),
      });
    if (m.already) {
      setText("");
      return setNote({
        text: `${m.name} — déjà trouvé`,
        good: false,
        key: Date.now(),
      });
    }
    accept(m.name, m.typo);
  };
  const start = () => {
    if (
      state === "playing" &&
      found.length &&
      !window.confirm(
        `Recommencer ? Les ${found.length} mots trouvés seront perdus.`,
      )
    )
      return;
    sfx.click();
    setFound([]);
    setLeft(seconds);
    setText("");
    setNote(null);
    setClearPay(-1);
    setState("playing");
    input.current?.focus({ preventScroll: true });
  };

  const missed = list.entries.filter((e) => !got.has(withArticle(e)));
  return (
    <div lang="fr" className="mx-auto max-w-3xl space-y-5">
      <div>
        <Link
          to="/espagnol"
          className="font-display text-sm font-semibold tracking-wider text-ink-soft hover:text-ink"
        >
          ← Espagnol
        </Link>
        <h1 className="text-5xl font-bold leading-tight sm:text-6xl">
          Nomme-les tous
        </h1>
        <p className="mt-1 flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-ink px-3 py-1 font-display text-lg font-bold text-paper">
            ES
          </span>
          <span className="rounded-full border-2 border-ink px-3 py-0.5 font-display text-lg font-bold">
            {list.icon} {list.title}
          </span>
        </p>
        <p className="text-sm text-ink-soft">
          Donne le plus de mots possible de cette liste, en espagnol, avant la
          fin du temps (les accents et l&apos;article sont facultatifs). Chacun
          s&apos;affiche avec sa traduction dès qu&apos;il est trouvé.
        </p>
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <p className="font-serif text-3xl font-bold tabular-nums">
            {found.length}
            <span className="text-base text-ink-faint"> / {total}</span>
          </p>
          <p
            className={`font-serif text-3xl font-bold tabular-nums ${state === "playing" && left <= 10 ? "text-coral" : ""}`}
          >
            {clock(left)}
          </p>
        </div>
        {state === "ready" && (
          <div className="page space-y-3 rounded-md p-6 text-center">
            <p className="text-ink-soft">
              {total} mots à trouver en {clock(seconds)}. Tape un mot : il
              compte dès qu&apos;il est bien écrit (Entrée pardonne une faute de
              frappe).
            </p>
            {best > 0 && (
              <p className="text-sm text-ink-faint">
                Ton record : {best} / {total}
              </p>
            )}
            <p className="text-sm text-ink-soft">
              Les trouver tous :{" "}
              {doneToday ? (
                "déjà fait aujourd’hui (une petite récompense seulement)"
              ) : (
                <>
                  +<Coins n={reward} />
                </>
              )}
            </p>
            <button
              type="button"
              data-next
              onClick={start}
              className="btn-ink rounded-md px-6 py-3 font-display font-bold tracking-wider"
            >
              Commencer
            </button>
          </div>
        )}
        {state === "playing" && (
          <div className="flex gap-2">
            <input
              ref={input}
              value={text}
              lang="es"
              onChange={(e) => onType(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && text.trim() && onEnter()}
              placeholder="Un mot en espagnol…"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              className="w-full rounded-xl border border-rule-strong bg-card/90 px-4 py-3 text-lg outline-none ring-accent/30 transition placeholder:text-ink-faint focus:border-accent focus:ring-4"
            />
            <button
              type="button"
              onClick={start}
              className="btn-paper shrink-0 rounded-md px-3 font-display text-sm font-semibold"
            >
              ↺ Recommencer
            </button>
            <button
              type="button"
              onClick={() => finish(found)}
              className="btn-paper shrink-0 rounded-md px-3 font-display text-sm font-semibold"
            >
              Abandonner
            </button>
          </div>
        )}
        <p
          className="min-h-5 text-center text-sm font-semibold"
          aria-live="polite"
        >
          {note && state === "playing" && (
            <span
              key={note.key}
              className={`animate-pop inline-block ${note.good ? "text-hit" : "text-coral"}`}
            >
              {note.good ? `✓ ${note.text}` : note.text}
            </span>
          )}
        </p>
        {state === "over" && (
          <div className="animate-pop space-y-3 rounded-md border border-rule-strong bg-card p-5 text-center">
            <p className="font-display text-sm uppercase tracking-widest text-ink-soft">
              {found.length === total
                ? "Tous trouvés !"
                : left <= 0
                  ? "Temps écoulé"
                  : "Terminé"}
            </p>
            <p className="font-serif text-5xl font-bold">
              {found.length}
              <span className="text-xl text-ink-faint"> / {total}</span>
            </p>
            {clearPay > 0 && (
              <p className="animate-pop font-display text-lg font-bold text-ochre">
                🏆 +<Coins n={clearPay} /> pour la liste entière !
              </p>
            )}
            {found.length > best ? (
              <p className="font-display text-sm font-bold text-ochre">
                ★ Nouveau record
              </p>
            ) : (
              <p className="text-sm text-ink-soft">
                Record : {best} / {total}
              </p>
            )}
            <button
              type="button"
              onClick={start}
              className="btn-ink rounded-md px-6 py-3 font-display font-bold tracking-wider"
            >
              Rejouer
            </button>
          </div>
        )}
      </div>

      {found.length > 0 && (
        <div className="page rounded-md p-4">
          <p className="font-display text-sm uppercase tracking-widest text-ink-faint">
            Trouvés ({found.length})
          </p>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {found.map((n) => (
              <li
                key={n}
                title={byName.get(n)?.meaning}
                lang="es"
                className="rounded-full border border-hit/50 bg-hit/10 px-2.5 py-0.5 text-sm"
              >
                {n}
              </li>
            ))}
          </ul>
        </div>
      )}
      {state === "over" && missed.length > 0 && (
        <div className="page space-y-2 rounded-md p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-display text-sm font-bold uppercase tracking-widest text-ink-soft">
              Pas trouvés · {missed.length}
            </p>
            <button
              type="button"
              onClick={() => addReview(missed.map((e) => e.id))}
              className="btn-paper rounded-md px-3 py-1 text-xs font-semibold"
            >
              ☆ Tous dans ma liste de révision
            </button>
          </div>
          <ul className="grid gap-1.5 text-sm sm:grid-cols-2">
            {missed.map((e) => (
              <li
                key={e.id}
                className="flex items-center gap-2 rounded-md border border-miss/50 bg-miss/10 px-2.5 py-1.5"
              >
                <SayButton text={withArticle(e)} />
                <span className="min-w-0 flex-1 truncate">
                  <span lang="es" className="font-semibold">
                    {withArticle(e)}
                  </span>{" "}
                  <span className="text-xs text-ink-faint">· {e.meaning}</span>
                </span>
                <EsKeep id={e.id} label="" />
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

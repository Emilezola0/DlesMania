import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import {
  esTypedRight,
  shortMeaning,
  speakEs,
  withArticle,
  GENDER_NAME,
} from "../arcade/espanol";
import {
  esLastKey,
  esList,
  freshEsLast,
  loadEsLast,
  loadWay,
  saveEsLast,
  saveWay,
  type EsList,
  type EsWay,
} from "../arcade/espanolLists";
import { afterAnswer } from "../arcade/toTheLast";
import { celebrateBig, shake } from "../lib/fx";
import { sfx } from "../lib/sfx";
import { useProgress } from "../store/progress";
import { EsKeep, SayButton } from "./Espanol";

const REVEAL_MS = 1100;

/** /espagnol/dernier/:list — To the Last on a Spanish list: every word, one at a time, until none is left (kept on this device). */
export default function EspanolLast() {
  const list = esList(useParams().list);
  if (!list) return <Navigate to="/espagnol" replace />;
  return <Game key={list.id} list={list} />;
}

function Game({ list }: { list: EsList }) {
  const recordBest = useProgress((s) => s.recordBest);
  const payCleared = useProgress((s) => s.payCleared);
  const [progress, setProgress] = useState(() => loadEsLast(list));
  const [way, setWay] = useState<EsWay>(loadWay);
  const [typed, setTyped] = useState("");
  const [state, setState] = useState<"guess" | "right" | "wrong">("guess");
  const [clearPay, setClearPay] = useState(-1);
  const field = useRef<HTMLInputElement>(null);
  const arena = useRef<HTMLDivElement>(null);
  const wait = useRef(0);
  const byId = new Map(list.entries.map((e) => [e.id, e]));
  const entry = progress.left.length ? byId.get(progress.left[0]) : undefined;
  const total = list.entries.length;
  const done = total - progress.left.length;
  const ask = way === "es-fr" ? "meaning" : "spanish";

  useEffect(() => {
    if (state === "guess") field.current?.focus({ preventScroll: true });
  }, [state, entry?.id]);

  const move = (right: boolean) => {
    window.clearTimeout(wait.current);
    const next = afterAnswer(progress, right);
    setProgress(next);
    saveEsLast(list, next);
    setTyped("");
    setState("guess");
    if (!next.left.length) {
      sfx.streak();
      celebrateBig();
      recordBest(esLastKey(list), total, { won: true });
      setClearPay(payCleared(esLastKey(list), total));
    }
  };
  const submit = () => {
    if (!entry || state !== "guess" || !typed.trim()) return;
    speakEs(withArticle(entry));
    if (esTypedRight(entry, ask, typed)) {
      sfx.correct();
      setState("right");
      wait.current = window.setTimeout(() => move(true), REVEAL_MS);
    } else {
      sfx.wrong();
      shake(arena.current, 8, 380);
      setState("wrong");
    }
  };
  const restart = (sure = false) => {
    if (
      !sure &&
      done > 0 &&
      !window.confirm(
        `Tout reprendre à zéro ? Les ${done} mots trouvés et les compteurs repartent de zéro.`,
      )
    )
      return;
    sfx.click();
    const p = freshEsLast(list);
    setProgress(p);
    saveEsLast(list, p);
    setState("guess");
    setTyped("");
  };
  const changeWay = (w: EsWay) => {
    setWay(w);
    saveWay(w);
    setState("guess");
    setTyped("");
  };

  const left = new Set(progress.left);
  const found = list.entries.filter((e) => !left.has(e.id));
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
          Jusqu&apos;au dernier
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
          Les {total} mots, un par un : écris sa traduction (les accents et
          l&apos;article sont facultatifs). Bonne réponse, il est trouvé pour de
          bon ; mauvaise, il revient un peu plus tard. Ta progression est gardée
          sur cet appareil.
        </p>
      </div>
      <div className="space-y-1">
        <div className="flex items-end justify-between font-display text-sm text-ink-soft">
          <span>
            <span className="font-serif text-2xl font-bold text-ink">
              {done}
            </span>{" "}
            / {total} trouvés
          </span>
          <span>
            ✓ {progress.right} · ✗ {progress.wrong}
          </span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-tile">
          <div
            className="h-full rounded-full bg-hit transition-all"
            style={{ width: `${(done / total) * 100}%` }}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
          <span className="flex items-center gap-1.5">
            <span className="text-ink-faint">Sens :</span>
            {(["es-fr", "fr-es"] as const).map((w) => (
              <button
                key={w}
                type="button"
                aria-pressed={way === w}
                onClick={() => changeWay(w)}
                className={`rounded-full border-2 px-2.5 py-0.5 font-bold ${way === w ? "border-ink bg-ink text-paper" : "border-rule-strong text-ink-soft"}`}
              >
                {w === "es-fr" ? "espagnol → français" : "français → espagnol"}
              </button>
            ))}
          </span>
          {done > 0 && (
            <button
              type="button"
              onClick={() => restart()}
              className="btn-paper rounded-full px-3 py-1 font-semibold"
            >
              ↺ Tout reprendre à zéro
            </button>
          )}
        </div>
      </div>

      {!entry ? (
        <div className="page space-y-3 rounded-md p-8 text-center">
          <p className="font-serif text-5xl">🎉</p>
          <p className="font-display text-xl font-bold">
            Les {total} trouvés — jusqu&apos;au dernier.
          </p>
          <p className="text-sm text-ink-soft">
            {progress.right} bonnes réponses, {progress.wrong} erreurs en
            chemin.
          </p>
          {clearPay > 0 && (
            <p className="animate-pop font-display text-lg font-bold text-ochre">
              🏆 +{clearPay} DleCoins pour la liste entière !
            </p>
          )}
          <button
            type="button"
            onClick={() => restart(true)}
            className="btn-ink rounded-md px-6 py-3 font-display font-bold tracking-wider"
          >
            Recommencer
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="font-display text-2xl font-bold">
            {ask === "meaning"
              ? "Que veut dire ce mot ?"
              : "Comment le dit-on en espagnol ?"}
          </p>
          <div
            ref={arena}
            className="page flex flex-col items-center gap-2 rounded-md p-6 text-center"
          >
            {ask === "meaning" ? (
              <p
                key={entry.id}
                lang="es"
                className="animate-round-in font-serif text-5xl font-bold leading-tight"
              >
                {withArticle(entry)}
              </p>
            ) : (
              <p
                key={entry.id}
                className="animate-round-in font-serif text-4xl font-bold leading-tight"
              >
                {shortMeaning(entry.meaning)}
              </p>
            )}
            {state !== "guess" && (
              <>
                {ask === "spanish" && (
                  <p
                    lang="es"
                    className="animate-pop font-serif text-2xl font-bold"
                  >
                    {withArticle(entry)}
                  </p>
                )}
                <p className="animate-pop text-sm text-ink-faint">
                  {entry.meaning}
                  {entry.gender && ` · ${GENDER_NAME[entry.gender]}`} ·{" "}
                  {entry.level}
                </p>
              </>
            )}
            {state === "right" && (
              <p className="animate-pop font-display text-sm font-bold text-hit">
                ✓ Trouvé
              </p>
            )}
            <div className="flex items-center gap-2">
              {(ask === "meaning" || state !== "guess") && (
                <SayButton text={withArticle(entry)} />
              )}
              <EsKeep id={entry.id} />
            </div>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (state === "wrong") move(false);
              else if (state === "right") move(true);
              else submit();
            }}
            className="flex gap-2"
          >
            <input
              ref={field}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              disabled={state !== "guess"}
              lang={ask === "meaning" ? "fr" : "es"}
              placeholder={
                ask === "meaning"
                  ? "Sa traduction en français…"
                  : "Le mot en espagnol…"
              }
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              name="es-last"
              className={`min-w-0 flex-1 rounded-md border-2 bg-card px-4 py-3 text-lg outline-none focus:border-ink ${state === "right" ? "border-hit" : state === "wrong" ? "border-miss" : "border-rule-strong"}`}
            />
            {state !== "guess" ? (
              <button
                type="submit"
                autoFocus
                data-next
                className="btn-ink rounded-md px-5 font-display font-bold tracking-wider"
              >
                Suivant ↵
              </button>
            ) : (
              <button
                type="submit"
                disabled={!typed.trim()}
                className="btn-ink rounded-md px-5 font-display font-bold tracking-wider disabled:opacity-50"
              >
                ↵
              </button>
            )}
          </form>
          {state === "wrong" && (
            <p className="animate-pop text-center text-sm text-ink-soft">
              Pas cette fois — il revient un peu plus tard.
            </p>
          )}
        </div>
      )}

      {found.length > 0 && (
        <div className="page rounded-md p-4">
          <p className="font-display text-sm uppercase tracking-widest text-ink-faint">
            Trouvés ({found.length})
          </p>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {found.map((e) => (
              <li
                key={e.id}
                title={e.meaning}
                lang="es"
                className="rounded-full border border-hit/50 bg-hit/10 px-2.5 py-0.5 text-sm"
              >
                {withArticle(e)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

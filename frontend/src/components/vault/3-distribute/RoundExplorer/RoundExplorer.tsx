import type { ReactNode } from "react";
import { GhzMath } from "@/components/ui/math/GhzMath";
import { cx } from "@/lib/cx";
import { RESULT_AT, type Round } from "@/domain/protocol";
import type { Holder } from "@/domain/vault";
import styles from "./RoundExplorer.module.css";

const STARTS = [0, 0.2, RESULT_AT, 1];

export const roundLabel = (r: Round, picked = false) => (!r.kept ? "dropped" : !picked ? "kept" : !r.check ? "key bit" : r.error ? "failed test" : "successful test");

interface Shared {
  round: Round;
  total: number;
  holders: Holder[];
  wide?: boolean;
  aside?: ReactNode;
}

const initials = (round: Round, holders: Holder[]) => round.parties.map((p) => (p === 0 ? "D" : (holders[p - 1]?.name.trim()[0] ?? "?").toUpperCase()));

function Head({ round, total, label, tone, aside }: { round: Round; total: number; label: string | null; tone: string; aside?: ReactNode }) {
  return (
    <header className={styles.head}>
      <span className={styles.label}>Round</span>
      <b>{round.index + 1}</b>
      <span className={styles.of}>of {total}</span>
      {label && <span className={cx(styles.outcome, tone)}>{label}</span>}
      {aside && <span className={styles.aside}>{aside}</span>}
    </header>
  );
}

export function RoundExplorer({ round, total, holders, phase, wide = false, aside }: Shared & { phase: number }) {
  const nameOf = (who: number) => (who === 0 ? "the vault" : holders[who - 1]?.name || "a holder");
  const labels = initials(round, holders);
  const n = labels.length;
  const link = n === 2 && holders.length > 1;
  const state = (k: number) => (phase >= STARTS[k + 1] ? "done" : phase >= STARTS[k] ? "active" : "todo");
  const measured = phase >= RESULT_AT;

  return (
    <div className={cx(styles.card, wide && styles.wide)}>
      <Head round={round} total={total} label={measured ? roundLabel(round) : null} tone={round.kept ? styles.oOk : styles.oBad} aside={aside} />
      <ol className={styles.stages}>
        <Stage n={1} title={link ? `Entangle a pair with ${nameOf(round.parties[n - 1])}` : "Make a GHZ state"} state={state(0)}>
          <GhzMath n={n} className={styles.ghz} />
        </Stage>

        <Stage n={2} title="Everyone measures in a random basis" state={state(1)}>
          <div className={styles.row}>
            {round.bases.map((b, i) => (
              <span key={i} className={cx(styles.basis, b === "Y" && styles.y)}>
                <small>{labels[i]}</small>
                {b}
              </span>
            ))}
          </div>
          {measured && (
            <div className={styles.row}>
              {round.bits.map((b, i) => (
                <span key={i} className={cx(styles.bit, styles.secret)}>
                  <small>{labels[i]}</small>
                  {b}
                </span>
              ))}
            </div>
          )}
        </Stage>

        <Stage n={3} title="Announce the bases: even or odd Y's?" state={state(2)}>
          <div className={cx(styles.verdictLine, round.kept ? styles.keep : styles.drop)}>
            <b>{round.yCount}</b> Y{round.yCount === 1 ? "" : "'s"} → {round.kept ? "even → keep" : "odd → drop"}
          </div>
        </Stage>
      </ol>
    </div>
  );
}

export function CheckExplorer({ round, total, holders, eve, wide = false, aside }: Shared & { eve: string[] }) {
  const labels = initials(round, holders);
  const xor = round.bits.reduce((a, b) => a ^ b, 0);
  const tapped = new Set(holders.flatMap((h, i) => (eve.includes(h.id) ? [i + 1] : [])));
  const byEve = round.broken && round.parties.some((p) => tapped.has(p));
  const tone = !round.kept ? styles.oDrop : !round.check ? styles.oKey : round.error ? styles.oBad : styles.oOk;

  return (
    <div key={round.index} className={cx(styles.card, wide && styles.wide)}>
      <Head round={round} total={total} label={roundLabel(round, true)} tone={tone} aside={aside} />
      <ol className={styles.stages}>
        <Stage n={1} title={round.kept ? "Kept: even number of Y's" : "Dropped: odd number of Y's"} state="done">
          <div className={cx(styles.verdictLine, round.kept ? styles.keep : styles.drop)}>
            <b>{round.yCount}</b> Y{round.yCount === 1 ? "" : "'s"} → {round.kept ? "even → keep" : "odd → drop"}
          </div>
        </Stage>

        {round.kept ? (
          <Stage n={2} title={round.check ? "Compare in public" : "Keep it secret"} state="done">
            <div className={styles.xor}>
              {round.bits.map((b, i) => (
                <span key={i} className={styles.term}>
                  {i > 0 && <i>⊕</i>}
                  <span className={cx(styles.bit, byEve && round.check && tapped.has(round.parties[i]) && styles.bitBad, !round.check && styles.secret)}>
                    <small>{labels[i]}</small>
                    {b}
                  </span>
                </span>
              ))}
              <i>=</i>
              <span className={cx(styles.bit, round.check && (round.error ? styles.bitBad : styles.bitOk))}>
                <small>XOR</small>
                {xor}
              </span>
              <span className={styles.expect}>
                rule says {round.parity}
                {round.check && (round.error ? ", broken" : ", match")}
              </span>
            </div>
          </Stage>
        ) : (
          <li className={styles.skipped}>Never tested or used: an odd Y count gives no fixed XOR.</li>
        )}
      </ol>
    </div>
  );
}

function Stage({ n, title, state, children }: { n: number; title: string; state: "done" | "active" | "todo"; children: ReactNode }) {
  return (
    <li className={cx(styles.stage, styles[state])}>
      <span className={styles.num}>{n}</span>
      <div className={styles.body}>
        <b>{title}</b>
        {state !== "todo" && children}
      </div>
    </li>
  );
}

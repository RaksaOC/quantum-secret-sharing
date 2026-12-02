import type { ReactNode } from "react";
import { GhzMath } from "@/components/ui/GhzMath";
import { cx } from "@/lib/cx";
import type { Round } from "@/domain/protocol";
import type { Holder } from "@/domain/vault";
import { RESULT_AT } from "../NetworkDiagram";
import styles from "./RoundExplorer.module.css";

/** Start of each stage within a round (phase 0 → 1). */
const STARTS = [0, 0.2, 0.4, 0.6, RESULT_AT, 1];

export const roundLabel = (r: Round) => (!r.kept ? "dropped" : !r.check ? "key bit" : r.error ? "test · mismatch" : "test · match");

/** One round, stage by stage: GHZ state (or one link's pair) → random bases → even/odd → test or key → compare. */
export function RoundExplorer({ round, total, holders, eve, phase }: { round: Round; total: number; holders: Holder[]; eve: string | null; phase: number }) {
  const initial = (who: number) => (who === 0 ? "D" : (holders[who - 1]?.name.trim()[0] ?? "?").toUpperCase());
  const nameOf = (who: number) => (who === 0 ? "the vault" : holders[who - 1]?.name || "a holder");
  const labels = round.parties.map(initial); // only the people in this round: D and one holder for a link round
  const n = labels.length;
  const link = n === 2 && holders.length > 1; // any-k mode: one entangled pair per holder
  const partner = nameOf(round.parties[n - 1]);
  const eveAt = eve ? holders.findIndex((h) => h.id === eve) + 1 : 0;
  const state = (k: number) => (phase >= STARTS[k + 1] ? "done" : phase >= STARTS[k] ? "active" : "todo");
  const showOutcome = phase >= RESULT_AT || (!round.kept && phase >= STARTS[3]);
  const xor = round.bits.reduce((a, b) => a ^ b, 0);
  const byEve = round.flipped !== null && round.flipped === eveAt;

  return (
    <div className={styles.card}>
      <header className={styles.head}>
        <span className={styles.label}>Round</span>
        <b>{round.index + 1}</b>
        <span className={styles.of}>of {total}</span>
        {showOutcome && (
          <span className={cx(styles.outcome, !round.kept ? styles.oDrop : !round.check ? styles.oKey : round.error ? styles.oBad : styles.oOk)}>
            {roundLabel(round)}
          </span>
        )}
      </header>

      <ol className={styles.stages}>
        <Stage n={1} title={link ? `Entangle a pair with ${partner}` : "Make a GHZ state"} state={state(0)}>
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
        </Stage>

        <Stage n={3} title="Count the Y's: even or odd?" state={state(2)}>
          <div className={cx(styles.verdictLine, round.kept ? styles.keep : styles.drop)}>
            <b>{round.yCount}</b> Y{round.yCount === 1 ? "" : "'s"} → {round.yCount % 2 === 0 ? "even → keep" : "odd → drop"}
          </div>
        </Stage>

        {round.kept ? (
          <>
            <Stage n={4} title="Test or key bit?" state={state(3)}>
              <div className={styles.row}>
                <span className={cx(styles.pick, round.check && styles.picked)}>Test · 1 in 4</span>
                <span className={cx(styles.pick, !round.check && styles.picked)}>Key bit · 3 in 4</span>
              </div>
            </Stage>

            <Stage n={5} title={round.check ? "Compare in public" : "Keep it secret"} state={state(4)}>
              <div className={styles.xor}>
                {round.bits.map((b, i) => (
                  <span key={i} className={styles.term}>
                    {i > 0 && <i>⊕</i>}
                    <span className={cx(styles.bit, byEve && round.parties[i] === eveAt && styles.bitBad, !round.check && styles.secret)}>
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
                <span className={styles.expect}>rule says {round.parity}</span>
              </div>
            </Stage>
          </>
        ) : (
          <li className={cx(styles.skipped, state(3) === "todo" && styles.todo)}>Steps 4 and 5 are skipped: the round was dropped.</li>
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

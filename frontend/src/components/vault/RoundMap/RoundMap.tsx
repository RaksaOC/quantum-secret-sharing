import { memo, type MouseEvent } from "react";
import { cx } from "@/lib/cx";
import type { Round } from "@/lib/demo/protocol";
import { roundLabel } from "../RoundExplorer";
import styles from "./RoundMap.module.css";

const kind = (r: Round) => (!r.kept ? styles.drop : !r.check ? styles.key : r.error ? styles.bad : styles.ok);

/** Every round as one square, coloured by what happened to it. Click a square to open that round. */
export const RoundMap = memo(function RoundMap({ rounds, counted, current, onPick }: { rounds: Round[]; counted: number; current: number; onPick: (i: number) => void }) {
  const seen = rounds.slice(0, counted);
  const tally = {
    key: seen.filter((r) => r.kept && !r.check).length,
    ok: seen.filter((r) => r.check && !r.error).length,
    bad: seen.filter((r) => r.check && r.error).length,
    drop: seen.filter((r) => !r.kept).length,
  };
  const pick = (e: MouseEvent<HTMLDivElement>) => {
    const i = Number((e.target as HTMLElement).dataset.i);
    if (Number.isInteger(i)) onPick(i);
  };

  return (
    <div className={styles.wrap}>
      <div className={styles.grid} onClick={pick} role="presentation">
        {rounds.map((r, i) => (
          <span
            key={i}
            data-i={i}
            className={cx(styles.cell, i < counted ? kind(r) : styles.empty, i === current && styles.current)}
            title={i < counted ? `Round ${i + 1}: ${roundLabel(r)}` : `Round ${i + 1}`}
          />
        ))}
      </div>
      <div className={styles.legend}>
        <span>
          <i className={styles.key} /> key bit {tally.key}
        </span>
        <span>
          <i className={styles.ok} /> test · match {tally.ok}
        </span>
        <span>
          <i className={styles.bad} /> test · mismatch {tally.bad}
        </span>
        <span>
          <i className={styles.drop} /> odd Y · dropped {tally.drop}
        </span>
      </div>
    </div>
  );
});

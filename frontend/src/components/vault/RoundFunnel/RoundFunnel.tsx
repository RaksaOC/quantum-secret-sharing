"use client";

import { motion } from "motion/react";
import styles from "./RoundFunnel.module.css";

interface Seg {
  n: number;
  label: string;
  tone: "kept" | "drop" | "test" | "key" | "ok" | "bad";
}

const pct = (a: number, b: number) => (b ? (a / b) * 100 : 0);

/** Where the rounds went: all → kept / discarded → tests / key bits → match / broken. Each bar sits under the part it splits. */
export function RoundFunnel({ total, kept, tests, broken }: { total: number; kept: number; tests: number; broken: number }) {
  const rows: { title: string; offset: number; width: number; segs: Seg[] }[] = [
    {
      title: `${total.toLocaleString()} rounds`,
      offset: 0,
      width: 100,
      segs: [
        { n: kept, label: "kept · even Ys", tone: "kept" },
        { n: total - kept, label: "discarded · odd Ys", tone: "drop" },
      ],
    },
    {
      title: "kept rounds",
      offset: 0,
      width: pct(kept, total),
      segs: [
        { n: tests, label: "tests · opened", tone: "test" },
        { n: kept - tests, label: "key bits · secret", tone: "key" },
      ],
    },
    {
      title: "tests",
      offset: 0,
      width: pct(tests, total),
      segs: [
        { n: tests - broken, label: "match", tone: "ok" },
        { n: broken, label: "broken", tone: "bad" },
      ],
    },
  ];

  return (
    <div className={styles.funnel}>
      {rows.map((row, r) => {
        const sum = row.segs.reduce((a, s) => a + s.n, 0);
        return (
          <div key={row.title} className={styles.row}>
            <span className={styles.title}>{row.title}</span>
            <div className={styles.track}>
              <motion.div
                className={styles.bar}
                style={{ marginLeft: `${row.offset}%` }}
                initial={{ width: 0 }}
                animate={{ width: `${Math.max(row.width, 0)}%` }}
                transition={{ delay: r * 0.35, duration: 0.6 }}
              >
                {row.segs.map((s) =>
                  s.n > 0 ? (
                    <span key={s.tone} className={`${styles.seg} ${styles[s.tone]}`} style={{ flexGrow: s.n }} title={`${s.n} ${s.label}`} />
                  ) : null,
                )}
              </motion.div>
            </div>
            <div className={styles.legend}>
              {row.segs.map((s) => (
                <span key={s.tone} className={s.n === 0 ? styles.zero : undefined}>
                  <i className={`${styles.sw} ${styles[s.tone]}`} />
                  <b>{s.n.toLocaleString()}</b> {s.label}
                  {sum > 0 && <em> · {pct(s.n, sum).toFixed(0)}%</em>}
                </span>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

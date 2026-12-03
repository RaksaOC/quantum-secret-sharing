"use client";

import { motion } from "motion/react";
import { Fragment } from "react";
import { MathML, mo } from "@/components/ui/MathML";
import { cx } from "@/lib/cx";
import styles from "./Align.module.css";

/** lhs, rhs and, if not =, the relation between them; all MathML markup built from fixed text and numbers. */
export type AlignRow = [lhs: string, rhs: string, rel?: string];

/**
 * Display math like LaTeX align*: a centred box with the `lead` rows, a one-line caption, then `rows`, every = sign
 * lined up. One CSS grid holds them all (Chrome ignores alignment inside MathML tables); the caption spans the grid
 * without widening it.
 */
export function Align({ lead = [], caption, rows, className }: { lead?: AlignRow[]; caption: string; rows: AlignRow[]; className?: string }) {
  const line = ([lhs, rhs, rel]: AlignRow, key: string) => (
    <Fragment key={key}>
      <MathML className={styles.lhs} markup={lhs} label="" />
      <MathML markup={rel ?? mo("=")} label="" />
      <MathML className={styles.rhs} markup={rhs} label="" />
    </Fragment>
  );
  return (
    <motion.div className={cx(styles.box, className)} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
      <div className={styles.eqs} role="math" aria-label={caption}>
        {lead.map((r, i) => line(r, `l${i}`))}
        <p className={cx(styles.caption, lead.length > 0 && styles.captionMid)}>
          <span>{caption}</span>
        </p>
        {rows.map((r, i) => line(r, `r${i}`))}
      </div>
    </motion.div>
  );
}

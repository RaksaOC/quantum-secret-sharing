"use client";

import { Fragment } from "react";
import { MathML, mo } from "@/components/ui/math/MathML";
import { cx } from "@/lib/cx";
import styles from "./Align.module.css";

export type AlignRow = [lhs: string, rhs: string, rel?: string];

export function Align({ lead = [], caption, rows, className }: { lead?: AlignRow[]; caption: string; rows: AlignRow[]; className?: string }) {
  const line = ([lhs, rhs, rel]: AlignRow, key: string) => (
    <Fragment key={key}>
      <MathML className={styles.lhs} markup={lhs} label="" />
      <MathML markup={rel ?? mo("=")} label="" />
      <MathML className={styles.rhs} markup={rhs} label="" />
    </Fragment>
  );
  return (
    <div className={cx(styles.box, className)}>
      <div className={styles.eqs} role="math" aria-label={caption}>
        {lead.map((r, i) => line(r, `l${i}`))}
        <p className={cx(styles.caption, lead.length > 0 && styles.captionMid)}>
          <span>{caption}</span>
        </p>
        {rows.map((r, i) => line(r, `r${i}`))}
      </div>
    </div>
  );
}

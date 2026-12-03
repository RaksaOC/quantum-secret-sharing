"use client";

import { useState } from "react";
import { cx } from "@/lib/cx";
import styles from "./BitString.module.css";

interface Props {
  bits: number[];
  color?: string;
  max?: number;
  label?: string;
  /** the column picked in this panel; its bit is highlighted */
  pick?: number | null;
  /** makes each bit clickable: picks its column */
  onPick?: (j: number) => void;
  /** at the end of the bits, in place of "+n": e.g. the Show all toggle */
  more?: React.ReactNode;
}

/** A bit string in groups of 8. Ones take `color`, zeros stay dim; "+n" counts bits not shown (or `more` takes its place). With `onPick`, clicking a bit picks its column. */
export function BitString({ bits, color, max = bits.length, label, pick = null, onPick, more }: Props) {
  const shown = bits.slice(0, max);
  const groups = Array.from({ length: Math.ceil(shown.length / 8) }, (_, i) => shown.slice(i * 8, i * 8 + 8));
  const click = (e: React.MouseEvent) => {
    const j = (e.target as HTMLElement).closest<HTMLElement>("[data-j]")?.dataset.j;
    if (j !== undefined && onPick) onPick(Number(j));
  };
  return (
    <code
      className={cx(styles.bits, onPick && styles.pickable)}
      aria-label={label ?? `${bits.length} bits`}
      style={color ? ({ "--one": color } as React.CSSProperties) : undefined}
      onClick={onPick ? click : undefined}
    >
      {groups.map((g, i) => (
        <span key={i} aria-hidden="true">
          {g.map((b, k) => {
            const j = i * 8 + k;
            return (
              <i key={k} data-j={onPick ? j : undefined} className={cx(b ? styles.one : undefined, j === pick && styles.picked)}>
                {b}
              </i>
            );
          })}
        </span>
      ))}
      {more ?? (bits.length > max && <em aria-hidden="true">+{bits.length - max}</em>)}
    </code>
  );
}

/** "Show all the bits" for a box: every row in it expands together, so columns stay lined up. */
export function useShowAll(first: number, total: number) {
  const [all, setAll] = useState(false);
  return { max: all ? total : first, all, toggle: () => setAll((a) => !a) };
}

/** The box's toggle: in its top-right corner, or at the end of a single bit string (BitString `more`). */
export function ShowAll({
  all,
  first,
  total,
  onToggle,
  text,
}: {
  all: boolean;
  first: number;
  total: number;
  onToggle: () => void;
  /** [closed, open] labels, for rows of different lengths */
  text?: [string, string];
}) {
  if (total <= first) return null;
  return (
    <button type="button" className={styles.showAll} onClick={onToggle} aria-pressed={all}>
      {text ? text[all ? 1 : 0] : all ? `Show first ${first}` : `Show all ${total} bits`}
    </button>
  );
}

/** The column picked in one panel; picking it again clears it. */
export function usePick() {
  const [pick, setPick] = useState<number | null>(null);
  return { pick, onPick: (j: number) => setPick((p) => (p === j ? null : j)), clear: () => setPick(null) };
}

export interface PickTerm {
  label: string;
  bit: number;
  color?: string;
}

/** One picked column, written out: r₁ 1 ⊕ r₂ 0 ⊕ r₃ 1 = R 0. Nothing until a bit is picked. */
export function PickLine({ pick, round, terms, result, onClear }: { pick: number | null; round?: number; terms: PickTerm[]; result: PickTerm; onClear: () => void }) {
  if (pick === null) return null;
  const term = (t: PickTerm) => (
    <span className={styles.term} style={t.color ? ({ "--one": t.color } as React.CSSProperties) : undefined}>
      {t.label} <b className={t.bit ? styles.one : undefined}>{t.bit}</b>
    </span>
  );
  return (
    <div className={styles.line} role="status">
      <span className={styles.where}>
        bit {pick + 1}
        {round !== undefined && <> · round {round + 1}</>}
      </span>
      <span className={styles.sum}>
        {terms.map((t, i) => (
          <span key={i} className={styles.part}>
            {i > 0 && <i className={styles.op}>⊕</i>}
            {term(t)}
          </span>
        ))}
        <i className={styles.op}>=</i>
        <span className={styles.result}>{term(result)}</span>
      </span>
      <button type="button" className={styles.clear} onClick={onClear} aria-label="Clear the picked column">
        ×
      </button>
    </div>
  );
}

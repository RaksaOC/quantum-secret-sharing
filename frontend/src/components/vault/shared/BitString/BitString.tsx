"use client";

import { useState } from "react";
import styles from "./BitString.module.css";

interface Props {
  bits: number[];
  color?: string;
  max?: number;
  label?: string;
  more?: React.ReactNode;
}

export function BitString({ bits, color, max = bits.length, label, more }: Props) {
  const shown = bits.slice(0, max);
  const groups = Array.from({ length: Math.ceil(shown.length / 8) }, (_, i) => shown.slice(i * 8, i * 8 + 8));
  return (
    <code
      className={styles.bits}
      aria-label={label ?? `${bits.length} bits`}
      style={color ? ({ "--one": color } as React.CSSProperties) : undefined}
    >
      {groups.map((g, i) => (
        <span key={i} aria-hidden="true">
          {g.map((b, k) => {
            return (
              <i key={k} className={b ? styles.one : undefined}>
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

export function useShowAll(first: number, total: number) {
  const [all, setAll] = useState(false);
  return { max: all ? total : first, all, toggle: () => setAll((a) => !a) };
}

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
  text?: [string, string];
}) {
  if (total <= first) return null;
  return (
    <button type="button" className={styles.showAll} onClick={onToggle} aria-pressed={all}>
      {text ? text[all ? 1 : 0] : all ? `Show first ${first}` : `Show all ${total} bits`}
    </button>
  );
}


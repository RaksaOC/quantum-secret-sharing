import { cx } from "@/lib/cx";
import styles from "./Facts.module.css";

export interface Fact {
  label: string;
  value: string;
  tone?: "quantum" | "post-quantum" | "classical" | "bad";
}

/** Small chips saying what really ran, with its numbers. */
export function Facts({ items }: { items: Fact[] }) {
  return (
    <ul className={styles.facts} aria-label="What ran">
      {items.map((f, i) => (
        <li key={i} className={cx(styles.fact, f.tone && styles[f.tone])}>
          <span>{f.label}</span>
          <b>{f.value}</b>
        </li>
      ))}
    </ul>
  );
}

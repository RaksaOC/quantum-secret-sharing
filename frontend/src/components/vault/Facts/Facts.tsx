import { cx } from "@/lib/cx";
import styles from "./Facts.module.css";

export interface Fact {
  label: string;
  value: string;
  tone?: "quantum" | "pq" | "ok" | "bad";
  title?: string;
}

/** One line of "what just happened": each concept with the real number from this run. */
export function Facts({ items }: { items: Fact[] }) {
  return (
    <dl className={styles.facts}>
      {items.map((f) => (
        <div key={f.label} className={cx(styles.fact, f.tone && styles[f.tone])} title={f.title}>
          <dt>{f.label}</dt>
          <dd>{f.value}</dd>
        </div>
      ))}
    </dl>
  );
}

import { cx } from "@/lib/cx";
import { LAYER_LABEL, type Tech } from "@/lib/demo/layers";
import styles from "./LayerChips.module.css";

/** "Behind the scenes" for one vault step: each technology it uses, coloured by security layer. */
export function LayerChips({ techs }: { techs: Tech[] }) {
  return (
    <ul className={styles.chips} aria-label="Behind the scenes">
      {techs.map((t) => (
        <li key={t.name} className={cx(styles.chip, styles[t.layer])} title={t.what}>
          <span className={styles.layer}>{LAYER_LABEL[t.layer]}</span>
          <span>{t.name}</span>
        </li>
      ))}
    </ul>
  );
}

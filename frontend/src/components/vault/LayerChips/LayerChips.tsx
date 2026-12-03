"use client";

import { AnimatePresence } from "motion/react";
import { TipBody, Tooltip, useTooltip } from "@/components/ui/Tooltip";
import { LAYER_LABEL, type Tech } from "@/domain/layers";
import { cx } from "@/lib/cx";
import styles from "./LayerChips.module.css";

/** "Behind the scenes" for one vault step: each technology it uses, coloured by security layer. Hover, focus or tap for what it does. */
export function LayerChips({ techs }: { techs: Tech[] }) {
  const { tip, bind } = useTooltip<Tech>();
  if (techs.length === 0) return null;
  return (
    <>
      <ul className={styles.chips} aria-label="Behind the scenes">
        {techs.map((t) => (
          <li key={t.name} className={cx(styles.chip, styles[t.layer])} aria-label={`${LAYER_LABEL[t.layer]} · ${t.name}: ${t.what}`} {...bind(t)}>
            <span className={styles.layer}>{LAYER_LABEL[t.layer]}</span>
            <span>{t.name}</span>
          </li>
        ))}
      </ul>
      <AnimatePresence>
        {tip && (
          <Tooltip key="tip" rect={tip.rect}>
            <TipBody label={tip.value.name} tag={`${LAYER_LABEL[tip.value.layer]} layer`} tagClass={cx(styles.tag, styles[tip.value.layer])}>
              {tip.value.what}
            </TipBody>
          </Tooltip>
        )}
      </AnimatePresence>
    </>
  );
}

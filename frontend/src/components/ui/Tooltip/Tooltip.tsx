"use client";

import { motion } from "motion/react";
import { useState } from "react";
import { createPortal } from "react-dom";
import { cx } from "@/lib/cx";
import styles from "./Tooltip.module.css";

const W = 260;

/** Hover, focus or tap shows a tooltip for one item (HTML or SVG); `bind(value)` gives the item its handlers. */
export function useTooltip<T>() {
  const [tip, setTip] = useState<{ value: T; rect: DOMRect } | null>(null);
  const bind = (value: T) => {
    const show = (e: React.SyntheticEvent<Element>) => setTip({ value, rect: e.currentTarget.getBoundingClientRect() });
    const hide = () => setTip(null);
    return { tabIndex: 0, onMouseEnter: show, onMouseLeave: hide, onFocus: show, onBlur: hide, onClick: show };
  };
  return { tip, bind, hide: () => setTip(null) };
}

/** A card under (or above) an item, with an arrow to it. Rendered over the page so no box clips it. Put it inside AnimatePresence. */
export function Tooltip({ rect, children }: { rect: DOMRect; children: React.ReactNode }) {
  const below = rect.bottom + 150 < window.innerHeight;
  const left = Math.min(Math.max(8, rect.left + rect.width / 2 - W / 2), window.innerWidth - W - 8);
  const arrow = Math.min(Math.max(14, rect.left + rect.width / 2 - left), W - 14);
  return createPortal(
    <motion.div
      role="tooltip"
      className={cx(styles.tip, below ? styles.below : styles.above)}
      style={{ left, width: W, ...(below ? { top: rect.bottom + 10 } : { bottom: window.innerHeight - rect.top + 10 }), ["--arrow" as string]: `${arrow}px` }}
      initial={{ opacity: 0, y: below ? -4 : 4, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.14 }}
    >
      {children}
    </motion.div>,
    document.body,
  );
}

/** The usual content: a name, a tag beside it, and a line about it. */
export function TipBody({ label, tag, tagClass, children }: { label: string; tag?: React.ReactNode; tagClass?: string; children?: React.ReactNode }) {
  return (
    <>
      <div className={styles.head}>
        <b className={styles.label}>{label}</b>
        {tag && <span className={cx(styles.tag, tagClass)}>{tag}</span>}
      </div>
      {children && <p className={styles.note}>{children}</p>}
    </>
  );
}

"use client";

import { motion } from "motion/react";
import { useEffect, useRef } from "react";
import { cx } from "@/lib/cx";
import styles from "./Stepper.module.css";

interface Props {
  steps: readonly string[];
  current: number;
  reachable: number;
  onGo: (i: number, sub?: number) => void;
  /** Small steps of step i, drawn as dots on the line after node i. */
  subs?: Partial<Record<number, readonly string[]>>;
  sub?: number;
  subReachable?: (i: number) => number;
}

/** Numbered steps; finished and reachable steps are clickable. A step with small steps shows them as dots. */
export function Stepper({ steps, current, reachable, onGo, subs = {}, sub = 0, subReachable = () => 0 }: Props) {
  // On a phone the row scrolls sideways; keep the current step in the middle.
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const ol = list.current;
    const li = ol?.children[current] as HTMLElement | undefined;
    if (!ol || !li || ol.scrollWidth <= ol.clientWidth) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    ol.scrollTo({ left: li.offsetLeft + li.offsetWidth / 2 - ol.clientWidth / 2, behavior: still ? "auto" : "smooth" });
  }, [current, sub]);
  return (
    <ol ref={list} className={styles.steps} aria-label="Progress">
      {steps.map((s, i) => {
        const small = subs[i];
        return (
          <li key={s} className={cx(i < current && styles.done, i === current && styles.now)}>
            <button type="button" onClick={() => onGo(i)} disabled={i > reachable} aria-current={i === current ? "step" : undefined}>
              <span className={styles.num}>
                {i === current && <motion.span layoutId="stepper-dot" className={styles.ring} />}
                {i < current ? (
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round">
                    <path d="m5 12.5 4.5 4.5L19 7.5" />
                  </svg>
                ) : (
                  i + 1
                )}
              </span>
              <span className={styles.label}>{s}</span>
            </button>
            {small && i < steps.length - 1 && (
              <span className={styles.subs}>
                {small.map((label, j) => {
                  const here = i === current && j === sub;
                  const done = i < current || (i === current && j < sub);
                  const open = i < reachable || (i <= reachable && j <= subReachable(i));
                  return (
                    <button
                      key={label}
                      type="button"
                      className={cx(styles.sub, done && styles.subDone, here && styles.subNow)}
                      onClick={() => onGo(i, j)}
                      disabled={!open}
                      title={`${i + 1}.${j + 1} ${label}`}
                      aria-label={`Step ${i + 1}.${j + 1}: ${label}`}
                      aria-current={here ? "step" : undefined}
                    >
                      <i />
                    </button>
                  );
                })}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

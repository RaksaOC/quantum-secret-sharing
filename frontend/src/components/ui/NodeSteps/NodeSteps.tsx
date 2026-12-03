import type { ReactNode } from "react";
import { CheckIcon } from "@/components/ui/Icon";
import { cx } from "@/lib/cx";
import ui from "@/components/ui/primitives/primitives.module.css";
import styles from "./NodeSteps.module.css";

export interface NodeStep {
  title: string;
  /** shown before the step is done */
  todo?: ReactNode;
  /** shown once the step is done */
  done?: ReactNode;
  /** label of the button that runs the step */
  action: string;
}

/**
 * Steps the user runs one at a time, as nodes on a vertical line. Only the current step's button is live;
 * done steps show a check and what came of them.
 */
export function NodeSteps({ steps, current, onRun, busy = false }: { steps: NodeStep[]; current: number; onRun: () => void; busy?: boolean }) {
  return (
    <ol className={styles.list}>
      {steps.map((s, i) => {
        const state = i < current ? styles.done : i === current ? styles.now : styles.todo;
        return (
          <li key={s.title} className={cx(styles.step, state)} aria-current={i === current ? "step" : undefined}>
            <span className={styles.node}>{i < current ? <CheckIcon size={15} /> : i + 1}</span>
            <div className={styles.body}>
              <b>{s.title}</b>
              {(i < current ? s.done : s.todo) && <p>{i < current ? s.done : s.todo}</p>}
              {i === current && (
                <button className={cx(ui.btn, ui.primary, styles.run)} onClick={onRun} disabled={busy}>
                  {s.action}
                </button>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

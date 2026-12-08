"use client";

import ui from "@/components/ui/base/primitives/primitives.module.css";
import styles from "./SessionBar.module.css";

export function SessionBar({ id, onStartOver }: { id: string; onStartOver: () => void }) {
  return (
    <div className={styles.bar}>
      <span className={styles.label}>Session</span>
      <code className={styles.id} title={id}>
        {id.slice(0, 8)}
      </code>
      <span className={styles.sep} aria-hidden />
      <button type="button" className={ui.textBtn} onClick={onStartOver}>
        Start over
      </button>
    </div>
  );
}

"use client";

import { useEffect, useRef, type ReactNode } from "react";
import ui from "@/components/ui/primitives/primitives.module.css";
import { cx } from "@/lib/cx";
import styles from "./Confirm.module.css";

/** Asks before something that can't be undone. A modal <dialog>: Escape or a click outside cancels. */
export function Confirm({
  open,
  title,
  children,
  confirm,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  /** the confirm button's label, e.g. "Start over" */
  confirm: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    else if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby="confirm-title"
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onCancel(); // the backdrop
      }}
    >
      <div className={styles.body}>
        <h3 id="confirm-title">{title}</h3>
        <div className={styles.text}>{children}</div>
        <div className={styles.actions}>
          <button type="button" className={cx(ui.btn, ui.ghost)} onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className={cx(ui.btn, ui.primary)} onClick={onConfirm} autoFocus>
            {confirm}
          </button>
        </div>
      </div>
    </dialog>
  );
}

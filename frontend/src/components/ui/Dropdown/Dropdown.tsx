"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cx } from "@/lib/cx";
import styles from "./Dropdown.module.css";

export interface DropdownOption<T> {
  value: T;
  label: string;
  /** drawn before the label, in the button and in the list (an avatar, an icon) */
  icon?: ReactNode;
}

interface Props<T> {
  value: T;
  options: DropdownOption<T>[];
  onChange: (value: T) => void;
  /** what is being chosen, for screen readers: "Participant" */
  label: string;
  className?: string;
}

const GAP = 6;
const LIST_MAX = 280;

/**
 * A pill button that opens a list to pick one option from. A listbox, so it works from the keyboard:
 * ↓ ↑ Home End move, Enter or Space picks, Escape or Tab closes. The list is drawn over the page,
 * so no card clips it, and flips above the button when there's no room below.
 */
export function Dropdown<T extends string | number>({ value, options, onChange, label, className }: Props<T>) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const index = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const current = options[index];

  const show = () => {
    if (!button.current) return;
    setRect(button.current.getBoundingClientRect());
    setActive(index);
    setOpen(true);
  };
  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) button.current?.focus({ preventScroll: true });
  };
  const choose = (i: number) => {
    const o = options[i];
    if (o && o.value !== value) onChange(o.value);
    close();
  };

  // While open: focus the list; a click elsewhere, a scroll or a resize closes it.
  useEffect(() => {
    if (!open) return;
    list.current?.focus({ preventScroll: true });
    const away = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!list.current?.contains(t) && !button.current?.contains(t)) setOpen(false);
    };
    const shut = () => setOpen(false);
    // the page scrolled: the list would float away from its button (scrolling the list itself is fine)
    const scrolled = (e: Event) => {
      if (!list.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    window.addEventListener("resize", shut);
    window.addEventListener("scroll", scrolled, true);
    return () => {
      document.removeEventListener("pointerdown", away);
      window.removeEventListener("resize", shut);
      window.removeEventListener("scroll", scrolled, true);
    };
  }, [open]);

  const onButtonKey = (e: KeyboardEvent) => {
    if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
      e.preventDefault();
      show();
    }
  };
  const onListKey = (e: KeyboardEvent) => {
    const last = options.length - 1;
    const move: Record<string, number> = { ArrowDown: Math.min(last, active + 1), ArrowUp: Math.max(0, active - 1), Home: 0, End: last };
    if (e.key in move) {
      e.preventDefault();
      setActive(move[e.key]);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      choose(active);
    } else if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "Tab") close(false);
  };

  const below = rect ? rect.bottom + GAP + LIST_MAX < window.innerHeight || rect.top < LIST_MAX : true;
  const place = rect && {
    minWidth: rect.width,
    right: window.innerWidth - rect.right,
    ...(below ? { top: rect.bottom + GAP } : { bottom: window.innerHeight - rect.top + GAP }),
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        className={cx(styles.button, open && styles.open, className)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        aria-label={`${label}: ${current?.label ?? ""}`}
        onClick={() => (open ? close() : show())}
        onKeyDown={onButtonKey}
      >
        {current?.icon}
        <span className={styles.value}>{current?.label}</span>
        <svg className={styles.chevron} width="10" height="6" viewBox="0 0 10 6" aria-hidden="true">
          <path d="M1 1l4 4 4-4" />
        </svg>
      </button>
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open && place && (
              <motion.ul
                ref={list}
                id={`${id}-list`}
                role="listbox"
                aria-label={label}
                tabIndex={-1}
                aria-activedescendant={`${id}-${active}`}
                className={styles.list}
                style={{ ...place, maxHeight: LIST_MAX }}
                onKeyDown={onListKey}
                initial={{ opacity: 0, y: below ? -4 : 4, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.12 }}
              >
                {options.map((o, i) => (
                  <li
                    key={String(o.value)}
                    id={`${id}-${i}`}
                    role="option"
                    aria-selected={i === index}
                    className={cx(styles.option, i === active && styles.active, i === index && styles.selected)}
                    onPointerEnter={() => setActive(i)}
                    onClick={() => choose(i)}
                  >
                    {o.icon}
                    <span className={styles.value}>{o.label}</span>
                    {i === index && (
                      <svg className={styles.check} width="12" height="10" viewBox="0 0 12 10" aria-hidden="true">
                        <path d="M1 5l3.5 3.5L11 1" />
                      </svg>
                    )}
                  </li>
                ))}
              </motion.ul>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
}

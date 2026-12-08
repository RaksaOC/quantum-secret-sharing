import type { ReactNode } from "react";
import ui from "@/components/ui/base/primitives/primitives.module.css";
import { cx } from "@/lib/cx";
import styles from "./StepNav.module.css";
import { Icon } from "@/components/ui/base/Icon";

export function StepNav({
  onBack,
  next,
  nextLabel,
  disabled,
  extra,
}: {
  onBack?: () => void;
  next?: () => void;
  nextLabel?: string;
  disabled?: boolean;
  extra?: ReactNode;
}) {
  return (
    <div className={styles.nav}>
      {onBack ? (
        <button className={cx(ui.btn, ui.ghost)} onClick={onBack}>
          Back
        </button>
      ) : (
        <span />
      )}
      <div className={styles.right}>
        {extra}
        {next && (
          <button className={cx(ui.btn, ui.primary)} onClick={next} disabled={disabled}>
            {nextLabel ?? "Continue"}
            <Icon name="arrow-right" size={15} />
          </button>
        )}
      </div>
    </div>
  );
}

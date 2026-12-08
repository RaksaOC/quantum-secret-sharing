// AI-assisted (Claude): icons as CSS masks over the SVG files in public/icons.

import { cx } from "@/lib/cx";
import styles from "./Icon.module.css";

export type IconName =
  | "alert"
  | "arrow-long"
  | "arrow-right"
  | "brand"
  | "check"
  | "check-bold"
  | "check-thin"
  | "chevron-down"
  | "close"
  | "file"
  | "flip"
  | "lock"
  | "lock-outline"
  | "lock-solid"
  | "play"
  | "zap";

interface Props {
  name: IconName;
  size?: number;
  width?: number;
  height?: number;
  className?: string;
}

export function Icon({ name, size, width, height, className }: Props) {
  const w = width ?? size;
  const h = height ?? size;
  return (
    <span className={cx(styles.icon, className)} style={{ width: w, height: h }} aria-hidden="true">
      <span className={styles.glyph} style={{ "--icon": `url(/icons/${name}.svg)` } as React.CSSProperties} />
    </span>
  );
}

type P = { size?: number; className?: string };
export const CheckIcon = ({ size = 16, className }: P) => <Icon name="check" size={size} className={className} />;
export const AlertIcon = ({ size = 16, className }: P) => <Icon name="alert" size={size} className={className} />;
export const LockIcon = ({ size = 16, className }: P) => <Icon name="lock" size={size} className={className} />;

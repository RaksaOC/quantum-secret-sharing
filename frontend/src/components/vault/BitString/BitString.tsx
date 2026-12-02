import styles from "./BitString.module.css";

/** A bit string in groups of 8. Ones take `color`, zeros stay dim. */
export function BitString({ bits, color, max = bits.length, label }: { bits: number[]; color?: string; max?: number; label?: string }) {
  const shown = bits.slice(0, max);
  const groups = Array.from({ length: Math.ceil(shown.length / 8) }, (_, i) => shown.slice(i * 8, i * 8 + 8));
  return (
    <code className={styles.bits} aria-label={label ?? `${bits.length} bits`} style={color ? ({ "--one": color } as React.CSSProperties) : undefined}>
      {groups.map((g, i) => (
        <span key={i} aria-hidden="true">
          {g.map((b, j) => (
            <i key={j} className={b ? styles.one : undefined}>
              {b}
            </i>
          ))}
        </span>
      ))}
      {bits.length > max && <em aria-hidden="true">+{bits.length - max} bits</em>}
    </code>
  );
}

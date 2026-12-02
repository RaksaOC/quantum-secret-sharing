import styles from "./GhzMath.module.css";

/**
 * The GHZ state as real math, in the browser's own MathML (no library):
 *   \frac{1}{\sqrt{2}} \left( |0\cdots0\rangle + |1\cdots1\rangle \right)
 * Only the qubit count goes into the markup, so it is safe to inject.
 */
export function GhzMath({ n, className }: { n: number; className?: string }) {
  const q = Math.max(1, Math.min(32, Math.floor(n)));
  const ket = (b: string) => `<mrow><mo stretchy="false">|</mo><mn>${b.repeat(q)}</mn><mo stretchy="false">⟩</mo></mrow>`;
  const mathml =
    `<math display="inline"><mrow><mfrac><mn>1</mn><msqrt><mn>2</mn></msqrt></mfrac>` +
    `<mo>(</mo>${ket("0")}<mo>+</mo>${ket("1")}<mo>)</mo></mrow></math>`;
  return (
    <span
      className={`${styles.math} ${className ?? ""}`}
      role="math"
      aria-label={`one over root two, times ket ${"0".repeat(q)} plus ket ${"1".repeat(q)}`}
      dangerouslySetInnerHTML={{ __html: mathml }}
    />
  );
}

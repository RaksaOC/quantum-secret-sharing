import styles from "./MathML.module.css";

/**
 * Typeset math with the browser's own MathML (no library). `markup` is the inside of <math>;
 * build it only from numbers and fixed text, never from user input.
 */
export function MathML({ markup, label, className }: { markup: string; label: string; className?: string }) {
  return <span className={`${styles.math} ${className ?? ""}`} role="math" aria-label={label} dangerouslySetInnerHTML={{ __html: `<math>${markup}</math>` }} />;
}

/** \text{...} */
export const mtext = (s: string) => `<mtext>${s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!)}</mtext>`;
export const frac = (a: string, b: string) => `<mfrac>${a}${b}</mfrac>`;
export const mn = (x: number | string) => `<mn>${x}</mn>`;
export const mo = (s: string) => `<mo>${s.replace("<", "&lt;").replace(">", "&gt;")}</mo>`;
export const mi = (s: string) => `<mi>${s}</mi>`;
export const msub = (base: string, sub: string) => `<msub>${base}${sub}</msub>`;
/** Colour part of a formula. Only plain colour values (hex, rgb(), hsl(), var(--x)) are accepted. */
export const colored = (inner: string, color: string) =>
  /^[#a-z0-9(),.%\s-]+$/i.test(color) ? `<mrow style="color:${color}">${inner}</mrow>` : inner;

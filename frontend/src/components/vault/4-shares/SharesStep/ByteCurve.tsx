"use client";

import { MathML, colored, mi, mn, mo, msub } from "@/components/ui/math/MathML";
import { gfEval, gfInterpolate } from "@/domain/gf256";
import type { Holder, Share } from "@/domain/vault";
import { holderColor } from "@/components/vault/shared/HolderAvatar";
import styles from "./SharesStep.module.css";

const msup = (base: string, power: string) => `<msup>${base}${power}</msup>`;
const xTo = (i: number) => (i === 1 ? mi("x") : msup(mi("x"), mn(i)));

export function ByteCurve({ k0, k, shares, holders }: { k0: number; k: number; shares: Share[]; holders: Holder[] }) {
  const points = holders.map((h) => shares.find((s) => s.holderId === h.id)).filter((s): s is Share => !!s).map((s) => ({ x: s.x, y: s.bytes[0] }));
  if (points.length < k || k < 2) return null;
  const coeffs = gfInterpolate(points.slice(0, k));
  const fits = coeffs[0] === k0 && points.every((p) => gfEval(coeffs, p.x) === p.y);
  if (!fits) return null;

  const terms = coeffs.map((_, i) => (i === 0 ? msub(mi("K"), mn(0)) : `${msub(mi("a"), mn(i))}${mo("·")}${xTo(i)}`));
  const values = coeffs.map((c, i) => (i === 0 ? mn(c) : `${mn(c)}${mo("·")}${xTo(i)}`));
  const curve = `${mi("f")}${mo("(")}${mi("x")}${mo(")")}${mo("=")}`;

  return (
    <section className={styles.byte}>
      <header className={styles.byteHead}>
        <span className={styles.label}>The first byte of K, up close</span>
        <span className={styles.byteNote}>GF(2⁸): ⊕ is XOR, · is the AES field&apos;s multiply, every value is a byte 0–255</span>
      </header>
      <dl className={styles.coeffs}>
        <div>
          <dt>
            <MathML label="K 0" markup={msub(mi("K"), mn(0))} />
          </dt>
          <dd>{k0}</dd>
          <small>first 8 bits of K</small>
        </div>
        {coeffs.slice(1).map((c, i) => (
          <div key={i}>
            <dt>
              <MathML label={`a ${i + 1}`} markup={msub(mi("a"), mn(i + 1))} />
            </dt>
            <dd>{c}</dd>
            <small>random, from the QRNG</small>
          </div>
        ))}
      </dl>
      <div className={styles.curve}>
        <MathML className={styles.curveMath} label="f of x, symbolically" markup={curve + terms.join(mo("⊕"))} />
        <MathML className={styles.curveMath} label="f of x, with this run's numbers" markup={curve + values.join(mo("⊕"))} />
      </div>
      <ul className={styles.points}>
        {holders.map((h, i) => {
          const p = points[i];
          if (!p) return null;
          const color = holderColor(holders, h.id);
          return (
            <li key={h.id}>
              <MathML
                label={`y ${i + 1} equals f of ${p.x} equals ${p.y}`}
                markup={`${colored(msub(mi("y"), mn(i + 1)), color)}${mo("=")}${mi("f")}${mo("(")}${mn(p.x)}${mo(")")}${mo("=")}${mn(p.y)}`}
              />
              <small>{h.name}&apos;s first byte</small>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

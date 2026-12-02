"use client";

import { motion } from "motion/react";
import { MathML, colored, mi, mn, mo, msub } from "@/components/ui/MathML";
import type { KeyMaterial } from "@/domain/keyMaterial";
import type { Holder } from "@/domain/vault";
import { cx } from "@/lib/cx";
import { BitString } from "../BitString";
import { holderColor } from "../HolderAvatar";
import styles from "./KeyFlow.module.css";

const SHOW = 48; // bits per row on screen; rows line up so the XOR reads column by column
const INK = "var(--ink)";
const SUBS = "₁₂₃₄₅₆₇₈₉";

interface Row {
  id: string;
  math: string;
  bits: number[];
  note: string;
  color: string;
  tone?: "key" | "public";
  /** a line above with this label: the row is made from the rows above it */
  sum?: string;
  good?: boolean;
}

/**
 * How the rounds lock K into shares, with this run's real bits, in three stages (step 4.1 – 4.3):
 * 0  rᵢ from the key rounds, and R = d ⊕ p (the same as r₁ ⊕ … ⊕ rₙ)
 * 1  M = K ⊕ R, the public mask
 * 2  S₁ = M ⊕ r₁, Sᵢ = rᵢ, and the shares XOR back to K
 */
export function KeyFlow({ km, holders, stage }: { km: KeyMaterial; holders: Holder[]; stage: 0 | 1 | 2 }) {
  const color = (i: number) => holderColor(holders, holders[i].id);
  const r = (i: number) => colored(msub(mi("r"), mn(i + 1)), color(i));
  const S = (i: number) => colored(msub(mi("S"), mn(i + 1)), color(i));
  const back = km.S.reduce((acc, x) => acc.map((b, j) => b ^ x[j]));
  const ok = back.every((b, j) => b === km.K[j]);
  const rList = holders.map((_, i) => `r${SUBS[i] ?? i + 1}`).join(" ⊕ ");

  const rows: Row[] =
    stage === 0
      ? [
          ...holders.map((h, i): Row => ({ id: `r${i}`, math: r(i), bits: km.r[i], note: `${h.name}'s results in the key rounds`, color: color(i) })),
          { id: "R", math: mi("R") + mo("=") + mi("d") + mo("⊕") + mi("p"), bits: km.R, note: "the vault's bit, XOR the round's rule", color: INK, sum: `= ${rList}` },
        ]
      : stage === 1
        ? [
            { id: "K", math: mi("K"), bits: km.K, note: "the key that locked the PDF (step 2)", color: INK, tone: "key" },
            { id: "R", math: mi("R"), bits: km.R, note: "from the rounds (4.1)", color: INK },
            { id: "M", math: mi("M") + mo("=") + mi("K") + mo("⊕") + mi("R"), bits: km.M, note: "the mask, safe to publish", color: INK, tone: "public", sum: "K ⊕ R" },
          ]
        : [
            { id: "M", math: mi("M"), bits: km.M, note: "the public mask (4.2)", color: INK, tone: "public" },
            ...holders.map(
              (h, i): Row => ({
                id: `S${i}`,
                math: i === 0 ? S(0) + mo("=") + mi("M") + mo("⊕") + r(0) : S(i) + mo("=") + r(i),
                bits: km.S[i],
                note: i === 0 ? `${h.name}'s bits with the mask folded in` : `${h.name}'s bits, as they are`,
                color: color(i),
              }),
            ),
            { id: "back", math: holders.map((_, i) => S(i)).join(mo("⊕")), bits: back, note: ok ? `= K, all ${km.K.length} bits` : "≠ K", color: INK, sum: "XOR of the shares", good: ok },
          ];

  return (
    <section className={styles.card}>
      <header className={styles.head}>
        <span className={styles.label}>{["R from the rounds", "The mask M", "The shares"][stage]} · this run&apos;s bits</span>
        <span className={styles.hint}>
          first {SHOW} of {km.K.length} bits · ⊕ is XOR, column by column
        </span>
      </header>
      <div className={styles.rows}>
        {rows.map((row, i) => (
          <motion.div
            key={`${stage}-${row.id}`}
            className={cx(styles.row, row.tone && styles[row.tone], row.sum && styles.sum, row.good && styles.good)}
            data-sum={row.sum}
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: (row.sum ? 0.4 : 0) + 0.12 * i }}
          >
            <MathML className={styles.math} markup={row.math} label={row.id} />
            <BitString bits={row.bits} max={SHOW} color={row.color} />
            <span className={styles.note}>{row.note}</span>
          </motion.div>
        ))}
      </div>
    </section>
  );
}

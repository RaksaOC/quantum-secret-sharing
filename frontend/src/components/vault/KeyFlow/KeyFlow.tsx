"use client";

import { motion } from "motion/react";
import { Align, type AlignRow } from "@/components/ui/Align";
import { MathML, colored, mi, mn, mo, msub } from "@/components/ui/MathML";
import type { KeyMaterial } from "@/domain/keyMaterial";
import type { Holder } from "@/domain/vault";
import { cx } from "@/lib/cx";
import { BitString, PickLine, ShowAll, usePick, useShowAll } from "../BitString";
import { holderColor } from "../HolderAvatar";
import styles from "./KeyFlow.module.css";

const SHOW = 48; // bits per row at first; rows line up so the XOR reads column by column
const INK = "var(--ink)";
const SUBS = "₁₂₃₄₅₆₇₈₉";

/** One stage's algebra: a one-line caption over aligned rows, with optional rows above it. */
interface Derivation {
  lead?: AlignRow[];
  caption: string;
  rows: AlignRow[];
}

interface Row {
  id: string;
  math: string;
  bits: number[];
  note: string;
  color: string;
  tone?: "key" | "public";
  /** a line above with this label: the row is made from the rows above it */
  sum?: string;
  /** what the row is in the XOR when a column is picked: a term, or the result */
  xor?: "term" | "result";
  /** short name in the picked-column line */
  short: string;
  good?: boolean;
}

/**
 * How the rounds lock K into shares, with this run's real bits, in three stages (step 4.1 – 4.3).
 * Each stage first shows the algebra step by step, then the bits:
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
          ...holders.map((h, i): Row => ({ id: `r${i}`, short: `r${SUBS[i]}`, xor: "term", math: r(i), bits: km.r[i], note: `${h.name}'s results in the key rounds`, color: color(i) })),
          { id: "R", short: "R", xor: "result", math: mi("R") + mo("=") + mi("d") + mo("⊕") + mi("p"), bits: km.R, note: "the vault's bit, XOR the round's rule", color: INK, sum: `= ${rList}` },
        ]
      : stage === 1
        ? [
            { id: "K", short: "K", xor: "term", math: mi("K"), bits: km.K, note: "the key that locked the PDF (step 2)", color: INK, tone: "key" },
            { id: "R", short: "R", xor: "term", math: mi("R"), bits: km.R, note: "from the rounds (4.1)", color: INK },
            { id: "M", short: "M", xor: "result", math: mi("M") + mo("=") + mi("K") + mo("⊕") + mi("R"), bits: km.M, note: "the mask, safe to publish", color: INK, tone: "public", sum: "K ⊕ R" },
          ]
        : [
            { id: "M", short: "M", math: mi("M"), bits: km.M, note: "the public mask (4.2)", color: INK, tone: "public" },
            ...holders.map(
              (h, i): Row => ({
                id: `S${i}`,
                short: `S${SUBS[i]}`,
                xor: "term",
                math: i === 0 ? S(0) + mo("=") + mi("M") + mo("⊕") + r(0) : S(i) + mo("=") + r(i),
                bits: km.S[i],
                note: i === 0 ? `${h.name}'s bits with the mask folded in` : `${h.name}'s bits, as they are`,
                color: color(i),
              }),
            ),
            { id: "back", short: ok ? "K" : "⊕", xor: "result", math: holders.map((_, i) => S(i)).join(mo("⊕")), bits: back, note: ok ? `= K, all ${km.K.length} bits` : "≠ K", color: INK, sum: "XOR of the shares", good: ok },
          ];

  // Each stage opens with the algebra, aligned on = like an align* block: where R comes from (4.1),
  // how M is found from K and R (4.2), why S₁ carries M (4.3)
  const d = mi("d"), p = mi("p"), R = mi("R"), K = mi("K"), M = mi("M"), x = mo("⊕"), then = mo("⇒");
  const rs = holders.map((_, i) => r(i)).join(x);
  const rest = holders.slice(1).map((_, i) => x + r(i + 1)).join("");
  const derive = ([
    {
      caption: "Move d across the parity rule; what is left is R.",
      rows: [
        [d + x + rs, p],
        [then + d + x + p, rs],
        [then + R, d + x + p],
        ["", rs],
      ],
    },
    {
      lead: [
        [K, R, mo("≠")],
        [K, colored(mo("?"), "var(--accent)") + x + R],
      ],
      caption: "R is only measurement bits. Choose M so that M ⊕ R gives K.",
      rows: [
        [K, M + x + R],
        [then + M, K + x + R],
      ],
    },
    {
      caption: "The rᵢ alone give R, so one share also carries M.",
      rows: [
        [rs, R],
        [K, M + x + R],
        ["", mo("(") + M + x + r(0) + mo(")") + rest],
        [then + S(0), M + x + r(0)],
        ...holders.slice(1).map((_, i): [string, string] => [S(i + 1), r(i + 1)]),
      ],
    },
  ] satisfies Derivation[])[stage];
  const view = useShowAll(SHOW, km.K.length);
  const { pick, onPick, clear } = usePick();
  const terms = rows.filter((row) => row.xor === "term");
  const result = rows.find((row) => row.xor === "result")!;
  const at = (row: Row) => ({ label: row.short, bit: pick !== null ? row.bits[pick] : 0, color: row.color === INK ? undefined : row.color });

  return (
    <section className={cx(styles.card, view.all && styles.all)}>
      <Align lead={"lead" in derive ? derive.lead : undefined} caption={derive.caption} rows={derive.rows} />
      <header className={styles.head}>
        <span className={styles.label}>{["R from the rounds", "The mask M", "The shares"][stage]} · this run&apos;s bits</span>
        <ShowAll all={view.all} first={SHOW} total={km.K.length} onToggle={view.toggle} />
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
            <BitString bits={row.bits} max={view.max} color={row.color} pick={pick} onPick={onPick} />
            <span className={styles.note}>{row.note}</span>
          </motion.div>
        ))}
      </div>
      <PickLine pick={pick} round={pick !== null ? km.rounds[pick] : undefined} terms={terms.map(at)} result={at(result)} onClear={clear} />
    </section>
  );
}

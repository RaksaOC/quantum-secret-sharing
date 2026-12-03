"use client";

import { MathML, colored, mi, mn, msub } from "@/components/ui/MathML";
import type { Round } from "@/domain/protocol";
import type { Holder } from "@/domain/vault";
import { cx } from "@/lib/cx";
import { BitString, PickLine, usePick } from "../BitString";
import { HolderAvatar, holderColor } from "../HolderAvatar";
import styles from "./PersonBits.module.css";

const SUB = "₀₁₂₃₄₅₆₇₈₉";
const SHOW = 256; // bits per row; the rest count as "+n"

/** GHZ rounds kept so far, in order. Which become tests and which key bits is only picked after measuring (3.4). */
const keptRounds = (rounds: Round[], parties: number) => rounds.filter((r) => r.kept && r.parties.length === parties);

function Label({ holders, i }: { holders: Holder[]; i: number }) {
  if (i < 0)
    return (
      <>
        <span className={styles.vault}>V</span>
        <MathML className={styles.sym} label="R" markup={mi("R")} />
      </>
    );
  const h = holders[i];
  return (
    <>
      <HolderAvatar holder={h} color={holderColor(holders, h.id)} size={24} />
      <MathML className={styles.sym} label={`r${i + 1}`} markup={colored(msub(mi("r"), mn(i + 1)), holderColor(holders, h.id))} />
    </>
  );
}

/** 3.3: each person's bits from the kept rounds, growing as the rounds play. R is the vault's: d ⊕ p. */
export function BuiltBits({ rounds, holders }: { rounds: Round[]; holders: Holder[] }) {
  const key = keptRounds(rounds, holders.length + 1);
  const rows = [...holders.map((_, i) => i), -1];
  const { pick, onPick, clear } = usePick();
  const bitOf = (i: number, r: Round) => (i < 0 ? r.bits[0] ^ r.parity : r.bits[i + 1]);
  const at = pick !== null ? key[pick] : undefined;
  return (
    <section className={styles.card}>
      <header className={styles.head}>
        <span className={styles.label}>Bits from the kept rounds</span>
        <span className={styles.count}>
          <b>{key.length}</b> kept so far
        </span>
      </header>
      {rows.map((i) => (
        <div key={i} className={cx(styles.row, i < 0 && styles.sum)}>
          <Label holders={holders} i={i} />
          <BitString bits={key.map((r) => bitOf(i, r))} max={SHOW} color={i < 0 ? "var(--ink)" : holderColor(holders, holders[i].id)} pick={pick} onPick={onPick} />
        </div>
      ))}
      <PickLine
        pick={at ? pick : null}
        round={at?.index}
        terms={at ? holders.map((h, i) => ({ label: `r${SUB[i + 1]}`, bit: bitOf(i, at), color: holderColor(holders, h.id) })) : []}
        result={{ label: "R", bit: at ? bitOf(-1, at) : 0 }}
        onClear={clear}
      />
    </section>
  );
}

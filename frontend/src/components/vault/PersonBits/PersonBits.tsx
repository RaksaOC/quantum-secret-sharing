"use client";

import { MathML, colored, mi, mn, msub } from "@/components/ui/MathML";
import type { Round } from "@/domain/protocol";
import type { Holder } from "@/domain/vault";
import { cx } from "@/lib/cx";
import { BitString } from "../BitString";
import { HolderAvatar, holderColor } from "../HolderAvatar";
import styles from "./PersonBits.module.css";

/** GHZ key rounds (kept, not tested) among `rounds`, in order, at most `max`. */
const keyRounds = (rounds: Round[], parties: number, max: number) => rounds.filter((r) => r.kept && !r.check && r.parties.length === parties).slice(0, max);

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

/** 3.3: each person's key bits, growing as the rounds play. R is the vault's: d ⊕ p. */
export function BuiltBits({ rounds, holders, target }: { rounds: Round[]; holders: Holder[]; target: number }) {
  const key = keyRounds(rounds, holders.length + 1, target);
  const rows = [...holders.map((_, i) => i), -1];
  return (
    <section className={styles.card}>
      <header className={styles.head}>
        <span className={styles.label}>Bits built up so far</span>
        <span className={styles.count}>
          <b>{key.length}</b> / {target} key bits
          <i className={styles.meter}>
            <i style={{ width: `${(key.length / target) * 100}%` }} />
          </i>
        </span>
      </header>
      {rows.map((i) => (
        <div key={i} className={cx(styles.row, i < 0 && styles.sum)}>
          <Label holders={holders} i={i} />
          <BitString bits={key.map((r) => (i < 0 ? r.bits[0] ^ r.parity : r.bits[i + 1]))} color={i < 0 ? "var(--ink)" : holderColor(holders, holders[i].id)} />
        </div>
      ))}
    </section>
  );
}

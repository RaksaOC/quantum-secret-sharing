"use client";

import { MathML, colored, mi, mn, msub } from "@/components/ui/MathML";
import type { Round } from "@/domain/protocol";
import type { Holder } from "@/domain/vault";
import { BitString, PickLine, ShowAll, usePick, useShowAll } from "../BitString";
import { HolderAvatar, holderColor } from "../HolderAvatar";
import styles from "./PersonBits.module.css";

const SUB = "₀₁₂₃₄₅₆₇₈₉";
const SHOW = 48; // bits per row until Show all; the rest count as "+n"

/** GHZ rounds kept so far, in order. Which become tests and which key bits is only picked after measuring (3.4). */
const keptRounds = (rounds: Round[], parties: number) => rounds.filter((r) => r.kept && r.parties.length === parties);

function Label({ holders, i }: { holders: Holder[]; i: number }) {
  if (i < 0)
    return (
      <>
        <span className={styles.vault}>V</span>
        <MathML className={styles.sym} label="d" markup={mi("d")} />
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

/**
 * 3.3: everyone's bits from the kept rounds, growing as the rounds play: the vault's own results d, then each
 * holder's rᵢ. R comes later (4.1). A picked column shows the parity rule, d ⊕ r₁ ⊕ … ⊕ rₙ = p.
 */
export function BuiltBits({ rounds, holders }: { rounds: Round[]; holders: Holder[] }) {
  const key = keptRounds(rounds, holders.length + 1);
  const rows = [-1, ...holders.map((_, i) => i)];
  const { pick, onPick, clear } = usePick();
  const view = useShowAll(SHOW, key.length);
  const bitOf = (i: number, r: Round) => (i < 0 ? r.bits[0] : r.bits[i + 1]);
  const at = pick !== null ? key[pick] : undefined;
  return (
    <section className={styles.card}>
      <header className={styles.head}>
        <span className={styles.label}>Bits from the kept rounds</span>
        <span className={styles.count}>
          <b>{key.length}</b> kept so far
          {key.length > SHOW && <ShowAll all={view.all} first={SHOW} total={key.length} onToggle={view.toggle} />}
        </span>
      </header>
      {rows.map((i) => (
        <div key={i} className={styles.row}>
          <Label holders={holders} i={i} />
          <BitString bits={key.map((r) => bitOf(i, r))} max={view.max} color={i < 0 ? "var(--ink)" : holderColor(holders, holders[i].id)} pick={pick} onPick={onPick} />
        </div>
      ))}
      <PickLine
        pick={at ? pick : null}
        round={at?.index}
        terms={at ? [{ label: "d", bit: bitOf(-1, at) }, ...holders.map((h, i) => ({ label: `r${SUB[i + 1]}`, bit: bitOf(i, at), color: holderColor(holders, h.id) }))] : []}
        // a broken round (spy or noise) does not obey the rule: show its real XOR, and what p says
        result={at && at.broken ? { label: `XOR, but p = ${at.parity}`, bit: at.parity ^ 1 } : { label: "p", bit: at ? at.parity : 0 }}
        onClear={clear}
      />
    </section>
  );
}

"use client";

import { MathML, colored, mi, mn, msub } from "@/components/ui/math/MathML";
import type { Round } from "@/domain/protocol";
import type { Holder } from "@/domain/vault";
import { BitString, ShowAll, useShowAll } from "@/components/vault/shared/BitString";
import { HolderAvatar, holderColor } from "@/components/vault/shared/HolderAvatar";
import styles from "./PersonBits.module.css";

const SUB = "₀₁₂₃₄₅₆₇₈₉";
const SHOW = 48;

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

export function BuiltBits({ rounds, holders }: { rounds: Round[]; holders: Holder[] }) {
  const key = keptRounds(rounds, holders.length + 1);
  const rows = [-1, ...holders.map((_, i) => i)];
  const view = useShowAll(SHOW, key.length);
  const bitOf = (i: number, r: Round) => (i < 0 ? r.bits[0] : r.bits[i + 1]);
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
          <BitString bits={key.map((r) => bitOf(i, r))} max={view.max} color={i < 0 ? "var(--ink)" : holderColor(holders, holders[i].id)} />
        </div>
      ))}
    </section>
  );
}

export function LinkBits({ rounds, holders }: { rounds: Round[]; holders: Holder[] }) {
  const links = holders.map((_, i) => rounds.filter((r) => r.kept && r.parties.length === 2 && r.parties[1] === i + 1));
  const most = Math.max(0, ...links.map((l) => l.length));
  const view = useShowAll(SHOW, most);
  return (
    <section className={styles.card}>
      <header className={styles.head}>
        <span className={styles.label}>Bits from the kept rounds, one link per holder</span>
        <span className={styles.count}>
          <b>{links.reduce((sum, l) => sum + l.length, 0)}</b> kept so far
          {most > SHOW && <ShowAll all={view.all} first={SHOW} total={most} onToggle={view.toggle} />}
        </span>
      </header>
      {holders.map((h, i) => (
        <LinkRows key={h.id} rounds={links[i]} holders={holders} i={i} max={view.max} />
      ))}
    </section>
  );
}

function LinkRows({ rounds, holders, i, max }: { rounds: Round[]; holders: Holder[]; i: number; max: number }) {
  const color = holderColor(holders, holders[i].id);
  return (
    <div className={styles.link}>
      <div className={styles.row}>
        <Label holders={holders} i={-1} />
        <BitString bits={rounds.map((r) => r.bits[0])} max={max} color="var(--ink)" />
      </div>
      <div className={styles.row}>
        <Label holders={holders} i={i} />
        <BitString bits={rounds.map((r) => r.bits[1])} max={max} color={color} />
      </div>
    </div>
  );
}

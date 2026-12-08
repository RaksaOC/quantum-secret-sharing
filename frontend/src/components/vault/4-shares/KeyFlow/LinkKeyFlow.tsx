"use client";

import { useState } from "react";
import { MathML, colored, mi, mn, mo, msub } from "@/components/ui/math/MathML";
import { linkKeyMaterial } from "@/domain/keyMaterial";
import type { Distribution } from "@/domain/protocol";
import type { Holder } from "@/domain/vault";
import { cx } from "@/lib/cx";
import { BitString, ShowAll, useShowAll } from "@/components/vault/shared/BitString";
import { HolderAvatar, holderColor } from "@/components/vault/shared/HolderAvatar";
import styles from "./KeyFlow.module.css";

const SHOW = 48;
const INK = "var(--ink)";
const SUBS = "₁₂₃₄₅₆₇₈₉";

export function LinkKeyFlow({ dist, holders }: { dist: Distribution; holders: Holder[] }) {
  const [who, setWho] = useState(0);
  const view = useShowAll(SHOW, 256);
  const keys = dist.linkKeys;
  const lk = keys?.[who] ? linkKeyMaterial(dist, who + 1) : null;
  if (!keys) return null;

  const h = holders[who];
  const color = holderColor(holders, h.id);
  const i = mn(who + 1);
  const q = colored(msub(mi("q"), i), color);
  const s = (name: string) => msub(mi(name), i);
  const n = SUBS[who] ?? who + 1;
  const diff = lk ? lk.vault.map((b, j) => b ^ lk.r[j]) : [];
  const off = diff.filter(Boolean).length;
  const ok = lk !== null && off === 0;

  const rows = lk
    ? [
        { id: "d", math: mi("d"), bits: lk.d, note: `the vault's results on ${h.name}'s link`, color: INK },
        { id: "vault", math: q + mo("=") + mi("d") + mo("⊕") + mi("p"), bits: lk.vault, note: "the vault's copy: its results XOR the rule", color, tone: "key", sum: "the vault works out" },
        { id: "r", math: q + mo("=") + colored(s("r"), color), bits: lk.r, note: `${h.name}'s copy: their own results, as measured`, color, tone: "key" },
        {
          id: "same",
          math: mo("(") + mi("d") + mo("⊕") + mi("p") + mo(")") + mo("⊕") + colored(s("r"), color),
          bits: diff,
          note: ok ? `all 0: both ends hold the same q${n}, and nothing was sent` : `${off} bit${off === 1 ? "" : "s"} differ: noise or a spy broke a key round`,
          color: INK,
          sum: "check",
          good: ok,
        },
      ]
    : [];

  return (
    <section className={cx(styles.card, view.all && styles.all)}>
      <header className={styles.head}>
        <span className={styles.label}>Link keys q, this run&apos;s bits</span>
        <ShowAll all={view.all} first={SHOW} total={256} onToggle={view.toggle} />
      </header>
      <div className={styles.tabs} role="group" aria-label="Whose link">
        {holders.map((x, j) => (
          <button
            key={x.id}
            type="button"
            className={cx(styles.tab, j === who && styles.tabOn)}
            aria-pressed={j === who}
            onClick={() => setWho(j)}
          >
            <HolderAvatar holder={x} color={holderColor(holders, x.id)} size={20} />
            {x.name}
          </button>
        ))}
      </div>
      {lk ? (
        <>
          <div className={styles.rows}>
            {rows.map((row, k) => (
              <div
                key={`${who}-${row.id}`}
                className={cx(styles.row, row.tone && styles[row.tone], row.sum && styles.sum, row.good && styles.good)}
                data-sum={row.sum}
              >
                <MathML className={styles.math} markup={row.math} label={row.id} />
                <BitString bits={row.bits} max={view.max} color={row.color} />
                <span className={styles.note}>{row.note}</span>
              </div>
            ))}
          </div>
        </>
      ) : (
        <p className={styles.note}>{h.name}&apos;s link has too few key rounds to show.</p>
      )}
    </section>
  );
}

"use client";

import { motion } from "motion/react";
import { useState } from "react";
import { MathML, colored, mi, mn, mo, msub } from "@/components/ui/MathML";
import { linkKeyMaterial } from "@/domain/keyMaterial";
import type { Distribution } from "@/domain/protocol";
import type { Holder } from "@/domain/vault";
import { cx } from "@/lib/cx";
import { BitString, PickLine, ShowAll, usePick, useShowAll } from "../BitString";
import { HolderAvatar, holderColor } from "../HolderAvatar";
import styles from "./KeyFlow.module.css";

const SHOW = 48;
const INK = "var(--ink)";
const SUBS = "₁₂₃₄₅₆₇₈₉";

/**
 * Any-k, step 4.1: where each holder's link key q comes from, with this run's real bits.
 * The vault draws q from the QRNG and sends it over that holder's link the way all-N sends K:
 * R = d ⊕ p from the link's key rounds, M = q ⊕ R in public, and the holder takes q = M ⊕ r.
 */
export function LinkKeyFlow({ dist, holders }: { dist: Distribution; holders: Holder[] }) {
  const [who, setWho] = useState(0);
  const view = useShowAll(SHOW, 256);
  const { pick, onPick, clear } = usePick();
  const keys = dist.linkKeys;
  const lk = keys?.[who] ? linkKeyMaterial(dist, who + 1, keys[who]) : null;
  if (!keys) return null;

  const h = holders[who];
  const color = holderColor(holders, h.id);
  const i = mn(who + 1);
  const q = colored(msub(mi("q"), i), color);
  const s = (name: string) => msub(mi(name), i);
  const n = SUBS[who] ?? who + 1;
  const ok = lk ? lk.got.every((b, j) => b === lk.q[j]) : false;

  const rows = lk
    ? [
        { id: "q", math: q, bits: lk.q, note: "drawn by the vault from the QRNG", color, tone: "key" },
        { id: "R", math: s("R") + mo("=") + mi("d") + mo("⊕") + mi("p"), bits: lk.R, note: `the vault's results on ${h.name}'s link, XOR the rule`, color: INK },
        { id: "M", math: s("M") + mo("=") + q + mo("⊕") + s("R"), bits: lk.M, note: "the mask, safe to publish", color: INK, tone: "public", sum: `q${n} ⊕ R${n}` },
        { id: "r", math: colored(s("r"), color), bits: lk.r, note: `${h.name}'s results on the link`, color },
        {
          id: "got",
          math: s("M") + mo("⊕") + colored(s("r"), color),
          bits: lk.got,
          note: ok ? `= q${n}: ${h.name} now holds it` : `≠ q${n}: the two ends disagree`,
          color,
          sum: `${h.name} works out`,
          good: ok,
        },
      ]
    : [];

  return (
    <section className={cx(styles.card, view.all && styles.all)}>
      <header className={styles.head}>
        <span className={styles.label}>Link keys q · this run&apos;s bits</span>
        <ShowAll all={view.all} first={SHOW} total={256} onToggle={view.toggle} />
      </header>
      <div className={styles.tabs} role="group" aria-label="Whose link">
        {holders.map((x, j) => (
          <button
            key={x.id}
            type="button"
            className={cx(styles.tab, j === who && styles.tabOn)}
            aria-pressed={j === who}
            onClick={() => {
              setWho(j);
              clear();
            }}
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
              <motion.div
                key={`${who}-${row.id}`}
                className={cx(styles.row, row.tone && styles[row.tone], row.sum && styles.sum, row.good && styles.good)}
                data-sum={row.sum}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: (row.sum ? 0.3 : 0) + 0.1 * k }}
              >
                <MathML className={styles.math} markup={row.math} label={row.id} />
                <BitString bits={row.bits} max={view.max} color={row.color} pick={pick} onPick={onPick} />
                <span className={styles.note}>{row.note}</span>
              </motion.div>
            ))}
          </div>
          <PickLine
            pick={pick}
            round={pick !== null ? lk.rounds[pick] : undefined}
            terms={[
              { label: `M${n}`, bit: pick !== null ? lk.M[pick] : 0 },
              { label: `r${n}`, bit: pick !== null ? lk.r[pick] : 0, color },
            ]}
            result={{ label: `q${n}`, bit: pick !== null ? lk.got[pick] : 0, color }}
            onClear={clear}
          />
        </>
      ) : (
        <p className={styles.note}>{h.name}&apos;s link has too few key rounds to show.</p>
      )}
    </section>
  );
}

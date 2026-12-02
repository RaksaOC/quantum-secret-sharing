"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { MathML, colored, mi, mn, msub } from "@/components/ui/MathML";
import ui from "@/components/ui/primitives/primitives.module.css";
import { toBits } from "@/domain/keyMaterial";
import type { Vault } from "@/hooks/useVault";
import { cx } from "@/lib/cx";
import { HolderAvatar, holderColor } from "../HolderAvatar";
import styles from "./ReconstructStep.module.css";

const SHOW = 48; // bits per row
const ARRIVE = 0.9; // s for the shares to fly in
const SWEEP = 1.8; // s for the scan across the columns

type Phase = "idle" | "arrive" | "sweep" | "done";

/** Step 5 (classical): the participants who turn up combine their shares to rebuild K, column by column. */
export function ReconstructStep({ vault }: { vault: Vault }) {
  const { cfg, vkey, present, result } = vault;
  const [phase, setPhase] = useState<Phase>(result ? "done" : "idle");
  const [col, setCol] = useState(result ? SHOW : 0); // columns combined so far
  const raf = useRef(0);

  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  // Changing who is present clears the result: back to idle.
  useEffect(() => {
    if (!result && phase === "done") {
      setPhase("idle");
      setCol(0);
    }
  }, [result, phase]);

  if (!vkey) return null;
  const need = cfg.rule === "all" ? cfg.holders.length : cfg.k;
  const all = cfg.rule === "all";
  const holders = cfg.holders.filter((h) => present.includes(h.id));
  const busy = phase === "arrive" || phase === "sweep";

  const go = async () => {
    cancelAnimationFrame(raf.current);
    setCol(0);
    setPhase("arrive");
    const wait = new Promise((r) => setTimeout(r, ARRIVE * 1000));
    const ok = await vault.combine();
    await wait;
    if (!ok) return setPhase("idle");
    setPhase("sweep");
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / (SWEEP * 1000));
      setCol(Math.floor(p * SHOW));
      if (p < 1) raf.current = requestAnimationFrame(tick);
      else setPhase("done");
    };
    raf.current = requestAnimationFrame(tick);
  };

  const K = toBits(vkey.key).slice(0, SHOW);
  const Kp = result ? toBits(result.combined).slice(0, SHOW) : null;
  const scan = phase === "sweep" ? col : -1;

  return (
    <div className={styles.wrap}>
      <section className={styles.card}>
        <div className={styles.people}>
          {cfg.holders.map((h) => {
            const on = present.includes(h.id);
            return (
              <button key={h.id} type="button" className={cx(styles.person, on && styles.on)} onClick={() => vault.togglePresent(h.id)} aria-pressed={on} disabled={busy}>
                <HolderAvatar holder={h} color={holderColor(cfg.holders, h.id)} size={30} />
                <span>
                  <b>{h.name}</b>
                  <i>{on ? "brings their share" : "not here"}</i>
                </span>
              </button>
            );
          })}
        </div>
        <button className={cx(ui.btn, ui.primary, styles.go)} onClick={go} disabled={busy || present.length === 0}>
          {busy ? (all ? "XOR-ing, column by column…" : "Fitting the curve…") : `Combine ${present.length} of ${need} shares`}
        </button>

        <AnimatePresence>
          {phase !== "idle" && (
            <motion.div className={styles.combine} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
              {holders.map((h, i) => {
                const share = vault.shares?.find((s) => s.holderId === h.id);
                const idx = cfg.holders.indexOf(h);
                const color = holderColor(cfg.holders, h.id);
                return (
                  <motion.div
                    key={h.id}
                    className={styles.row}
                    initial={{ opacity: 0, x: (i - (holders.length - 1) / 2) * 80, y: -40, scale: 0.9 }}
                    animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
                    transition={{ delay: i * 0.18, type: "spring", stiffness: 160, damping: 18 }}
                  >
                    <span className={styles.op}>{i > 0 ? (all ? "⊕" : "+") : ""}</span>
                    <MathML className={styles.sym} label={`S${idx + 1}`} markup={colored(msub(mi("S"), mn(idx + 1)), color)} />
                    {share && <Bits bits={toBits(share.bytes).slice(0, SHOW)} color={color} scan={scan} />}
                  </motion.div>
                );
              })}

              {phase !== "arrive" && Kp && (
                <div className={cx(styles.row, styles.sum)}>
                  <span className={styles.op}>=</span>
                  <MathML className={styles.sym} label="rebuilt key" markup={mi("K") + "<mo>′</mo>"} />
                  <Bits bits={Kp} color="var(--ink)" shown={phase === "done" ? SHOW : col} scan={scan} pop diff={phase === "done" ? K : undefined} />
                </div>
              )}

              {phase === "done" && result && Kp && (
                <>
                  <motion.div className={styles.row} initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
                    <span className={styles.op} />
                    <MathML className={styles.sym} label="K" markup={mi("K")} />
                    <Bits bits={K} color="var(--ink)" diff={Kp} />
                  </motion.div>
                  <motion.p
                    className={cx(styles.verdict, result.ok ? styles.good : styles.bad)}
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 0.25, type: "spring", stiffness: 220, damping: 18 }}
                  >
                    <b>{result.ok ? "K′ = K · key rebuilt" : "K′ ≠ K · cannot rebuild the key"}</b>
                    <span>
                      {result.ok
                        ? `${result.have} shares give back exactly K, so it can decrypt the PDF.`
                        : all
                          ? `Only ${result.have} of ${result.need} shares: the XOR is just another random-looking key, so the PDF stays locked.`
                          : `Only ${result.have} of the ${result.need} points needed: they fit every possible curve, so they say nothing about K.`}
                    </span>
                  </motion.p>
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </section>
    </div>
  );
}

/**
 * One row of bits in fixed columns. `scan` lights the column being combined, `shown` hides bits not combined yet,
 * `pop` springs each new bit in, and `diff` marks the bits that differ from another row.
 */
function Bits({ bits, color, scan = -1, shown = bits.length, pop, diff }: { bits: number[]; color: string; scan?: number; shown?: number; pop?: boolean; diff?: number[] }) {
  return (
    <code className={styles.bits} style={{ "--one": color } as React.CSSProperties}>
      {bits.map((b, j) => {
        const cls = cx(styles.bit, b === 1 && styles.one, j === scan && styles.scan, j % 8 === 7 && styles.gap, diff && diff[j] !== b && styles.diff);
        if (j >= shown)
          return (
            <i key={j} className={cx(styles.bit, styles.empty, j % 8 === 7 && styles.gap)}>
              ·
            </i>
          );
        return pop ? (
          <motion.i key={j} className={cls} initial={{ opacity: 0, y: -6, scale: 1.6 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.25 }}>
            {b}
          </motion.i>
        ) : (
          <i key={j} className={cls}>
            {b}
          </i>
        );
      })}
      <em>+{256 - bits.length} bits</em>
    </code>
  );
}

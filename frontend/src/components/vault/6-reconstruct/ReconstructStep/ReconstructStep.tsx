"use client";

import { useEffect, useRef, useState } from "react";
import { MathML, colored, mi, mn, msub } from "@/components/ui/math/MathML";
import ui from "@/components/ui/base/primitives/primitives.module.css";
import { toBits } from "@/domain/keyMaterial";
import type { Vault } from "@/hooks/useVault";
import { cx } from "@/lib/cx";
import { ShowAll } from "@/components/vault/shared/BitString";
import { HolderAvatar, holderColor } from "@/components/vault/shared/HolderAvatar";
import styles from "./ReconstructStep.module.css";

const SHOW = 48;
const SWEEP = 1.8;

type Phase = "idle" | "arrive" | "sweep" | "done";

export function ReconstructStep({ vault }: { vault: Vault }) {
  const { cfg, vkey, present, result } = vault;
  const [phase, setPhase] = useState<Phase>(result ? "done" : "idle");
  const [col, setCol] = useState(result ? SHOW : 0);
  const raf = useRef(0);
  const [full, setFull] = useState(false);

  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  useEffect(() => {
    if (!result && phase === "done") {
      setPhase("idle");
      setCol(0);
      setFull(false);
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
    const ok = await vault.combine();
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

  const done = phase === "done";
  const n = done && full ? 256 : SHOW;
  const K = toBits(vkey.key).slice(0, n);
  const Kp = result ? toBits(result.combined).slice(0, n) : null;
  const scan = phase === "sweep" ? col : -1;
  const shareBits = (id: string) => toBits(vault.shares?.find((s) => s.holderId === id)?.bytes ?? []);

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
          {busy
            ? all
              ? "XOR-ing, column by column…"
              : "Fitting the curve…"
            : all
              ? `Combine ${present.length} of ${need} shares`
              : `Combine ${present.length} shares (${need} needed)`}
        </button>

        {phase !== "idle" && (
          <div className={styles.combine}>
            {done && (
              <div className={styles.combineHead}>
                <ShowAll all={full} first={SHOW} total={256} onToggle={() => setFull((f) => !f)} />
              </div>
            )}
            {holders.map((h, i) => {
              const share = vault.shares?.find((s) => s.holderId === h.id);
              const idx = cfg.holders.indexOf(h);
              const color = holderColor(cfg.holders, h.id);
              const env = result?.envelopes.find((e) => e.holderId === h.id);
              return (
                <div key={h.id} className={styles.row}>
                  <span className={styles.op}>{i > 0 ? (all ? "⊕" : "+") : ""}</span>
                  <MathML className={styles.sym} label={`S${idx + 1}`} markup={colored(msub(mi("S"), mn(idx + 1)), color)} />
                  {share && <Bits bits={toBits(share.bytes).slice(0, n)} color={color} scan={scan} />}
                  {env && (
                    <span className={styles.env}>
                      arrived sealed to <MathML label="ek V" markup={msub(mi("ek"), mi("V"))} />
                      {!all && (
                        <>
                          {" "}
                          and <MathML label={`q ${idx + 1}`} markup={msub(mi("q"), mn(idx + 1))} />
                        </>
                      )}
                      : ct {env.ctBytes.toLocaleString("en-US")} B + share {env.sealedBytes} B,{" "}
                      {env.opened ? "opened with " : all ? "dk_V could not open it" : "dk_V and q could not open it"}
                      {env.opened && <MathML label="dk V" markup={msub(mi("dk"), mi("V"))} />}
                      {env.opened && !all && (
                        <>
                          {" "}
                          and the vault&apos;s <MathML label={`q ${idx + 1}`} markup={msub(mi("q"), mn(idx + 1))} />
                        </>
                      )}
                    </span>
                  )}
                </div>
              );
            })}

            {phase !== "arrive" && Kp && (
              <div className={cx(styles.row, styles.sum)}>
                <span className={styles.op}>=</span>
                <MathML className={styles.sym} label="rebuilt key" markup={mi("K") + "<mo>′</mo>"} />
                <Bits bits={Kp} color="var(--ink)" shown={done ? n : col} scan={scan} diff={done ? K : undefined} />
              </div>
            )}

            {phase === "done" && result && Kp && (
              <>
                <div className={styles.row}>
                  <span className={styles.op} />
                  <MathML className={styles.sym} label="K" markup={mi("K")} />
                  <Bits bits={K} color="var(--ink)" diff={Kp} />
                </div>
                <p
                  className={cx(styles.verdict, result.ok ? styles.good : styles.bad)}
                >
                  <b>{result.ok ? "K′ = K, key rebuilt" : "K′ ≠ K, cannot rebuild the key"}</b>
                  <span>
                    {result.ok
                      ? `${result.have} shares give back exactly K, so it can decrypt the PDF.`
                      : all
                        ? `Only ${result.have} of ${result.need} shares: the XOR is just another random-looking key, so the PDF stays locked.`
                        : `Only ${result.have} of the ${result.need} points needed: they fit every possible curve, so they say nothing about K.`}
                  </span>
                </p>
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

function Bits({
  bits,
  color,
  scan = -1,
  shown = bits.length,
  diff,
}: {
  bits: number[];
  color: string;
  scan?: number;
  shown?: number;
  diff?: number[];
}) {
  return (
    <code className={styles.bits} style={{ "--one": color } as React.CSSProperties}>
      {Array.from({ length: Math.ceil(bits.length / 8) }, (_, g) => (
        <span key={g} className={styles.byte}>
          {bits.slice(g * 8, g * 8 + 8).map((b, k) => {
            const j = g * 8 + k;
            const cls = cx(styles.bit, b === 1 && styles.one, j === scan && styles.scan, diff && diff[j] !== b && styles.diff);
            if (j >= shown)
              return (
                <i key={j} className={cx(styles.bit, styles.empty)}>
                  ·
                </i>
              );
            return (
              <i key={j} className={cls}>
                {b}
              </i>
            );
          })}
        </span>
      ))}
      {bits.length < 256 && <em>+{256 - bits.length}</em>}
    </code>
  );
}

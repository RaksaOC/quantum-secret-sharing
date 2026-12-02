"use client";

import { motion } from "motion/react";
import { MathML, colored, mi, mn, mo, msub } from "@/components/ui/MathML";
import { keyMaterial, matchesShares, toBits } from "@/domain/keyMaterial";
import type { Vault } from "@/hooks/useVault";
import { BitString } from "../BitString";
import { KeyFlow } from "../KeyFlow";
import { HolderAvatar, holderColor } from "../HolderAvatar";
import styles from "./SharesStep.module.css";

const sub = (n: number) => String(n).replace(/\d/g, (d) => "₀₁₂₃₄₅₆₇₈₉"[+d]);

/** Step 4: what each participant now holds, and how the shares fit together. */
export function SharesStep({ vault }: { vault: Vault }) {
  const { cfg, shares, vkey } = vault;
  if (!shares || !vkey) return null;
  const all = cfg.rule === "all";
  const km = all && vault.dist ? keyMaterial(vault.dist, cfg.holders.length, vkey.key) : null;
  const real = km && matchesShares(km, shares, cfg.holders.map((h) => h.id)) ? km : null;

  const stage = real ? (Math.min(vault.sub, 2) as 0 | 1 | 2) : 2;

  return (
    <div className={styles.wrap}>
      {real && <KeyFlow key={stage} km={real} holders={cfg.holders} stage={stage} />}
      {stage === 2 && (
      <>
      <div className={styles.eqRow}>
        <code className={styles.eq}>
          {all ? (
            <MathML
              className={styles.eqMath}
              label={`K equals ${cfg.holders.map((_, i) => `S${i + 1}`).join(" xor ")}`}
              markup={
                mi("K") +
                mo("=") +
                cfg.holders.map((h, i) => colored(msub(mi("S"), mn(i + 1)), holderColor(cfg.holders, h.id))).join(mo("⊕"))
              }
            />
          ) : (
            <>
              K = f(0) from any {cfg.k} of{" "}
              {cfg.holders.map((h, i) => (
                <span key={h.id}>
                  {i > 0 && ", "}
                  <span style={{ color: holderColor(cfg.holders, h.id) }}>
                    ({i + 1}, y{sub(i + 1)})
                  </span>
                </span>
              ))}
            </>
          )}
        </code>
        <p className={styles.explain}>
          {all
            ? `⊕ is XOR. Order doesn't matter, and all ${cfg.holders.length} shares are needed.`
            : `Shamir: K is f(0) on a secret curve. Any ${cfg.k} points rebuild it; fewer reveal nothing.`}
        </p>
      </div>


      <div className={styles.shares}>
        {cfg.holders.map((h, i) => {
          const share = shares.find((s) => s.holderId === h.id)!;
          return (
            <motion.article
              key={h.id}
              className={styles.share}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 + i * 0.08 }}
            >
              <div className={styles.who}>
                <HolderAvatar holder={h} color={holderColor(cfg.holders, h.id)} size={30} />
                <b>{h.name}</b>
                <span className={styles.label} style={{ color: holderColor(cfg.holders, h.id) }}>
                  {all ? `S${sub(i + 1)}` : `(${share.x}, y${sub(i + 1)})`}
                </span>
              </div>
              <BitString bits={toBits(share.bytes)} max={48} color={holderColor(cfg.holders, h.id)} />
            </motion.article>
          );
        })}
      </div>

      </>
      )}
    </div>
  );
}

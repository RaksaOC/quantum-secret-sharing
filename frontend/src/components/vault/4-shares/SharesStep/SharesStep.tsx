"use client";

import { useState } from "react";
import { MathML, colored, mi, mn, mo, msub } from "@/components/ui/math/MathML";
import { keyMaterial, matchesShares, toBits } from "@/domain/keyMaterial";
import type { Vault } from "@/hooks/useVault";
import { BitString, ShowAll } from "@/components/vault/shared/BitString";
import { KeyFlow, LinkKeyFlow } from "@/components/vault/4-shares/KeyFlow";
import { HolderAvatar, holderColor } from "@/components/vault/shared/HolderAvatar";
import { ByteCurve } from "./ByteCurve";
import styles from "./SharesStep.module.css";

const SHARE_BITS = 48;
const sub = (n: number) => String(n).replace(/\d/g, (d) => "₀₁₂₃₄₅₆₇₈₉"[+d]);

export function SharesStep({ vault }: { vault: Vault }) {
  const { cfg, shares, vkey } = vault;
  const [open, setOpen] = useState<string[]>([]);
  if (!shares || !vkey) return null;
  const toggle = (id: string) => setOpen((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id]));
  const all = cfg.rule === "all";
  const km = all && vault.dist ? keyMaterial(vault.dist, cfg.holders.length, vkey.key) : null;
  const real = km && matchesShares(km, shares, cfg.holders.map((h) => h.id)) ? km : null;

  const stage = real ? (Math.min(vault.sub, 2) as 0 | 1 | 2) : 2;
  if (!all && vault.sub === 0 && vault.dist?.linkKeys)
    return (
      <div className={styles.wrap}>
        <LinkKeyFlow dist={vault.dist} holders={cfg.holders} />
      </div>
    );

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

      {!all && <ByteCurve k0={vkey.key[0]} k={cfg.k} shares={shares} holders={cfg.holders} />}

      <div className={styles.shares}>
        {cfg.holders.map((h, i) => {
          const share = shares.find((s) => s.holderId === h.id)!;
          return (
            <article
              key={h.id}
              className={styles.share}
            >
              <div className={styles.who}>
                <HolderAvatar holder={h} color={holderColor(cfg.holders, h.id)} size={30} />
                <b>{h.name}</b>
                <span className={styles.label} style={{ color: holderColor(cfg.holders, h.id) }}>
                  {all ? `S${sub(i + 1)}` : `(${share.x}, y${sub(i + 1)})`}
                </span>
              </div>
              <BitString
                bits={toBits(share.bytes)}
                max={open.includes(h.id) ? share.bytes.length * 8 : SHARE_BITS}
                color={holderColor(cfg.holders, h.id)}
                more={<ShowAll all={open.includes(h.id)} first={SHARE_BITS} total={share.bytes.length * 8} onToggle={() => toggle(h.id)} />}
              />
            </article>
          );
        })}
      </div>

      </>
      )}
    </div>
  );
}

"use client";

import { AnimatePresence, motion } from "motion/react";
import { MathML, colored, mi, mn, mo, msub } from "@/components/ui/MathML";
import { toBits } from "@/domain/keyMaterial";
import type { Holder, KemKey } from "@/domain/vault";
import type { Vault } from "@/hooks/useVault";
import { CheckIcon } from "@/components/ui/Icon";
import ui from "@/components/ui/primitives/primitives.module.css";
import { cx } from "@/lib/cx";
import { HolderAvatar, holderColor } from "../HolderAvatar";
import styles from "./KemStep.module.css";

const HEAD = 24; // bits of each key shown
const fmt = (n: number) => n.toLocaleString("en-US");
const VAULT = "var(--accent-text)";

/** Step 5 (post-quantum): ML-KEM-768 key pairs, made once the shares exist.
    5.1 everyone makes (ek, dk) · 5.2 the public halves are swapped · 5.3 how a share travels sealed. */
export function KemStep({ vault }: { vault: Vault }) {
  const { cfg, keys, sealed, sub } = vault;
  if (!vault.shares) return null;
  const all = cfg.rule === "all";
  const swapped = sub >= 1;
  const sealing = sub >= 2;
  const ekV = colored(msub(mi("ek"), mi("V")), VAULT);
  const dkV = colored(msub(mi("dk"), mi("V")), VAULT);

  return (
    <div className={styles.wrap}>
      {sub === 0 && !keys && (
        <div className={styles.action}>
          <button className={cx(ui.btn, ui.primary)} onClick={vault.keygen} disabled={vault.busy === "keygen"}>
            {vault.busy === "keygen" ? "Generating key pairs…" : "Run ML-KEM keygen"}
          </button>
          <p className={styles.hint}>Each key pair grows from a 64-byte seed drawn from the QRNG.</p>
        </div>
      )}
      {sealing && <Formula all={all} />}
      {sealing && !all && !sealed && (
        <div className={styles.action}>
          <button className={cx(ui.btn, ui.primary)} onClick={vault.seal} disabled={vault.busy === "seal"}>
            {vault.busy === "seal" ? "Sealing…" : "Seal each share"}
          </button>
        </div>
      )}
      {vault.error && <p className={styles.error}>{vault.error}</p>}
      <div className={styles.net}>
        {/* the vault, spanning every holder row */}
        <section className={cx(styles.card, styles.vault)} style={{ gridRow: `1 / span ${cfg.holders.length}` }}>
          <header className={styles.who}>
            <span className={styles.vaultIcon} aria-hidden="true">
              V
            </span>
            <b>Vault</b>
          </header>
          <KeyPair k={keys?.vault} ek={ekV} dk={dkV} color={VAULT} />
          <AnimatePresence>
            {swapped && (
              <motion.div className={styles.got} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ delay: 0.9 }}>
                <span className={styles.gotLabel}>Received</span>
                <div className={styles.chips}>
                  {cfg.holders.map((h, i) => (
                    <MathML key={h.id} className={styles.chip} label={`ek ${i + 1}`} markup={colored(msub(mi("ek"), mn(i + 1)), holderColor(cfg.holders, h.id))} />
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          {sealing && (all || sealed) && (
            <motion.p className={styles.does} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              {all ? (
                <>
                  Later:{" "}
                  <Ops
                    markup={`${mi("Decaps")}${mo("(")}${dkV}${mo(",")}${msub(mi("ct"), mi("i"))}${mo(")")}${mo("→")}${msub(mi("ss"), mi("i"))}`}
                    label="Decaps of dk V and ct i gives ss i"
                  />
                  , opens <MathML label="S i" markup={msub(mi("S"), mi("i"))} />
                </>
              ) : (
                <>
                  Per holder:{" "}
                  <Ops
                    markup={`${mi("Encaps")}${mo("(")}${msub(mi("ek"), mi("i"))}${mo(")")}${mo("→")}${msub(mi("ss"), mi("i"))}${mo(",")}${msub(mi("ct"), mi("i"))}`}
                    label="Encaps of ek i gives ss i and ct i"
                  />
                </>
              )}
            </motion.p>
          )}
        </section>

        {cfg.holders.map((h, i) => {
          const color = holderColor(cfg.holders, h.id);
          const key = keys?.holders.find((k) => k.owner === h.id);
          const env = sealed?.deliveries.find((d) => d.holderId === h.id);
          return (
            <div key={h.id} className={styles.lane} style={{ gridRow: i + 1 }}>
              <Wire holder={h} n={i + 1} color={color} stage={sub} all={all} env={env ? `ct ${fmt(env.ctBytes)} B + ${fmt(env.sealedBytes)} B` : null} delay={i * 0.15} />
              <section className={styles.card}>
                <header className={styles.who}>
                  <HolderAvatar holder={h} color={color} size={28} />
                  <b>{h.name}</b>
                </header>
                {<KeyPair k={key} ek={colored(msub(mi("ek"), mn(i + 1)), color)} dk={colored(msub(mi("dk"), mn(i + 1)), color)} color={color} />}
                <AnimatePresence>
                  {swapped && (
                    <motion.div className={styles.got} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ delay: 0.9 + i * 0.15 }}>
                      <span className={styles.gotLabel}>Received</span>
                      <MathML className={styles.chip} label="ek V" markup={ekV} />
                    </motion.div>
                  )}
                </AnimatePresence>
                {sealing && (all || env) && (
                  <motion.p className={styles.does} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 + i * 0.15 }}>
                    {all ? (
                      <>
                        Later:{" "}
                        <Ops
                          markup={`${mi("Encaps")}${mo("(")}${ekV}${mo(")")}${mo("→")}${msub(mi("ss"), mn(i + 1))}${mo(",")}${msub(mi("ct"), mn(i + 1))}`}
                          label={`Encaps of ek V gives ss ${i + 1} and ct ${i + 1}`}
                        />
                        , seals <MathML label={`S${i + 1}`} markup={colored(msub(mi("S"), mn(i + 1)), color)} />
                      </>
                    ) : (
                      <>
                        <Ops
                          markup={`${mi("Decaps")}${mo("(")}${colored(msub(mi("dk"), mn(i + 1)), color)}${mo(",")}${msub(mi("ct"), mn(i + 1))}${mo(")")}${mo("→")}${msub(mi("ss"), mn(i + 1))}`}
                          label={`Decaps of dk ${i + 1} and ct ${i + 1} gives ss ${i + 1}`}
                        />
                        {env && (
                          <span className={cx(styles.ok, !env.opened && styles.bad)}>
                            {env.opened ? (
                              <>
                                share opened <CheckIcon size={12} />
                              </>
                            ) : (
                              "could not open"
                            )}
                          </span>
                        )}
                      </>
                    )}
                  </motion.p>
                )}
              </section>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** One key pair: the public ek (first bits, then its size) and the private dk, which never leaves. */
function KeyPair({ k, ek, dk, color }: { k: KemKey | undefined; ek: string; dk: string; color: string }) {
  // Before keygen: the slots, empty.
  if (!k)
    return (
      <dl className={cx(styles.pair, styles.empty)}>
        <dt>
          <MathML label="public key" markup={ek} />
          <span>public</span>
        </dt>
        <dd>not made yet</dd>
        <dt>
          <MathML label="private key" markup={dk} />
          <span>private</span>
        </dt>
        <dd>not made yet</dd>
      </dl>
    );
  const bits = toBits(k.ekHead).slice(0, HEAD);
  return (
    <motion.dl className={styles.pair} initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}>
      <dt>
        <MathML label="public key" markup={ek} />
        <span>public</span>
      </dt>
      <dd>
        <code className={styles.bits} style={{ "--one": color } as React.CSSProperties}>
          {Array.from({ length: Math.ceil(bits.length / 8) }, (_, g) => (
            <span key={g} className={styles.byte}>
              {bits.slice(g * 8, g * 8 + 8).map((b, j) => (
                <i key={j} className={cx(b === 1 && styles.one)}>
                  {b}
                </i>
              ))}
            </span>
          ))}
          <em>… {fmt(k.ekBytes)} B</em>
        </code>
      </dd>
      <dt>
        <MathML label="private key" markup={dk} />
        <span>private</span>
      </dt>
      <dd className={styles.secret}>
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M7 10V7.5a5 5 0 0 1 10 0V10h1a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 18 21H6a1.5 1.5 0 0 1-1.5-1.5v-8A1.5 1.5 0 0 1 6 10Zm2 0h6V7.5a3 3 0 0 0-6 0Z" />
        </svg>
        never leaves
      </dd>
    </motion.dl>
  );
}

/** The line between the vault and one holder: keys swapping (5.2), then the sealed share (5.3). */
function Wire({ holder, n, color, stage, all, env, delay }: { holder: Holder; n: number; color: string; stage: number; all: boolean; env: string | null; delay: number }) {
  return (
    <div className={cx(styles.wire, stage >= 1 && styles.live)} aria-label={`Link to ${holder.name}`}>
      <span className={styles.line} />
      {stage === 1 && (
        <>
          <motion.span
            className={cx(styles.packet, styles.toVault)}
            style={{ color }}
            initial={{ left: "88%", opacity: 0 }}
            animate={{ left: "12%", opacity: [0, 1, 1, 1] }}
            transition={{ duration: 0.9, delay }}
          >
            <MathML label={`ek ${n}`} markup={msub(mi("ek"), mn(n))} />
          </motion.span>
          <motion.span
            className={cx(styles.packet, styles.toHolder)}
            style={{ color: VAULT }}
            initial={{ left: "12%", opacity: 0 }}
            animate={{ left: "88%", opacity: [0, 1, 1, 1] }}
            transition={{ duration: 0.9, delay: delay + 0.1 }}
          >
            <MathML label="ek V" markup={msub(mi("ek"), mi("V"))} />
          </motion.span>
        </>
      )}
      {stage >= 2 &&
        (all || env) &&
        (all ? (
          <motion.span className={cx(styles.envelope, styles.later)} style={{ color }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay }}>
            ← <MathML label={`ct ${n}`} markup={msub(mi("ct"), mn(n))} /> + <MathML label={`S${n}`} markup={msub(mi("S"), mn(n))} />
          </motion.span>
        ) : (
          <motion.span
            className={styles.envelope}
            style={{ color }}
            initial={{ left: "15%", opacity: 0 }}
            animate={{ left: "50%", opacity: 1 }}
            transition={{ duration: 0.9, delay }}
          >
            {env} →
          </motion.span>
        ))}
    </div>
  );
}

/** How the share is sealed, with every symbol named. */
function Formula({ all }: { all: boolean }) {
  const L = all
    ? `${msub(mi("L"), mi("i"))}${mo("=")}${mi("HKDF")}${mo("(")}${msub(mi("ss"), mi("i"))}${mo(")")}`
    : `${msub(mi("L"), mi("i"))}${mo("=")}${mi("HKDF")}${mo("(")}${msub(mi("ss"), mi("i"))}${mo("‖")}${msub(mi("q"), mi("i"))}${mo(")")}`;
  const seal = all
    ? `${mi("send")}${mo(":")}${msub(mi("ct"), mi("i"))}${mo(",")}${msub(mi("AES-GCM"), msub(mi("L"), mi("i")))}${mo("(")}${msub(mi("S"), mi("i"))}${mo(")")}`
    : `${mi("send")}${mo(":")}${msub(mi("ct"), mi("i"))}${mo(",")}${msub(mi("AES-GCM"), msub(mi("L"), mi("i")))}${mo("(")}${msub(mi("y"), mi("i"))}${mo(")")}`;
  return (
    <motion.div className={styles.formula} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
      <div className={styles.eqs}>
        <MathML className={styles.eq} label={all ? "L i equals HKDF of ss i" : "L i equals HKDF of ss i joined with q i"} markup={L} />
        <MathML className={styles.eq} label="send ct and the share sealed with AES-GCM under L" markup={seal} />
      </div>
      <p className={styles.legend}>
        <b>i</b> one holder · <b>ss</b> shared secret from ML-KEM · <b>ct</b> ML-KEM ciphertext, safe to send
        {!all && (
          <>
            {" "}
            · <b>q</b> quantum link key
          </>
        )}{" "}
        · <b>L</b> AES key for one share
      </p>
    </motion.div>
  );
}

function Ops({ markup, label }: { markup: string; label: string }) {
  return <MathML className={styles.ops} label={label} markup={markup} />;
}

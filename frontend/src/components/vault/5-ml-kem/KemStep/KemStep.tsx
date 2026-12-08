"use client";

import { AnimatePresence, motion } from "motion/react";
import { MathML, colored, mi, mn, mo, msub, mtext } from "@/components/ui/math/MathML";
import { toBits } from "@/domain/keyMaterial";
import type { Holder, KemKey } from "@/domain/vault";
import type { Vault } from "@/hooks/useVault";
import { CheckIcon, Icon } from "@/components/ui/base/Icon";
import ui from "@/components/ui/base/primitives/primitives.module.css";
import { cx } from "@/lib/cx";
import { HolderAvatar, holderColor } from "@/components/vault/shared/HolderAvatar";
import styles from "./KemStep.module.css";

const HEAD = 24;
const fmt = (n: number) => n.toLocaleString("en-US");
const VAULT = "var(--accent-text)";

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
            {vault.busy === "keygen" ? (all ? "Generating the vault's key pair…" : "Generating key pairs…") : "Run ML-KEM keygen"}
          </button>
          {!all && <p className={styles.hint}>Each key pair grows from a 64-byte seed drawn from the QRNG.</p>}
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
      <div className={styles.net} style={{ "--holders": cfg.holders.length } as React.CSSProperties}>
        <section className={cx(styles.card, styles.vault)}>
          <header className={styles.who}>
            <span className={styles.vaultIcon} aria-hidden="true">
              V
            </span>
            <b>Vault</b>
          </header>
          <KeyPair k={keys?.vault} ek={ekV} dk={dkV} color={VAULT} />
          <AnimatePresence>
            {swapped && !all && (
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
            <div className={styles.flows}>
              {!all && <Flow title="Now, to each holder i" steps={vaultOut()} />}
              <Flow title="Later" steps={vaultBack(!all)} />
            </div>
          )}
        </section>

        {cfg.holders.map((h, i) => {
          const color = holderColor(cfg.holders, h.id);
          const key = keys?.holders.find((k) => k.owner === h.id);
          const env = sealed?.deliveries.find((d) => d.holderId === h.id);
          return (
            <div key={h.id} className={styles.lane}>
              <Wire holder={h} n={i + 1} color={color} stage={sub} all={all} env={env ? `ct ${fmt(env.ctBytes)} B + ${fmt(env.sealedBytes)} B` : null} delay={i * 0.15} />
              <section className={styles.card}>
                <header className={styles.who}>
                  <HolderAvatar holder={h} color={color} size={28} />
                  <b>{h.name}</b>
                </header>
                {!all && <KeyPair k={key} ek={colored(msub(mi("ek"), mn(i + 1)), color)} dk={colored(msub(mi("dk"), mn(i + 1)), color)} color={color} />}
                <AnimatePresence>
                  {swapped && (
                    <motion.div className={styles.got} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ delay: 0.9 + i * 0.15 }}>
                      <span className={styles.gotLabel}>Received</span>
                      <MathML className={styles.chip} label="ek V" markup={ekV} />
                    </motion.div>
                  )}
                </AnimatePresence>
                {sealing && (all || env) && (
                  <div className={styles.flows}>
                    {!all && (
                      <Flow
                        title="Now, open the point"
                        steps={holderOut(i + 1, color)}
                        badge={
                          env && (
                            <span className={cx(styles.ok, !env.opened && styles.bad)}>
                              {env.opened ? (
                                <>
                                  share opened <CheckIcon size={12} />
                                </>
                              ) : (
                                "could not open"
                              )}
                            </span>
                          )
                        }
                      />
                    )}
                    <Flow title="Later" steps={holderBack(i + 1, color, !all)} />
                  </div>
                )}
              </section>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function KeyPair({ k, ek, dk, color }: { k: KemKey | undefined; ek: string; dk: string; color: string }) {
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
    <dl className={styles.pair}>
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
        <Icon name="lock-solid" className={styles.secretIcon} />
        never leaves
      </dd>
    </dl>
  );
}

function Wire({ holder, n, color, stage, all, env, delay }: { holder: Holder; n: number; color: string; stage: number; all: boolean; env: string | null; delay: number }) {
  return (
    <div className={cx(styles.wire, stage >= 1 && styles.live)} aria-label={`Link to ${holder.name}`}>
      <span className={styles.line} />
      {stage === 1 && (
        <>
          {!all && (
            <motion.span
              className={cx(styles.packet, styles.toVault)}
              style={{ color }}
              initial={{ top: "88%", opacity: 0 }}
              animate={{ top: "12%", opacity: [0, 1, 1, 1] }}
              transition={{ duration: 0.9, delay }}
            >
              <MathML label={`ek ${n}`} markup={msub(mi("ek"), mn(n))} />
            </motion.span>
          )}
          <motion.span
            className={cx(styles.packet, styles.toHolder)}
            style={{ color: VAULT }}
            initial={{ top: "12%", opacity: 0 }}
            animate={{ top: "88%", opacity: [0, 1, 1, 1] }}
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
            ↑ <MathML label={`ct ${n}`} markup={msub(mi("ct"), mn(n))} /> + <MathML label={`S${n}`} markup={msub(mi("S"), mn(n))} />
          </motion.span>
        ) : (
          <motion.span
            className={styles.envelope}
            style={{ color }}
            initial={{ top: "15%", opacity: 0 }}
            animate={{ top: "50%", opacity: 1 }}
            transition={{ duration: 0.9, delay }}
          >
            {env} ↓
          </motion.span>
        ))}
    </div>
  );
}

function Formula({ all }: { all: boolean }) {
  const L = all
    ? `${msub(mi("L"), mi("i"))}${mo("=")}${mi("HKDF")}${mo("(")}${msub(mi("ss"), mi("i"))}${mo(")")}`
    : `${msub(mi("L"), mi("i"))}${mo("=")}${mi("HKDF")}${mo("(")}${msub(mi("ss"), mi("i"))}${mo("‖")}${msub(mi("q"), mi("i"))}${mo(")")}`;
  const seal = all
    ? `${mi("send")}${mo(":")}${msub(mi("ct"), mi("i"))}${mo(",")}${msub(mi("AES-GCM"), msub(mi("L"), mi("i")))}${mo("(")}${msub(mi("S"), mi("i"))}${mo(")")}`
    : `${mi("send")}${mo(":")}${msub(mi("ct"), mi("i"))}${mo(",")}${msub(mi("AES-GCM"), msub(mi("L"), mi("i")))}${mo("(")}${msub(mi("y"), mi("i"))}${mo(")")}`;
  return (
    <div className={styles.formula}>
      <div className={styles.eqs}>
        <MathML className={styles.eq} label={all ? "L i equals HKDF of ss i" : "L i equals HKDF of ss i joined with q i"} markup={L} />
        <MathML className={styles.eq} label="send ct and the share sealed with AES-GCM under L" markup={seal} />
      </div>
    </div>
  );
}

type Line = { m: string; label: string; note?: string };
const call = (name: string, ...args: string[]) => `${mi(name)}${mo("(")}${args.join(mo(","))}${mo(")")}`;
const to = mo("→");
const s = (base: string, i: string) => msub(mi(base), i);
const sp = (base: string, i: string, primed: boolean) => (primed ? `<msubsup>${mi(base)}${i}${mo("′")}</msubsup>` : s(base, i));
const hkdf = (ss: string, q: string | null) => call("HKDF", q ? `${ss}${mo("‖")}${q}` : ss);
const aes = (L: string, x: string) => `${msub(mi("AES-GCM"), L)}${mo("(")}${x}${mo(")")}`;
const word = (w: string) => `${mtext(w)}<mspace width="0.3em"/>`;
const open = (L: string, x: string) => `${word("open with")}${L}${to}${x}`;
const ekVm = colored(msub(mi("ek"), mi("V")), VAULT);
const dkVm = colored(msub(mi("dk"), mi("V")), VAULT);

function vaultOut(): Line[] {
  const i = mi("i");
  return [
    { m: `${call("Encaps", s("ek", i))}${to}${s("ss", i)}${mo(",")}${s("ct", i)}`, label: "Encaps of ek i gives ss i and ct i", note: "to holder i's public key" },
    { m: `${s("q", i)}${mo("=")}${mi("d")}${mo("⊕")}${mi("p")}`, label: "q i equals d xor p", note: "its copy of the link key" },
    { m: `${s("L", i)}${mo("=")}${hkdf(s("ss", i), s("q", i))}`, label: "L i equals HKDF of ss i and q i" },
    { m: `${aes(s("L", i), s("y", i))}${to}${mtext("sealed point")}`, label: "AES-GCM under L i seals y i" },
    { m: `${word("send")}${s("ct", i)}${mo("+")}${mtext("sealed point")}${to}`, label: "send ct i and the sealed point", note: "only these travel" },
  ];
}

function vaultBack(q: boolean): Line[] {
  const i = mi("i");
  const x = q ? s("y", i) : s("S", i);
  return [
    { m: `${call("Decaps", dkVm, sp("ct", i, q))}${to}${sp("ss", i, q)}`, label: "Decaps of dk V and ct i gives ss i" },
    { m: `${sp("L", i, q)}${mo("=")}${hkdf(sp("ss", i, q), q ? s("q", i) : null)}`, label: q ? "L i equals HKDF of ss i and q i" : "L i equals HKDF of ss i", note: q ? "the same qᵢ as before" : undefined },
    { m: open(sp("L", i, q), x), label: "open with L i to get the share" },
  ];
}

function holderOut(n: number, color: string): Line[] {
  const i = mn(n);
  const c = (base: string) => colored(s(base, i), color);
  return [
    { m: `${call("Decaps", c("dk"), s("ct", i))}${to}${s("ss", i)}`, label: `Decaps of dk ${n} and ct ${n} gives ss ${n}` },
    { m: `${s("q", i)}${mo("=")}${c("r")}`, label: `q ${n} equals r ${n}`, note: "their own results on the link" },
    { m: `${s("L", i)}${mo("=")}${hkdf(s("ss", i), s("q", i))}`, label: `L ${n} equals HKDF of ss ${n} and q ${n}` },
    { m: open(s("L", i), c("y")), label: `open with L ${n} to get y ${n}` },
  ];
}

function holderBack(n: number, color: string, q: boolean): Line[] {
  const i = mn(n);
  const x = colored(s(q ? "y" : "S", i), color);
  return [
    { m: `${call("Encaps", ekVm)}${to}${sp("ss", i, q)}${mo(",")}${sp("ct", i, q)}`, label: `Encaps of ek V gives ss ${n} and ct ${n}` },
    { m: `${sp("L", i, q)}${mo("=")}${hkdf(sp("ss", i, q), q ? s("q", i) : null)}`, label: q ? `L ${n} equals HKDF of ss ${n} and q ${n}` : `L ${n} equals HKDF of ss ${n}` },
    { m: `${aes(sp("L", i, q), x)}${to}${mtext("sealed")}`, label: `AES-GCM under L ${n} seals the share` },
    { m: `${mo("←")}${word("send")}${sp("ct", i, q)}${mo("+")}${mtext("sealed")}`, label: `send ct ${n} and the sealed share to the vault` },
  ];
}

function Flow({ title, steps, badge }: { title: string; steps: Line[]; badge?: React.ReactNode }) {
  return (
    <div className={styles.flow}>
      <span className={styles.flowHead}>
        {title}
        {badge}
      </span>
      <ol className={styles.flowList}>
        {steps.map((line, k) => (
          <li key={k}>
            <MathML className={styles.ops} label={line.label} markup={line.m} />
            {line.note && <small>{line.note}</small>}
          </li>
        ))}
      </ol>
    </div>
  );
}

"use client";

import { AnimatePresence, motion } from "motion/react";
import ui from "@/components/ui/primitives/primitives.module.css";
import { fileSize, fingerprint, hex } from "@/domain/format";
import type { Vault } from "@/hooks/useVault";
import { cx } from "@/lib/cx";
import { Facts } from "../Facts";
import { FileIcon } from "../FilePreview";
import styles from "./EncryptStep.module.css";

/** Step 2: K from the QRNG (measured qubits), then AES-256-GCM over the PDF. */
export function EncryptStep({ vault }: { vault: Vault }) {
  const { file, vkey } = vault;
  const busy = vault.busy === "encrypt";
  if (!file) return null;

  return (
    <>
      <div className={styles.grid}>
        <section className={styles.card}>
          <div className={styles.file}>
            <span className={styles.icon}>
              <FileIcon kind="pdf" />
              <AnimatePresence>
                {vkey && (
                  <motion.svg className={styles.lock} initial={{ scale: 0 }} animate={{ scale: 1 }} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M7 10V7.5a5 5 0 0 1 10 0V10h1a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 18 21H6a1.5 1.5 0 0 1-1.5-1.5v-8A1.5 1.5 0 0 1 6 10Zm2 0h6V7.5a3 3 0 0 0-6 0Z" />
                  </motion.svg>
                )}
              </AnimatePresence>
            </span>
            <div className={styles.meta}>
              <b>{vkey ? `${file.name}.locked` : file.name}</b>
              <span>{vkey ? `${fileSize(vkey.sealedSize)} · AES-256-GCM` : `${fileSize(file.size)} · not encrypted yet`}</span>
            </div>
          </div>
          {!vkey ? (
            <button className={cx(ui.btn, ui.primary, styles.go)} onClick={vault.encrypt} disabled={busy}>
              {busy ? "Measuring qubits…" : "Generate a key and encrypt"}
            </button>
          ) : (
            <dl className={styles.dl}>
              <dt>nonce</dt>
              <dd>{hex(vkey.nonce)}</dd>
              <dt>data</dt>
              <dd>{hex(vkey.cipherHead, 12)}</dd>
              <dt>tag</dt>
              <dd>{hex(vkey.tag, 8)}</dd>
            </dl>
          )}
          {busy && <div className={styles.bar} aria-hidden="true" />}
        </section>

        <section className={styles.card}>
          <span className={styles.label}>Encryption key K · 256 bits</span>
          {vkey ? (
            <>
              <motion.code className={styles.key} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                {hex(vkey.key)}
              </motion.code>
              <p className={styles.note}>
                Fingerprint <b>{fingerprint(vkey.key)}</b>. Without K the PDF is unreadable.
              </p>
            </>
          ) : (
            <p className={styles.note}>Each bit of K is one qubit put in superposition (H) and measured: a perfect coin flip.</p>
          )}
        </section>
      </div>
      {vkey && (
        <Facts
          items={[
            vkey.qrng
              ? { label: "QRNG", value: `H|0⟩ → measure · ${vkey.qrng.jobs} Aer job · ${vkey.qrng.ms.toFixed(0)} ms`, tone: "quantum", title: "16 qubits × 4,096 shots per job, simulated on Qiskit Aer" }
              : { label: "Random source", value: "mock (no backend)" },
            { label: "AES-256-GCM", value: `${fileSize(file.size)} → ${fileSize(vkey.sealedSize)} (+12 nonce +16 tag)` },
            { label: "Associated data", value: "filename · any change is refused" },
          ]}
        />
      )}
      {vault.error && <p className={styles.error}>{vault.error}</p>}
    </>
  );
}

"use client";

import { motion } from "motion/react";
import { useEffect, useState } from "react";
import ui from "@/components/ui/primitives/primitives.module.css";
import { bin, fileKind, fileSize } from "@/domain/format";
import type { VaultFile } from "@/domain/vault";
import type { Vault } from "@/hooks/useVault";
import { cx } from "@/lib/cx";
import { BitString, ShowAll, useShowAll } from "../BitString";
import { FileIcon } from "../FilePreview";
import styles from "./EncryptStep.module.css";

/** Step 2: the original PDF on the left; on the right, K from the QRNG goes into AES-256-GCM. */
export function EncryptStep({ vault }: { vault: Vault }) {
  const { file, vkey } = vault;
  const busy = vault.busy === "encrypt";
  if (!file) return null;
  const locked = Boolean(vkey) && vault.sub >= 1; // 2.2: K has gone into AES

  return (
    <>
      <div className={styles.flow}>
        <section className={cx(styles.card, styles.original)}>
          <span className={styles.label}>Original PDF</span>
          <PdfThumb file={file} />
          <div className={styles.file}>
            <FileIcon kind={fileKind(file)} small />
            <div className={styles.meta}>
              <b>{file.name}</b>
              <span>{fileSize(file.size)} · readable</span>
            </div>
          </div>
        </section>

        <Arrow dir="right" on={locked} label="PDF" delay={0.2} className={styles.into} />

          <section className={cx(styles.card, styles.keyCard, vkey && styles.lit)}>
            <span className={styles.label}>
              <i className={styles.num}>1</i> Generate K · 256 bits from the QRNG
            </span>
            {vkey ? (
              <motion.div className={styles.body} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
                <code className={styles.bits} aria-label={`K in binary: ${bin(vkey.key)}`}>
                  {vkey.key.map((b, i) => (
                    <span key={i} aria-hidden="true">
                      {[...b.toString(2).padStart(8, "0")].map((c, j) => (
                        <i key={j} className={c === "1" ? styles.one : undefined}>
                          {c}
                        </i>
                      ))}
                    </span>
                  ))}
                </code>
              </motion.div>
            ) : (
              <div className={styles.body}>
                <p className={styles.note}>Each bit is one qubit put in superposition (H) and measured: a fair coin flip.</p>
                <button className={cx(ui.btn, ui.primary, styles.go)} onClick={vault.encrypt} disabled={busy}>
                  {busy ? "Measuring qubits…" : "Generate K"}
                </button>
              </div>
            )}
            {busy && <div className={styles.bar} aria-hidden="true" />}
          </section>

          <Arrow dir="down" on={locked} label="K goes into AES" className={styles.kDown} />

          <section className={cx(styles.card, styles.aesCard, locked && styles.lit)}>
            <span className={styles.label}>
              <i className={styles.num}>2</i> AES-256-GCM · PDF + K in, locked file out
            </span>
            {vkey && locked ? (
              <motion.div className={styles.body} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }}>
                <div className={styles.file}>
                  <span className={styles.lockIcon}>
                    <FileIcon kind="pdf" small />
                    <svg className={styles.lock} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <path d="M7 10V7.5a5 5 0 0 1 10 0V10h1a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 18 21H6a1.5 1.5 0 0 1-1.5-1.5v-8A1.5 1.5 0 0 1 6 10Zm2 0h6V7.5a3 3 0 0 0-6 0Z" />
                    </svg>
                  </span>
                  <div className={styles.meta}>
                    <b>{file.name}.locked</b>
                    <span>{fileSize(vkey.sealedSize)} · unreadable without K</span>
                  </div>
                </div>
                <SealedParts nonce={vkey.nonce} data={vkey.cipherHead} tag={vkey.tag} dataBytes={vkey.sealedSize - vkey.nonce.length - vkey.tag.length} />
              </motion.div>
            ) : vkey ? (
              <div className={styles.body}>
                <p className={styles.note}>K is ready. AES takes the PDF and K and gives back ciphertext, a nonce and a tag.</p>
                <button className={cx(ui.btn, ui.primary, styles.go)} onClick={() => vault.setSub(1)}>
                  Put K into AES
                </button>
              </div>
            ) : (
              <p className={styles.note}>Waiting for K.</p>
            )}
          </section>
      </div>
      {vault.error && <p className={styles.error}>{vault.error}</p>}
    </>
  );
}

/** The first page of the PDF, rendered by the browser. Falls back to an icon for other files. */
function PdfThumb({ file }: { file: VaultFile }) {
  const [url, setUrl] = useState<string | null>(null);
  const isPdf = fileKind(file) === "pdf";
  useEffect(() => {
    if (!isPdf) return;
    const u = URL.createObjectURL(file.blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file, isPdf]);

  if (!isPdf) {
    return (
      <div className={styles.thumb}>
        <FileIcon kind={fileKind(file)} />
      </div>
    );
  }
  return (
    <div className={styles.thumb}>
      {url && <iframe src={`${url}#toolbar=0&navpanes=0&view=FitH`} title={`Preview of ${file.name}`} />}
    </div>
  );
}

function Arrow({ dir, on, label, delay = 0, className }: { dir: "right" | "down"; on: boolean; label: string; delay?: number; className?: string }) {
  return (
    <div className={cx(styles.arrow, styles[dir], on && styles.on, className)} style={{ transitionDelay: `${delay}s` }} aria-hidden="true">
      <span className={styles.shaft} />
      <svg viewBox="0 0 12 12" className={styles.head}>
        <path d="M2 1.5 9 6l-7 4.5z" fill="currentColor" />
      </svg>
      <span className={styles.arrowLabel}>{label}</span>
    </div>
  );
}

const FIRST = 24; // bits per row before Show all

const toBits = (bytes: number[]) => bytes.flatMap((b) => Array.from({ length: 8 }, (_, k) => (b >> (7 - k)) & 1));

/** What AES-GCM hands back: nonce, ciphertext (only its first bytes come from the backend) and tag. Show all opens every row. */
function SealedParts({ nonce, data, tag, dataBytes }: { nonce: number[]; data: number[]; tag: number[]; dataBytes: number }) {
  const longest = Math.max(nonce.length, data.length, tag.length) * 8;
  const view = useShowAll(FIRST, longest);
  const rows: [string, number[], number][] = [
    ["nonce", nonce, nonce.length * 8],
    ["data", data, dataBytes * 8],
    ["tag", tag, tag.length * 8],
  ];
  return (
    <div className={styles.parts}>
      <ShowAll all={view.all} first={FIRST} total={longest} onToggle={view.toggle} text={["Show more bits", "Show less"]} />
      <dl className={styles.dl}>
        {rows.map(([name, bytes, total]) => {
          const bits = toBits(bytes);
          const shown = Math.min(view.max, bits.length);
          return (
            <div key={name} className={styles.part}>
              <dt>{name}</dt>
              <dd>
                <BitString
                  bits={bits}
                  max={shown}
                  color="var(--ink)"
                  label={`${name}, ${total} bits`}
                  // the data row counts the whole ciphertext, not just the bytes shown
                  more={total > shown ? <em>+{(total - shown).toLocaleString("en-US")}</em> : null}
                />
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}

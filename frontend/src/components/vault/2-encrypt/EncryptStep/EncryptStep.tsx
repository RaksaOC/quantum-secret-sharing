"use client";

import { useEffect, useState } from "react";
import ui from "@/components/ui/base/primitives/primitives.module.css";
import { bin, fileKind, fileSize } from "@/domain/format";
import type { VaultFile } from "@/domain/vault";
import type { Vault } from "@/hooks/useVault";
import { cx } from "@/lib/cx";
import { BitString, ShowAll, useShowAll } from "@/components/vault/shared/BitString";
import { FileIcon } from "@/components/vault/shared/FilePreview";
import styles from "./EncryptStep.module.css";
import { Icon } from "@/components/ui/base/Icon";

export function EncryptStep({ vault }: { vault: Vault }) {
  const { file, vkey } = vault;
  const busy = vault.busy === "encrypt";
  if (!file) return null;
  const locked = Boolean(vkey) && vault.sub >= 1;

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
              <span>{fileSize(file.size)}, readable</span>
            </div>
          </div>
        </section>

        <Arrow dir="right" on={locked} label="PDF" delay={0.2} className={styles.into} />

          <section className={cx(styles.card, styles.keyCard, vkey && styles.lit)}>
            <span className={styles.label}>
              <i className={styles.num}>1</i> Generate K, 256 bits from the QRNG
            </span>
            {vkey ? (
              <div className={styles.body}>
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
              </div>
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
              <i className={styles.num}>2</i> AES-256-GCM, PDF + K in, locked file out
            </span>
            {vkey && locked ? (
              <div className={styles.body}>
                <div className={styles.file}>
                  <span className={styles.lockIcon}>
                    <FileIcon kind="pdf" small />
                    <Icon name="lock-solid" className={styles.lock} />
                  </span>
                  <div className={styles.meta}>
                    <b>{file.name}.locked</b>
                    <span>{fileSize(vkey.sealedSize)}, unreadable without K</span>
                  </div>
                </div>
                <SealedParts nonce={vkey.nonce} data={vkey.cipherHead} tag={vkey.tag} dataBytes={vkey.sealedSize - vkey.nonce.length - vkey.tag.length} />
              </div>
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
      <Icon name="play" className={styles.head} />
      <span className={styles.arrowLabel}>{label}</span>
    </div>
  );
}

const FIRST = 24;

const toBits = (bytes: number[]) => bytes.flatMap((b) => Array.from({ length: 8 }, (_, k) => (b >> (7 - k)) & 1));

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

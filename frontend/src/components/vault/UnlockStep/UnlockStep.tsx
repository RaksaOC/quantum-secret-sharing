"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import ui from "@/components/ui/primitives/primitives.module.css";
import { cx } from "@/lib/cx";
import { fileSize } from "@/domain/format";
import { fingerprint } from "@/domain/format";
import type { Vault } from "@/hooks/useVault";
import { FileIcon, FilePreview } from "../FilePreview";
import styles from "./UnlockStep.module.css";

/** Step 6 (classical): the rebuilt K decrypts the PDF (AES-256-GCM), which opens full screen. */
export function UnlockStep({ vault }: { vault: Vault }) {
  const { file, vkey, opened } = vault;
  const busy = vault.busy === "unlock";
  const [open, setOpen] = useState(false);
  if (!file || !vkey) return null;

  const decrypt = async () => {
    if (await vault.unlock()) setOpen(true);
  };

  const download = () => {
    if (!opened) return;
    const url = URL.createObjectURL(opened.blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = opened.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <section className={styles.card}>
      <span className={styles.icon}>
        <FileIcon kind="pdf" />
      </span>
      <div className={styles.meta}>
        <b>{opened ? opened.name : `${file.name}.locked`}</b>
        <span>{opened ? `${fileSize(opened.size)} · decrypted with key ${fingerprint(vkey.key)}` : `AES-256-GCM · rebuilt key ${fingerprint(vkey.key)}`}</span>
      </div>
      {!opened ? (
        <button className={cx(ui.btn, ui.primary, styles.go)} onClick={decrypt} disabled={busy}>
          {busy ? "Decrypting…" : "Decrypt and open"}
        </button>
      ) : (
        <div className={styles.actions}>
          <button className={cx(ui.btn, ui.primary, styles.go)} onClick={() => setOpen(true)}>
            Open preview
          </button>
          <button className={cx(ui.btn, ui.ghost, styles.go)} onClick={download}>
            Download
          </button>
        </div>
      )}
      {vault.error && <p role="alert">{vault.error}</p>}
      <AnimatePresence>{open && opened && <FilePreview file={opened} onClose={() => setOpen(false)} />}</AnimatePresence>
    </section>
  );
}

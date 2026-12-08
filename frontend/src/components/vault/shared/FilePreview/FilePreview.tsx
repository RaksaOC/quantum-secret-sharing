"use client";

import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import ui from "@/components/ui/base/primitives/primitives.module.css";
import { cx } from "@/lib/cx";
import { fileSize, type FileKind } from "@/domain/format";
import type { VaultFile } from "@/domain/vault";
import styles from "./FilePreview.module.css";
import { Icon } from "@/components/ui/base/Icon";

const KIND_LABEL: Record<FileKind, string> = { pdf: "PDF", csv: "CSV", text: "TXT", image: "IMG", other: "FILE" };

export function FileIcon({ kind, small }: { kind: FileKind; small?: boolean }) {
  return (
    <span className={cx(styles.icon, small && styles.small)} data-kind={kind} aria-hidden="true">
      <Icon name="file" className={styles.shape} />
      <b>{KIND_LABEL[kind]}</b>
    </span>
  );
}

export function FilePreview({ file, onClose, note = "unlocked PDF" }: { file: VaultFile; onClose: () => void; note?: string }) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    const u = URL.createObjectURL(file.blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = before;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return createPortal(
    <motion.div
      className={styles.viewer}
      role="dialog"
      aria-modal="true"
      aria-label={file.name}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <div className={styles.bar}>
        <FileIcon kind="pdf" small />
        <div className={styles.meta}>
          <b>{file.name}</b>
          <span>
            {fileSize(file.size)}, {note}
          </span>
        </div>
        {url && (
          <a className={cx(ui.btn, ui.ghost)} href={url} download={file.name}>
            Download
          </a>
        )}
        <button className={styles.close} onClick={onClose} aria-label="Close preview">
          <Icon name="close" size={16} />
        </button>
      </div>
      {url && <iframe className={styles.pdf} src={url} title={file.name} />}
    </motion.div>,
    document.body,
  );
}

"use client";

import { AnimatePresence } from "motion/react";
import { useRef, useState } from "react";
import ui from "@/components/ui/base/primitives/primitives.module.css";
import { cx } from "@/lib/cx";
import { SAMPLE_FILES, loadSample, type Sample } from "@/data/shared/samples";
import { fileKind, fileSize, fromFile } from "@/domain/format";
import type { VaultFile } from "@/domain/vault";
import { FileIcon, FilePreview } from "@/components/vault/shared/FilePreview";
import styles from "./FileStep.module.css";
import { Icon } from "@/components/ui/base/Icon";

export function FileStep({ file, onFile }: { file: VaultFile | null; onFile: (f: VaultFile | null) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [viewing, setViewing] = useState(false);
  const take = (f: File | undefined) => {
    if (!f) return;
    try {
      onFile(fromFile(f));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That file couldn't be opened.");
    }
  };
  const [loading, setLoading] = useState<string | null>(null);
  const pickSample = async (s: Sample) => {
    setLoading(s.id);
    try {
      onFile(await loadSample(s));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That sample couldn't be loaded.");
    } finally {
      setLoading(null);
    }
  };

  return (
    <div className={styles.wrap}>
      {file ? (
        <div className={styles.picked}>
          <span className={styles.bigIcon}>
            <FileIcon kind={fileKind(file)} />
          </span>
          <div className={styles.meta}>
            <b>{file.name}</b>
            <span>{fileSize(file.size)}, ready to encrypt</span>
          </div>
          <div className={styles.actions}>
            <button type="button" className={cx(ui.btn, ui.primary, styles.change)} onClick={() => setViewing(true)}>
              View file
            </button>
            <button type="button" className={cx(ui.btn, ui.ghost, styles.change)} onClick={() => onFile(null)}>
              Change file
            </button>
          </div>
          <AnimatePresence>{viewing && <FilePreview file={file} note="not encrypted yet" onClose={() => setViewing(false)} />}</AnimatePresence>
        </div>
      ) : (
        <button
          type="button"
          className={cx(styles.drop, drag && styles.drag, error && styles.bad)}
          onClick={() => input.current?.click()}
          onDragOver={(e) => (e.preventDefault(), setDrag(true))}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            take(e.dataTransfer.files[0]);
          }}
        >
          <span className={styles.icon} aria-hidden="true">
            <Icon name="lock-outline" size={24} />
          </span>
          <strong>{drag ? "Drop it here" : "Choose a PDF"}</strong>
          <span className={styles.hint}>
            Use a sample PDF or a test file. The file is sent to the server for encryption.
          </span>
          {error && <span className={styles.error}>{error}</span>}
        </button>
      )}
      <input
        ref={input}
        type="file"
        accept="application/pdf,.pdf"
        hidden
        onChange={(e) => {
          take(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {!file && (
        <div className={styles.samples}>
          <span className={styles.label}>Or use a sample PDF</span>
          <div className={styles.row}>
            {SAMPLE_FILES.map((s) => (
              <button key={s.id} type="button" className={styles.sample} onClick={() => pickSample(s)} disabled={loading !== null} aria-busy={loading === s.id}>
                <FileIcon kind="pdf" small />
                <span>
                  <b>{s.label}</b>
                  <i>{loading === s.id ? "Loading…" : s.name}</i>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

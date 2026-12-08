"use client";

import { useEffect, useState } from "react";
import ui from "@/components/ui/base/primitives/primitives.module.css";
import { AlertIcon, CheckIcon, Icon, LockIcon } from "@/components/ui/base/Icon";
import { MathML, mi, mo, mtext } from "@/components/ui/math/MathML";
import type { Vault } from "@/hooks/useVault";
import { cx } from "@/lib/cx";
import { FileIcon } from "@/components/vault/shared/FilePreview";
import styles from "./TagCheck.module.css";

const STEPS = 3;
const STEP_MS = 900;

const gap = '<mspace width="0.3em"/>';
const UNLOCK_IN =
  `<msup>${mtext("AES-GCM")}<mrow>${mo("−")}<mn>1</mn></mrow></msup>` + mo("(") + [mi("K") + mo("′"), mi("C"), mtext("nonce"), mtext("tag")].join(mo(",")) + mo(")");
const UNLOCK_OUT = mo("→") + mtext("PDF") + gap + mtext("or") + gap + mo("⊥");

export function TagCheck({ vault }: { vault: Vault }) {
  const { vkey, result, file } = vault;
  const [shown, setShown] = useState(vault.restored ? STEPS : -1);
  useEffect(() => {
    if (shown < 0 || shown >= STEPS) return;
    const t = setTimeout(() => setShown((n) => n + 1), STEP_MS);
    return () => clearTimeout(t);
  }, [shown]);
  if (!vkey || !result) return null;
  const ok = result.ok;
  const name = file?.name ?? "the PDF";
  const done = shown >= STEPS;
  const steps = [
    { text: "Recompute the tag T′ from K′, C and the filename", good: true },
    { text: ok ? "T′ = T: the tag matches" : "T′ ≠ T: the tag doesn't match", good: ok },
    { text: ok ? "Decrypt C with K′" : "Stop: nothing is decrypted", good: ok },
  ];

  return (
    <section className={styles.card}>
      <div className={styles.flow}>
        <div className={styles.inputs}>
          <Box delay={0}>
            <span className={styles.key}>K′</span>
            <small>
              rebuilt from {result.have} share{result.have === 1 ? "" : "s"}
            </small>
          </Box>
          <Box delay={0.1}>
            <span className={styles.locked}>
              <FileIcon kind="pdf" small />
              <LockIcon size={14} className={styles.lockBadge} />
            </span>
            <b>{name}.locked</b>
            <small>nonce, ciphertext, tag</small>
          </Box>
        </div>

        <Arrow on delay={0.25} />

        <Box delay={0.35} className={styles.aes}>
          <b>AES-256-GCM</b>
          <span className={styles.math}>
            <MathML markup={UNLOCK_IN} label="AES-GCM inverse of K prime, C, nonce and tag" />
            <MathML markup={UNLOCK_OUT} label="gives the PDF, or refuses" />
          </span>
          {shown < 0 ? (
            <button className={cx(ui.btn, ui.primary, styles.run)} onClick={() => setShown(0)}>
              Decrypt with K′
            </button>
          ) : (
            <ol className={styles.steps}>
              {steps.slice(0, Math.min(shown + 1, STEPS)).map((st, i) => (
                <li key={i} className={cx(i < shown && (st.good ? styles.stepOk : styles.stepBad))}>
                  <span className={styles.mark}>{i < shown ? st.good ? <CheckIcon size={12} /> : <AlertIcon size={12} /> : <i className={styles.spin} />}</span>
                  {st.text}
                </li>
              ))}
            </ol>
          )}
        </Box>

        <Arrow on={done} bad={done && !ok} delay={0.55} />

        <Box delay={0.7} className={done ? (ok ? styles.good : styles.bad) : undefined}>
          <span className={styles.locked}>
            <FileIcon kind="pdf" small />
            {!done ? (
              <LockIcon size={14} className={styles.lockBadge} />
            ) : ok ? (
              <CheckIcon size={14} className={styles.okBadge} />
            ) : (
              <AlertIcon size={14} className={styles.badBadge} />
            )}
          </span>
          <b>{done && ok ? name : done ? "Stays locked" : "Still locked"}</b>
          <small>{!done ? "waiting for AES-GCM" : ok ? "tag matches, PDF opens" : "wrong key, tag doesn't match"}</small>
        </Box>
      </div>
    </section>
  );
}

function Box({ children, delay, className }: { children: React.ReactNode; delay: number; className?: string }) {
  return (
    <div className={cx(styles.box, className)}>
      {children}
    </div>
  );
}

function Arrow({ on, bad, delay }: { on?: boolean; bad?: boolean; delay: number }) {
  return (
    <span className={cx(styles.arrow, on && styles.on, bad && styles.arrowBad)} aria-hidden="true">
      <Icon name="arrow-long" className={styles.arrowIcon} />
    </span>
  );
}

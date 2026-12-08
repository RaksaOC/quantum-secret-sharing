"use client";

// AI-assisted (Claude): layout and animation refinements.

import { MotionConfig } from "motion/react";
import { useState } from "react";
import { Confirm } from "@/components/ui/overlays/Confirm";
import { SiteHeader } from "@/components/ui/navigation/SiteHeader";
import { Stepper } from "@/components/ui/navigation/Stepper";
import ui from "@/components/ui/base/primitives/primitives.module.css";
import { techFor } from "@/domain/layers";
import type { VaultFile } from "@/domain/vault";
import { STEPS, useVault } from "@/hooks/useVault";
import { DistributeStep } from "@/components/vault/3-distribute/DistributeStep";
import { EncryptStep } from "@/components/vault/2-encrypt/EncryptStep";
import { FileStep } from "@/components/vault/1-upload/FileStep";
import { KemStep } from "@/components/vault/5-ml-kem/KemStep";
import { LayerChips } from "@/components/vault/shell/LayerChips";
import { ReconstructStep } from "@/components/vault/6-reconstruct/ReconstructStep";
import { SessionBar } from "@/components/vault/shell/SessionBar";
import { SharesStep } from "@/components/vault/4-shares/SharesStep";
import { StepNav } from "@/components/vault/shared/StepNav";
import { TagCheck } from "@/components/vault/6-reconstruct/TagCheck";
import { UnlockStep } from "@/components/vault/7-unlock/UnlockStep";
import styles from "./VaultApp.module.css";

const EASE = [0.22, 1, 0.36, 1] as const;

const TITLE = ["Upload a PDF", "Encrypt the PDF", "Distribute the key", "Each participant's share", "Post-quantum key pairs", "Reconstruct the key", "Unlock the PDF"];

export function VaultApp() {
  const vault = useVault();
  const { step, go } = vault;
  const [ask, setAsk] = useState<{ file: VaultFile | null } | "start" | null>(null);
  const short = vault.sessionId?.slice(0, 8);
  const pickFile = (f: VaultFile | null) => (vault.sessionId ? setAsk({ file: f }) : vault.setFile(f));
  const confirmed = () => {
    if (ask === "start") vault.startOver();
    else if (ask) vault.setFile(ask.file);
    setAsk(null);
  };

  return (
    <MotionConfig reducedMotion="user" transition={{ duration: 0.4, ease: EASE }}>
      <div className={styles.shell}>
        <SiteHeader onBrand={() => go(0)} />
        <main className={styles.main}>
          <header className={styles.top}>
            <h1>Quantum Secret Sharing</h1>
            {vault.sessionId && <SessionBar id={vault.sessionId} onStartOver={() => setAsk("start")} />}
          </header>
          {vault.notice && <p className={styles.notice}>{vault.notice}</p>}
          <div id="vault-steps" className={styles.steps}>
            <Stepper
              steps={STEPS.map((s) => s.label)}
              current={step}
              reachable={vault.reachable}
              onGo={go}
              subs={vault.substeps}
              sub={vault.sub}
              subReachable={vault.subReachable}
            />
          </div>

          {vault.restoring ? (
            <p className={styles.restoring}>Restoring your session…</p>
          ) : (
            <section
              key={step}
              className={styles.step}
            >
              <div className={styles.stepHead}>
                <LayerChips techs={techFor(step, vault.sub, vault.cfg.rule)} />
                <h2>{TITLE[step]}</h2>
                {vault.substeps[step] && (
                  <span key={vault.sub} className={styles.kicker}>
                    {step + 1}.{vault.sub + 1}, {vault.substeps[step]![vault.sub]}
                  </span>
                )}
              </div>

              {step === 0 && (
                <>
                  <FileStep file={vault.file} onFile={pickFile} />
                  <StepNav next={vault.next} disabled={!vault.canNext} />
                </>
              )}
              {step === 1 && (
                <>
                  <EncryptStep vault={vault} />
                  <StepNav onBack={vault.back} next={vault.next} nextLabel={vault.sub === 0 ? "Lock the PDF" : "Distribute the key"} disabled={!vault.canNext} />
                </>
              )}
              {step === 2 && (
                <>
                  <DistributeStep vault={vault} />
                </>
              )}
              {step === 3 && (
                <>
                  <SharesStep vault={vault} />
                  <StepNav
                    onBack={vault.back}
                    next={vault.next}
                    nextLabel={
                      vault.sub < (vault.substeps[3]?.length ?? 1) - 1 ? (vault.cfg.rule === "all" ? ["The mask M", "The shares"][vault.sub] : "The shares") : "ML-KEM key pairs"
                    }
                  />
                </>
              )}
              {step === 4 && (
                <>
                  <KemStep vault={vault} />
                  <StepNav
                    onBack={vault.back}
                    next={vault.next}
                    nextLabel={["Swap public keys", vault.cfg.rule === "all" ? "The way back" : "Send the shares out", "Reconstruct the key"][vault.sub]}
                    disabled={!vault.canNext}
                  />
                </>
              )}
              {step === 5 && (
                <>
                  {vault.sub === 0 ? <ReconstructStep vault={vault} /> : <TagCheck vault={vault} />}
                  <StepNav onBack={vault.back} next={vault.next} nextLabel={vault.sub === 0 ? "Test K′" : "Unlock the PDF"} disabled={!vault.canNext} />
                </>
              )}
              {step === 6 && (
                <>
                  <UnlockStep vault={vault} />
                  <StepNav
                    onBack={vault.back}
                    extra={
                      <button className={ui.textBtn} onClick={() => setAsk("start")}>
                        Start over
                      </button>
                    }
                  />
                </>
              )}
            </section>
          )}
        </main>
        <Confirm
          open={ask !== null}
          title={ask === "start" ? "Start over?" : ask?.file ? "Use a different PDF?" : "Change the PDF?"}
          confirm={ask === "start" ? "Start over" : ask?.file ? "Use this PDF" : "Change file"}
          onConfirm={confirmed}
          onCancel={() => setAsk(null)}
        >
          <p>
            {ask === "start" ? "" : "A new PDF starts a new session. "}
            Session <code>{short}</code> is deleted with its encrypted PDF, shares and keys. This can&apos;t be undone.
          </p>
        </Confirm>
      </div>
    </MotionConfig>
  );
}

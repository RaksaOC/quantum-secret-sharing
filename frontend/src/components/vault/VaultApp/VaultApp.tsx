"use client";

import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { useCallback, useEffect, useState } from "react";
// Footer ("How it works · Demo · simulated") hidden; the tour stays at /tour and in SiteFooter.
// import { SiteFooter } from "@/components/ui/SiteFooter";
import { Confirm } from "@/components/ui/Confirm";
import { SiteHeader } from "@/components/ui/SiteHeader";
import { Stepper } from "@/components/ui/Stepper";
import ui from "@/components/ui/primitives/primitives.module.css";
import { techFor } from "@/domain/layers";
import type { VaultFile } from "@/domain/vault";
import { STEPS, useVault } from "@/hooks/useVault";
import { cx } from "@/lib/cx";
import { DistributeStep } from "../DistributeStep";
import { EncryptStep } from "../EncryptStep";
import { FileStep } from "../FileStep";
import { HoldingsButton, HoldingsDock } from "../HoldingsPanel";
import { KemStep } from "../KemStep";
import { LayerChips } from "../LayerChips";
import { ReconstructStep } from "../ReconstructStep";
import { SessionBar } from "../SessionBar";
import { SharesStep } from "../SharesStep";
import { StepNav } from "../StepNav";
import { TagCheck } from "../TagCheck";
import { UnlockStep } from "../UnlockStep";
import styles from "./VaultApp.module.css";

const EASE = [0.22, 1, 0.36, 1] as const;

const TITLE = ["Upload a PDF", "Encrypt the PDF", "Distribute the key", "Each participant's share", "Post-quantum key pairs", "Reconstruct the key", "Unlock the PDF"];

export function VaultApp() {
  const vault = useVault();
  const [dock, setDock] = useState(false);
  // The guide opens by itself at step 1 on a wide screen (on a phone it would cover the page).
  useEffect(() => {
    if (vault.step === 0 && window.matchMedia("(min-width: 761px)").matches) setDock(true);
  }, [vault.step]);
  const closeDock = useCallback(() => setDock(false), []);
  const { step, go } = vault;
  /** what to confirm: starting over, or a different PDF (which starts a new session) */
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
      <div className={cx(styles.shell, dock && styles.docked)}>
        <SiteHeader onBrand={() => go(0)} actions={<HoldingsButton vault={vault} open={dock} onToggle={() => setDock(!dock)} />} />
        <main className={styles.main}>
          <header className={styles.top}>
            <h1>Quantum Secret Sharing</h1>
            {vault.sessionId && <SessionBar id={vault.sessionId} onStartOver={() => setAsk("start")} />}
          </header>
          {vault.notice && <p className={styles.notice}>{vault.notice}</p>}
          {vault.source === "mock" && (
            <p className={styles.mockBanner}>
              <strong>Mock mode.</strong> The vault uses simulated results in your browser.
            </p>
          )}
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
            <AnimatePresence mode="wait" initial={false}>
              <motion.section
                key={step}
                className={styles.step}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.3 }}
              >
                <div className={styles.stepHead}>
                  <LayerChips techs={techFor(step, vault.sub, vault.cfg.rule)} />
                  <h2>{TITLE[step]}</h2>
                  {vault.substeps[step] && (
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span key={vault.sub} className={styles.kicker} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
                        {step + 1}.{vault.sub + 1} · {vault.substeps[step]![vault.sub]}
                      </motion.span>
                    </AnimatePresence>
                  )}
                </div>

                {step === 0 && (
                  <>
                    <FileStep file={vault.file} onFile={pickFile} source={vault.source} />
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
              </motion.section>
            </AnimatePresence>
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
        {/* <SiteFooter /> */}
        <HoldingsDock vault={vault} open={dock} onClose={closeDock} />
      </div>
    </MotionConfig>
  );
}

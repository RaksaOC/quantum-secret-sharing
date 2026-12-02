"use client";

import { AnimatePresence, MotionConfig, motion } from "motion/react";
// Footer ("How it works · Demo · simulated") hidden; the tour stays at /tour and in SiteFooter.
// import { SiteFooter } from "@/components/ui/SiteFooter";
import { SiteHeader } from "@/components/ui/SiteHeader";
import { Stepper } from "@/components/ui/Stepper";
import ui from "@/components/ui/primitives/primitives.module.css";
import { techFor } from "@/domain/layers";
import { STEPS, useVault } from "@/hooks/useVault";
import { DistributeStep } from "../DistributeStep";
import { EncryptStep } from "../EncryptStep";
import { FileStep } from "../FileStep";
import { LayerChips } from "../LayerChips";
import { ReconstructStep } from "../ReconstructStep";
import { SharesStep } from "../SharesStep";
import { StepNav } from "../StepNav";
import { UnlockStep } from "../UnlockStep";
import styles from "./VaultApp.module.css";

const EASE = [0.22, 1, 0.36, 1] as const;

const INTRO: { title: string; lead: string }[] = [
  { title: "Upload a PDF", lead: "Choose a sample or a test document for the vault." },
  { title: "Encrypt the PDF", lead: "A random 256-bit key K, drawn from the quantum random number generator, locks the file with AES-256-GCM." },
  { title: "Distribute the key", lead: "Watch the GHZ rounds one by one: which are kept, which become tests, and how a mismatched test exposes a spy." },
  { title: "Each participant's share", lead: "One classical share each. No single share is enough to rebuild K." },
  { title: "Reconstruct the key", lead: "The participants send their shares back, sealed with ML-KEM, and combine them to recover K." },
  { title: "Unlock the PDF", lead: "The rebuilt key decrypts the document, ready to preview or download. Every attempt is logged." },
];

export function VaultApp() {
  const vault = useVault();
  const { step, go } = vault;

  return (
    <MotionConfig reducedMotion="user" transition={{ duration: 0.4, ease: EASE }}>
      <div className={styles.shell}>
        <SiteHeader onBrand={vault.restart} />
        <main className={styles.main}>
          <header className={styles.top}>
            <h1>Quantum Secret Sharing</h1>
          </header>
          {vault.source === "mock" && (
            <p className={styles.mockBanner}>
              <strong>Mock mode.</strong> The vault uses simulated results in your browser.
            </p>
          )}
          <div id="vault-steps" className={styles.steps}>
            <Stepper steps={STEPS.map((s) => s.label)} current={step} reachable={vault.reachable} onGo={go} />
          </div>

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
                <LayerChips techs={techFor(step, vault.cfg.rule)} />
                <h2>{INTRO[step].title}</h2>
                <p>{INTRO[step].lead}</p>
              </div>

              {step === 0 && (
                <>
                  <FileStep file={vault.file} onFile={vault.setFile} source={vault.source} />
                  <StepNav next={() => go(1)} disabled={!vault.file} />
                </>
              )}
              {step === 1 && (
                <>
                  <EncryptStep vault={vault} />
                  <StepNav onBack={() => go(0)} next={() => go(2)} nextLabel="Distribute the key" disabled={!vault.vkey} />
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
                  <StepNav onBack={() => go(2)} next={() => go(4)} nextLabel="Reconstruct the key" />
                </>
              )}
              {step === 4 && (
                <>
                  <ReconstructStep vault={vault} />
                  <StepNav onBack={() => go(3)} next={() => go(5)} nextLabel="Unlock the PDF" disabled={!vault.result?.ok} />
                </>
              )}
              {step === 5 && (
                <>
                  <UnlockStep vault={vault} />
                  <StepNav
                    onBack={() => go(4)}
                    extra={
                      <button className={ui.textBtn} onClick={vault.restart}>
                        Start over
                      </button>
                    }
                  />
                </>
              )}
            </motion.section>
          </AnimatePresence>
        </main>
        {/* <SiteFooter /> */}
      </div>
    </MotionConfig>
  );
}

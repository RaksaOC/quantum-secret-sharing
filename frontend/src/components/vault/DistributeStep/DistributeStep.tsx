"use client";

import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ui from "@/components/ui/primitives/primitives.module.css";
import { cx } from "@/lib/cx";
import { THRESHOLD, summarise } from "@/domain/protocol";
import type { Vault } from "@/hooks/useVault";
import { ErrorGauge } from "../ErrorGauge";
import { NetworkDiagram, RESULT_AT } from "../NetworkDiagram";
import { RoundExplorer } from "../RoundExplorer";
import { RoundMap } from "../RoundMap";
import { StepNav } from "../StepNav";
import { VaultSetup } from "../VaultSetup";
import styles from "./DistributeStep.module.css";

const TOTAL_ROUNDS = 1024;

/** Rounds per second. Up to DETAIL_MAX each round plays stage by stage. */
const SPEEDS = [0.1, 0.2, 0.5, 1, 2, 5, 10, 25, 50, 100, 250];
const DETAIL_MAX = 1;
const START_SPEED = 1; // 0.2 rounds/s: 5 s per round, 1 s per stage

const speedText = (s: number) => (s < 1 ? `${1 / s} s per round` : `${s} round${s === 1 ? "" : "s"} / s`);

/** Step 3 (quantum): play the (simulated) GHZ secret-sharing rounds one by one and check the test rounds for a spy. */
export function DistributeStep({ vault }: { vault: Vault }) {
  const { cfg, dist } = vault;
  const [pos, setPos] = useState(dist ? TOTAL_ROUNDS : 0); // rounds played, fractional part = progress through the current round
  const [playing, setPlaying] = useState(false);
  const [speedIdx, setSpeedIdx] = useState(START_SPEED);
  const [finished, setFinished] = useState(!!dist);
  const speed = SPEEDS[speedIdx];
  const speedRef = useRef(speed);
  speedRef.current = speed;

  useEffect(() => {
    if (!dist) {
      setPos(0);
      setPlaying(false);
      setFinished(false);
    }
  }, [dist]);

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      setPos((p) => Math.min(TOTAL_ROUNDS, p + dt * speedRef.current));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  const cur = Math.min(TOTAL_ROUNDS - 1, Math.floor(pos));
  const detailed = playing && speed <= DETAIL_MAX && pos < TOTAL_ROUNDS;
  const phase = detailed ? pos - Math.floor(pos) : 1;
  const counted = dist ? cur + (phase >= RESULT_AT ? 1 : 0) : 0;
  const atEnd = counted >= TOTAL_ROUNDS;

  useEffect(() => {
    if (pos >= TOTAL_ROUNDS) setPlaying(false);
    if (atEnd) setFinished(true);
  }, [pos, atEnd]);

  const seen = useMemo(() => (dist ? summarise(dist.rounds.slice(0, counted), cfg) : null), [dist, counted, cfg]);

  const start = () => {
    vault.distributeKey();
    setPos(0);
    setFinished(false);
    setPlaying(true);
  };
  const jump = useCallback((i: number) => {
    setPlaying(false);
    setPos(Math.max(0, Math.min(TOTAL_ROUNDS - 1, i)));
  }, []);
  const toggle = () => {
    if (playing) return setPlaying(false);
    setPos(atEnd ? 0 : phase >= 1 && pos > 0 ? Math.min(TOTAL_ROUNDS - 1, cur + 1) : pos);
    setPlaying(true);
  };
  const skip = () => {
    setPlaying(false);
    setPos(TOTAL_ROUNDS);
  };

  const round = dist?.rounds[cur] ?? null;

  return (
    <>
      <div className={styles.grid}>
        <section className={styles.stage}>
          <NetworkDiagram
            holders={cfg.holders}
            eve={cfg.eve}
            live={playing && !detailed}
            failed={atEnd && dist?.aborted}
            round={dist && !(playing && !detailed) ? round : null}
            phase={phase}
          />
          {dist && seen ? (
            <div className={styles.live}>
                    <div className={styles.stats}>
                      <Stat label="Rounds" value={`${counted}`} sub={`of ${TOTAL_ROUNDS}`} />
                      <Stat label="Kept" value={`${seen.kept}`} sub="even Y count" />
                      <Stat label="Tests" value={`${seen.checks}`} sub={`${seen.errors} mismatched`} />
                    </div>
                    <ErrorGauge rate={seen.errorRate} checks={seen.checks} />
                    <p className={styles.eq}>
                      <code>
                        e = mismatched tests ÷ tests = {seen.errors} ÷ {seen.checks || 0}
                      </code>
                    </p>
                    {seen.mermin && seen.checks > 0 && (
                      <p className={styles.eq} title="Mermin check: classical correlations can't go above the classical limit. A measuring spy pulls S down to it.">
                        <code>
                          Mermin S ≈ {seen.mermin.S.toFixed(1)} · quantum ≤ {seen.mermin.quantum}, classical ≤ {seen.mermin.classical}
                          {seen.mermin.S > seen.mermin.classical ? " → quantum" : " → looks classical"}
                        </code>
                      </p>
                    )}
                    <RoundMap rounds={dist.rounds} counted={counted} current={cur} onPick={jump} />
            </div>
          ) : (
            <ul className={styles.facts}>
              <li>
                <b>Each round</b> the vault makes one GHZ state, (|0…0⟩ + |1…1⟩)/√2, over {cfg.holders.length + 1} qubits and sends one to each participant.
                Everyone measures in a random basis, X or Y.
              </li>
              <li>
                <b>Kept rounds</b> (an even number of Y bases) give linked results that build the shares. 1 in 4 kept rounds is a <b>test round</b> whose
                results are compared in public.
              </li>
              <li>
                <b>Why quantum?</b> A qubit can&apos;t be copied. Anyone who measures it on the way breaks the GHZ link, so about 25% of test rounds
                disagree. Above {THRESHOLD * 100}% the key is not shared.
              </li>
              <li>
                Press <b>Distribute the key</b> to watch it round by round. The first rounds play slowly, one stage at a time.
              </li>
            </ul>
          )}
        </section>

        <section className={styles.panel}>
          <AnimatePresence>
            {atEnd && dist && (
              <motion.div
                className={cx(styles.verdict, dist.aborted ? styles.bad : styles.good)}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
              >
                {dist.reason === "ok" && (
                  <>
                    <b>Distribution accepted</b>
                    <p>
                      e = {(dist.errorRate * 100).toFixed(1)}%, under the {THRESHOLD * 100}% limit, so nobody was listening. Each participant now holds a share
                      of K.
                    </p>
                  </>
                )}
                {dist.reason === "spy" && (
                  <>
                    <b>Eavesdropper detected · aborted</b>
                    <p>
                      e = {(dist.errorRate * 100).toFixed(1)}%, close to the 25% a measuring spy causes. The distribution is aborted, so no shares are handed
                      out and Eve learns nothing.
                    </p>
                    <div className={styles.actions}>
                      <button className={cx(ui.btn, ui.primary)} onClick={() => vault.setChannel("normal")}>
                        Remove the spy
                      </button>
                      <button className={cx(ui.btn, ui.ghost)} onClick={start}>
                        Try again
                      </button>
                    </div>
                  </>
                )}
                {dist.reason === "noise" && (
                  <>
                    <b>Too noisy to trust · aborted</b>
                    <p>
                      e = {(dist.errorRate * 100).toFixed(1)}%, over {THRESHOLD * 100}%. Noise and a spy look the same, so the protocol plays safe and aborts.
                    </p>
                    <div className={styles.actions}>
                      <button className={cx(ui.btn, ui.primary)} onClick={() => vault.setChannel("normal")}>
                        Use a clean channel
                      </button>
                      <button className={cx(ui.btn, ui.ghost)} onClick={start}>
                        Try again
                      </button>
                    </div>
                  </>
                )}
              </motion.div>
            )}
          </AnimatePresence>
          {!dist ? (
            <div className={styles.intro}>
              <VaultSetup vault={vault} />
              <button className={cx(ui.btn, ui.primary, styles.go)} onClick={start} disabled={cfg.holders.some((h) => !h.name.trim())}>
                Distribute the key
              </button>
            </div>
          ) : (
            seen && (
              <div className={styles.live}>
                <div className={styles.controls}>
                  <div className={styles.transport}>
                    <button className={cx(ui.btn, ui.primary, styles.play)} onClick={toggle}>
                      {playing ? "Pause" : atEnd ? "Replay" : "Play"}
                    </button>
                    <button className={cx(ui.btn, ui.ghost, styles.icon)} onClick={() => jump(cur - 1)} disabled={cur === 0} aria-label="Previous round">
                      ‹
                    </button>
                    <button className={cx(ui.btn, ui.ghost, styles.icon)} onClick={() => jump(cur + 1)} disabled={cur >= TOTAL_ROUNDS - 1} aria-label="Next round">
                      ›
                    </button>
                    <button className={cx(ui.textBtn, styles.skip)} onClick={skip} disabled={atEnd}>
                      Skip to the end
                    </button>
                  </div>
                  <div className={styles.sliders}>
                    <label className={styles.slider}>
                      <span>
                        Round <b>{cur + 1}</b> of {TOTAL_ROUNDS}
                      </span>
                      <input type="range" min={1} max={TOTAL_ROUNDS} value={cur + 1} onChange={(e) => jump(Number(e.target.value) - 1)} />
                    </label>
                    <label className={styles.slider}>
                      <span>
                        Speed <b className={styles.plain}>{speedText(speed)}</b>
                      </span>
                      <input type="range" min={0} max={SPEEDS.length - 1} step={1} value={speedIdx} onChange={(e) => setSpeedIdx(Number(e.target.value))} />
                    </label>
                  </div>
                  <p className={styles.hint}>
                    {speed <= DETAIL_MAX
                      ? "Slow enough to play every stage of each round. Speed up once it makes sense."
                      : "Too fast to show the stages. Pause, or click a square below, to see any round in full."}
                  </p>
                </div>
                {round && <RoundExplorer round={round} total={TOTAL_ROUNDS} holders={cfg.holders} eve={cfg.eve} phase={phase} />}
              </div>
            )
          )}

        </section>
      </div>
      <StepNav onBack={() => vault.go(1)} next={() => vault.go(3)} nextLabel="See the shares" disabled={!finished || !vault.shares} />
    </>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className={styles.stat}>
      <span>{label}</span>
      <b>{value}</b>
      <i>{sub}</i>
    </div>
  );
}

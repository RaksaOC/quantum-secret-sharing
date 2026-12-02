"use client";

import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MathML, frac, mi, mn, mo, msub, mtext } from "@/components/ui/MathML";
import { keyMaterial, matchesShares } from "@/domain/keyMaterial";
import ui from "@/components/ui/primitives/primitives.module.css";
import { cx } from "@/lib/cx";
import { KEY_BITS, THRESHOLD, summarise } from "@/domain/protocol";
import type { Vault } from "@/hooks/useVault";
import { ErrorGauge } from "../ErrorGauge";
import { RESULT_AT } from "../NetworkDiagram";
import { RoundExplorer } from "../RoundExplorer";
import { BitString } from "../BitString";
import { HolderAvatar, holderColor } from "../HolderAvatar";
import { BuiltBits } from "../PersonBits";
import { RoundFunnel } from "../RoundFunnel";
import { RoundMap } from "../RoundMap";
import { StepNav } from "../StepNav";
import { GhzCircuit } from "../GhzCircuit";
import { VaultSetup } from "../VaultSetup";
import styles from "./DistributeStep.module.css";

/** Rounds per second. Up to DETAIL_MAX each round plays stage by stage. */
const SPEEDS = [0.1, 0.2, 0.5, 1, 2, 5, 10, 25, 50, 100, 250];
const DETAIL_MAX = 1;
const ONE_ROUND = 1; // 3.2: 0.2 rounds/s, 1 s per stage
const MANY = SPEEDS.length - 1; // 3.3: the fastest, 250 rounds/s
const END_OF_FIRST = 1 - 1e-6;
const NEXT_LABEL = ["One round", "All rounds", "Check for a spy", "See the shares"];
const NEAR_QUANTUM = 0.9; // Mermin S within 10% of the quantum maximum counts as "holds"


/**
 * Step 3 (quantum), in four small steps:
 * 3.1 entangle (the GHZ circuit, and who takes part) → 3.2 measure one round, stage by stage →
 * 3.3 all the rounds, fast → 3.4 check the test rounds for a spy.
 */
export function DistributeStep({ vault }: { vault: Vault }) {
  const { cfg, dist, sub, setSub } = vault;
  const total = dist?.rounds.length ?? 0;
  const [pos, setPos] = useState(total); // rounds played, fractional part = progress through the current round
  const posRef = useRef(pos);
  /** Every jump goes through here, so a frame of the play loop can't write an old position back. */
  const seek = useCallback((p: number) => {
    posRef.current = p;
    setPos(p);
  }, []);
  const [stopAt, setStopAt] = useState(total);
  const [playing, setPlaying] = useState(false);
  const [speedIdx, setSpeedIdx] = useState(MANY);
  const speed = SPEEDS[speedIdx];
  const speedRef = useRef(speed);
  speedRef.current = speed;

  // A new setup throws the rounds away: back to 3.1.
  useEffect(() => {
    if (!dist) {
      setPlaying(false);
      seek(0);
      if (sub > 0) setSub(0);
    }
  }, [dist, sub, setSub, seek]);

  // Entering a small step sets up its playback.
  useEffect(() => {
    if (!dist) return;
    const n = dist.rounds.length;
    if (sub === 1) {
      setSpeedIdx(ONE_ROUND);
      seek(0);
      setStopAt(END_OF_FIRST);
      setPlaying(true);
    } else if (sub === 2) {
      setSpeedIdx(MANY);
      seek(1);
      setStopAt(n);
      setPlaying(true);
    } else if (sub === 3) {
      setPlaying(false);
      seek(n);
      setStopAt(n);
    }
  }, [sub, dist, seek]);


  // One state update per frame; the loop stops itself at stopAt.
  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const next = Math.min(stopAt, posRef.current + dt * speedRef.current);
      posRef.current = next;
      setPos(next);
      if (next >= stopAt) setPlaying(false);
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, stopAt]);

  const cur = Math.max(0, Math.min(total - 1, Math.floor(pos)));
  const detailed = playing && speed <= DETAIL_MAX && pos < stopAt;
  const phase = detailed ? pos - Math.floor(pos) : 1;
  const counted = dist ? Math.min(total, cur + (phase >= RESULT_AT ? 1 : 0)) : 0;
  const seen = useMemo(() => (dist ? summarise(dist.rounds.slice(0, counted), cfg) : null), [dist, counted, cfg]);

  const start = async () => {
    if (await vault.distributeKey()) setSub(1);
  };
  const jump = useCallback(
    (i: number) => {
      setPlaying(false);
      seek(Math.max(0, Math.min(total - 1, i)));
    },
    [total, seek],
  );
  /** 3.2: play round i slowly, stage by stage. */
  const playOne = (i: number) => {
    setSpeedIdx(ONE_ROUND);
    seek(i);
    setStopAt(i + END_OF_FIRST);
    setPlaying(true);
  };

  const round = dist?.rounds[cur] ?? null;
  // Each person's bits from the key rounds, shown only when they rebuild the exact shares the vault handed out.
  const km = useMemo(() => {
    if (!dist || !vault.vkey || !vault.shares || cfg.rule !== "all") return null;
    const m = keyMaterial(dist, cfg.holders.length, vault.vkey.key);
    return m && matchesShares(m, vault.shares, cfg.holders.map((h) => h.id)) ? m : null;
  }, [dist, vault.vkey, vault.shares, cfg]);
  const busy = vault.busy === "distribute";
  const link = seen?.worstLink ?? null;
  const linkName = link && (cfg.holders[link.holder - 1]?.name || "a holder");
  const tests = link ?? { checks: seen?.checks ?? 0, errors: seen?.errors ?? 0 };
  const rate = tests.checks ? tests.errors / tests.checks : 0;
  const undelivered = !!dist?.run?.links?.some((l) => l.accepted && !l.delivered);
  const fast = playing && !detailed;

  return (
    <>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={dist ? sub : 0} className={styles.grid} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
          {/* 3.1 Entangle */}
          {(!dist || sub === 0) && (
            <>
              <section className={styles.stage}>
                <span className={ui.label}>The circuit, run on Qiskit Aer</span>
                <GhzCircuit holders={cfg.holders} rule={cfg.rule} eve={cfg.eve} />
              </section>
              <section className={styles.panel}>
                <div className={styles.intro}>
                  <VaultSetup vault={vault} />
                  <button className={cx(ui.btn, ui.primary, styles.go)} onClick={start} disabled={busy || cfg.holders.some((h) => !h.name.trim())}>
                    {!busy ? "Measure one round" : vault.source === "api" ? "Running the rounds on Qiskit Aer…" : "Running the rounds…"}
                  </button>
                </div>
              </section>
            </>
          )}

          {/* 3.2 One round, stage by stage */}
          {dist && sub === 1 && round && (
            <>
              <section className={styles.stage}>
                <span className={ui.label}>The circuit, one round</span>
                <GhzCircuit holders={cfg.holders} rule={cfg.rule} eve={cfg.eve} round={round} phase={phase} />
              </section>
              <section className={styles.panel}>
                <RoundExplorer round={round} total={total} holders={cfg.holders} eve={cfg.eve} phase={phase} />
                <div className={styles.actions}>
                  <button className={cx(ui.btn, ui.primary)} onClick={() => setSub(2)}>
                    Measure all {total.toLocaleString()} rounds
                  </button>
                  <button className={cx(ui.btn, ui.ghost)} onClick={() => playOne(cur + 1)} disabled={playing || cur >= total - 1}>
                    Next round
                  </button>
                  <button className={cx(ui.textBtn, styles.skip)} onClick={() => playOne(cur)} disabled={playing}>
                    Replay
                  </button>
                </div>
              </section>
            </>
          )}

          {/* 3.3 All the rounds */}
          {dist && sub === 2 && seen && (
            <>
              {cfg.rule === "all" && (
                <div className={styles.full}>
                  <BuiltBits rounds={dist.rounds.slice(0, counted)} holders={cfg.holders} target={KEY_BITS} />
                </div>
              )}
              <section className={styles.stage}>
                {round && <GhzCircuit holders={cfg.holders} rule={cfg.rule} eve={cfg.eve} round={round} phase={phase} fast={fast} />}
                <div className={styles.live}>
                  <div className={styles.stats}>
                    <Stat label="Rounds" value={`${counted}`} sub={`of ${total}`} />
                    <Stat label="Kept" value={`${seen.kept}`} sub="even Y count" />
                    <Stat label="Tests" value={`${seen.checks}`} sub="1 in 4 kept" />
                  </div>
                  <RoundMap rounds={dist.rounds} counted={counted} current={cur} onPick={jump} />
                </div>
              </section>
              <section className={styles.panel}>
                {round && !fast && <RoundExplorer round={round} total={total} holders={cfg.holders} eve={cfg.eve} phase={phase} />}
                <button className={cx(ui.btn, ui.primary, styles.go)} onClick={() => setSub(3)}>
                  Check for a spy
                </button>
              </section>
            </>
          )}

          {/* 3.4 Check the tests */}
          {dist && sub === 3 && seen && (
            <div className={styles.split}>
              <div className={styles.col}>
              <section className={styles.stage}>
                <span className={ui.label}>Where the rounds went</span>
                <RoundFunnel total={counted} kept={seen.kept} tests={seen.checks} broken={seen.errors} />
                <div className={styles.formulas}>
                  <div className={cx(styles.formula, rate > THRESHOLD ? styles.fBad : styles.fOk)}>
                    <span className={ui.label}>Error rate{linkName ? ` · ${linkName}'s link` : ""}</span>
                    <MathML
                      label={`e equals broken tests over tests, ${tests.errors} over ${tests.checks}, ${(rate * 100).toFixed(1)} percent`}
                      markup={
                        mi("e") +
                        mo("=") +
                        frac(mtext("broken"), mtext("tests")) +
                        mo("=") +
                        frac(mn(tests.errors), mn(tests.checks)) +
                        mo("=") +
                        mn(`${(rate * 100).toFixed(1)}%`)
                      }
                    />
                    <small>
                      {rate > THRESHOLD ? "above" : "within"} the {THRESHOLD * 100}% limit · a spy gives about 25%
                    </small>
                  </div>
                  {cfg.rule === "all" && seen.checks > 0 && (
                    <div className={cx(styles.formula, seen.mermin.S >= NEAR_QUANTUM * seen.mermin.quantum ? styles.fOk : styles.fBad)}>
                      <span className={ui.label}>Mermin test</span>
                      <MathML
                        label={`S is about ${seen.mermin.S.toFixed(2)}; classical at most ${seen.mermin.classical}, quantum at most ${seen.mermin.quantum}`}
                        markup={
                          seen.mermin.S > seen.mermin.classical
                            ? mn(seen.mermin.classical) + mo("<") + mi("S") + mo("=") + mn(seen.mermin.S.toFixed(2)) + mo("≤") + mn(seen.mermin.quantum)
                            : mi("S") + mo("=") + mn(seen.mermin.S.toFixed(2)) + mo("≤") + mn(seen.mermin.classical)
                        }
                      />
                      <small>
                        {seen.mermin.S >= NEAR_QUANTUM * seen.mermin.quantum
                          ? `close to the quantum ${seen.mermin.quantum}: the GHZ link holds`
                          : seen.mermin.S > seen.mermin.classical
                            ? `above classical ${seen.mermin.classical} but well below ${seen.mermin.quantum}: the link is damaged`
                            : `no more than classical ${seen.mermin.classical}: looks classical`}
                      </small>
                    </div>
                  )}
                </div>
                <ErrorGauge rate={rate} checks={tests.checks} />
              </section>
                <div className={cx(styles.verdict, dist.aborted ? styles.bad : styles.good)}>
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
                        <button className={cx(ui.btn, ui.ghost)} onClick={start} disabled={busy}>
                          Try again
                        </button>
                      </div>
                    </>
                  )}
                  {dist.reason === "noise" && (
                    <>
                      <b>Too noisy to trust · aborted</b>
                      <p>
                        e = {(dist.errorRate * 100).toFixed(1)}%.{" "}
                        {undelivered
                          ? "The test passed, but noise left the two ends of a link with different keys, so a share can't be delivered."
                          : `Over ${THRESHOLD * 100}%. Noise and a spy look the same, so the protocol plays safe and aborts.`}
                      </p>
                      <div className={styles.actions}>
                        <button className={cx(ui.btn, ui.primary)} onClick={() => vault.setChannel("normal")}>
                          Use a clean channel
                        </button>
                        <button className={cx(ui.btn, ui.ghost)} onClick={start} disabled={busy}>
                          Try again
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
              <div className={styles.col}>
                {!dist.aborted && km && (
                  <div className={styles.collected}>
                    <span className={ui.label}>What each person collected · {km.K.length} key rounds</span>
                    {cfg.holders.map((h, i) => (
                      <div key={h.id} className={styles.person}>
                        <HolderAvatar holder={h} color={holderColor(cfg.holders, h.id)} size={26} />
                        <MathML className={styles.personMath} label={`r${i + 1}`} markup={msub(mi("r"), mn(i + 1))} />
                        <BitString bits={km.r[i]} color={holderColor(cfg.holders, h.id)} />
                      </div>
                    ))}
                    <div className={cx(styles.person, styles.sumRow)}>
                      <span className={styles.vaultDot}>V</span>
                      <MathML className={styles.personMath} label="R" markup={mi("R")} />
                      <BitString bits={km.R} color="var(--ink)" />
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </motion.div>
      </AnimatePresence>
      {vault.error && (
        <p className={styles.error} role="alert">
          {vault.error}
        </p>
      )}
      <StepNav onBack={vault.back} next={vault.next} nextLabel={NEXT_LABEL[dist ? sub : 0]} disabled={!vault.canNext} />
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

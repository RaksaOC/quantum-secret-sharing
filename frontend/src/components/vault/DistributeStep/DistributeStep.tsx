"use client";

import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ui from "@/components/ui/primitives/primitives.module.css";
import { cx } from "@/lib/cx";
import { THRESHOLD, summarise, type Distribution } from "@/domain/protocol";
import type { VaultConfig } from "@/domain/vault";
import type { Vault } from "@/hooks/useVault";
import { ErrorGauge } from "../ErrorGauge";
import { Facts, type Fact } from "../Facts";
import { NetworkDiagram, RESULT_AT } from "../NetworkDiagram";
import { RoundExplorer } from "../RoundExplorer";
import { RoundMap } from "../RoundMap";
import { StepNav } from "../StepNav";
import { VaultSetup } from "../VaultSetup";
import styles from "./DistributeStep.module.css";

/** Rounds per second. Up to DETAIL_MAX each round plays stage by stage. */
const SPEEDS = [0.1, 0.2, 0.5, 1, 2, 5, 10, 25, 50, 100, 250];
const DETAIL_MAX = 1;
const START_SPEED = 1; // 0.2 rounds/s: 5 s per round, 1 s per stage

const speedText = (s: number) => (s < 1 ? `${1 / s} s per round` : `${s} round${s === 1 ? "" : "s"} / s`);

/** Step 3 (quantum): play the GHZ secret-sharing rounds one by one and check the test rounds for a spy. */
export function DistributeStep({ vault }: { vault: Vault }) {
  const { cfg, dist } = vault;
  const total = dist?.rounds.length ?? 0;
  const [pos, setPos] = useState(total); // rounds played, fractional part = progress through the current round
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
      setPos((p) => Math.min(total, p + dt * speedRef.current));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, total]);

  const cur = Math.max(0, Math.min(total - 1, Math.floor(pos)));
  const detailed = playing && speed <= DETAIL_MAX && pos < total;
  const phase = detailed ? pos - Math.floor(pos) : 1;
  const counted = dist ? cur + (phase >= RESULT_AT ? 1 : 0) : 0;
  const atEnd = !!dist && counted >= total;

  useEffect(() => {
    if (dist && pos >= total) setPlaying(false);
    if (atEnd) setFinished(true);
  }, [dist, pos, total, atEnd]);

  const seen = useMemo(() => (dist ? summarise(dist.rounds.slice(0, counted), cfg) : null), [dist, counted, cfg]);

  const start = async () => {
    if (!(await vault.distributeKey())) return;
    setPos(0);
    setFinished(false);
    setPlaying(true);
  };
  const jump = useCallback(
    (i: number) => {
      setPlaying(false);
      setPos(Math.max(0, Math.min(total - 1, i)));
    },
    [total],
  );
  const toggle = () => {
    if (playing) return setPlaying(false);
    setPos(atEnd ? 0 : phase >= 1 && pos > 0 ? Math.min(total - 1, cur + 1) : pos);
    setPlaying(true);
  };
  const skip = () => {
    setPlaying(false);
    setPos(total);
  };

  const round = dist?.rounds[cur] ?? null;
  const busy = vault.busy === "distribute";
  const link = seen?.worstLink ?? null;
  const linkName = link && (cfg.holders[link.holder - 1]?.name || "a holder");
  const tests = link ?? { checks: seen?.checks ?? 0, errors: seen?.errors ?? 0 };
  const rate = tests.checks ? tests.errors / tests.checks : 0;
  const undelivered = !!dist?.run?.links.some((l) => l.accepted && !l.delivered);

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
                      <Stat label="Rounds" value={`${counted}`} sub={`of ${total}`} />
                      <Stat label="Kept" value={`${seen.kept}`} sub="even Y count" />
                      <Stat label="Tests" value={`${seen.checks}`} sub={`${seen.errors} mismatched`} />
                    </div>
                    <ErrorGauge rate={rate} checks={tests.checks} />
                    <p className={styles.eq}>
                      <code>
                        e{linkName && ` on ${linkName}'s link`} = mismatched tests ÷ tests = {tests.errors} ÷ {tests.checks}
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
                      e = {(verdictRate(dist) * 100).toFixed(1)}%, under the {THRESHOLD * 100}% limit, so nobody was listening. Each participant now holds a share
                      of K.
                    </p>
                  </>
                )}
                {dist.reason === "spy" && (
                  <>
                    <b>Eavesdropper detected · aborted</b>
                    <p>
                      e = {(verdictRate(dist) * 100).toFixed(1)}%, close to the 25% a measuring spy causes. The distribution is aborted, so no shares are handed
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
                      e = {(verdictRate(dist) * 100).toFixed(1)}%.{" "}
                      {undelivered
                        ? "The test passed, but noise left the two ends of a link with different keys, so a share can't be delivered."
                        : `Over ${THRESHOLD * 100}%. Noise and a spy look the same, so the protocol plays safe and aborts.`}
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
          {atEnd && dist && <Facts items={distributionFacts(dist, cfg)} />}
          {!dist ? (
            <div className={styles.intro}>
              <VaultSetup vault={vault} />
              <button className={cx(ui.btn, ui.primary, styles.go)} onClick={start} disabled={busy || cfg.holders.some((h) => !h.name.trim())}>
                {!busy ? "Distribute the key" : vault.source === "api" ? "Running the rounds on Qiskit Aer…" : "Running the rounds…"}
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
                    <button className={cx(ui.btn, ui.ghost, styles.icon)} onClick={() => jump(cur + 1)} disabled={cur >= total - 1} aria-label="Next round">
                      ›
                    </button>
                    <button className={cx(ui.textBtn, styles.skip)} onClick={skip} disabled={atEnd}>
                      Skip to the end
                    </button>
                  </div>
                  <div className={styles.sliders}>
                    <label className={styles.slider}>
                      <span>
                        Round <b>{cur + 1}</b> of {total}
                      </span>
                      <input type="range" min={1} max={total} value={cur + 1} onChange={(e) => jump(Number(e.target.value) - 1)} />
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
                {round && <RoundExplorer round={round} total={total} holders={cfg.holders} eve={cfg.eve} phase={phase} />}
              </div>
            )
          )}
          {vault.error && (
            <p className={styles.error} role="alert">
              {vault.error}
            </p>
          )}
        </section>
      </div>
      <StepNav onBack={() => vault.go(1)} next={() => vault.go(3)} nextLabel="See the shares" disabled={!finished || !vault.shares} />
    </>
  );
}

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

/** The rate the verdict was based on: the server's when there is one (any-k: its worst link). */
const verdictRate = (dist: Distribution) => dist.run?.errorRate ?? dist.errorRate;

function distributionFacts(dist: Distribution, cfg: VaultConfig): Fact[] {
  const { run, mermin } = dist;
  const all = cfg.rule === "all";
  const n = cfg.holders.length;
  const e = verdictRate(dist);
  const limit = run?.threshold ?? THRESHOLD;
  const time = run ? `${(run.ms / 1000).toFixed(1)} s on Qiskit Aer` : "mock (no backend)";
  const facts: Fact[] = [
    { label: all ? "GHZ state" : "Quantum links", value: `${all ? `${run?.qubits ?? n + 1} qubits` : `${n} links`} · ${time}`, tone: "quantum" },
    { label: all || !run ? "Error rate e" : "Error rate e · worst link", value: `${pct(e)} · limit ${pct(limit)}`, tone: e > limit ? "bad" : "classical" },
  ];
  if (all && mermin)
    facts.push({
      label: "Mermin S",
      value: `${mermin.S.toFixed(2)} · classical ≤ ${mermin.classical}`,
      tone: mermin.S > mermin.classical ? "quantum" : "bad",
    });
  for (const l of run?.links ?? []) {
    const name = cfg.holders.find((h) => h.id === l.holderId)?.name || "Holder";
    const differ = l.accepted && !l.delivered;
    facts.push({
      label: `${name}'s link`,
      value: `e = ${pct(l.errorRate)}${differ ? " · keys differ" : ""}`,
      tone: l.accepted && l.delivered ? "quantum" : "bad",
    });
  }
  if (run?.mitigated)
    facts.push({ label: "Mitigated · record only", value: `e = ${pct(run.mitigated.errorRate)} · S = ${run.mitigated.S.toFixed(2)}`, tone: "classical" });
  return facts;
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

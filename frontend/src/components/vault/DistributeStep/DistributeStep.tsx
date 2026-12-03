"use client";

import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Dropdown } from "@/components/ui/Dropdown";
import { MathML, frac, mi, mn, mo, msub, mtext } from "@/components/ui/MathML";
import { NodeSteps } from "@/components/ui/NodeSteps";
import { keyMaterial, matchesShares } from "@/domain/keyMaterial";
import ui from "@/components/ui/primitives/primitives.module.css";
import { cx } from "@/lib/cx";
import { RESULT_AT, THRESHOLD, linkRate, linkTallies, summarise, type LinkTally } from "@/domain/protocol";
import type { Holder } from "@/domain/vault";
import type { Vault } from "@/hooks/useVault";
import { ErrorGauge } from "../ErrorGauge";
import { CheckExplorer, RoundExplorer } from "../RoundExplorer";
import { BitString, PickLine, usePick } from "../BitString";
import { HolderAvatar, holderColor } from "../HolderAvatar";
import { BuiltBits } from "../PersonBits";
import { RoundFunnel } from "../RoundFunnel";
import { CELL_MS, GLIDE_MS, RoundMap, SWEEP_MS, type MapRow, type MapStage } from "../RoundMap";
import { StepNav } from "../StepNav";
import { GhzCircuit, LinkCircuits } from "../GhzCircuit";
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
  const { setMeasuring } = vault;
  useEffect(() => {
    setMeasuring(playing);
    return () => setMeasuring(false);
  }, [playing, setMeasuring]);
  const [speedIdx, setSpeedIdx] = useState(MANY);
  const speed = SPEEDS[speedIdx];
  const speedRef = useRef(speed);
  speedRef.current = speed;
  /** Each playback gets a new number. A frame from an older playback sees a stale number and does nothing,
      so it can't write its old end point back or stop the new one. */
  const runRef = useRef(0);
  const [run, setRun] = useState(0);
  const newRun = useCallback(() => setRun((runRef.current += 1)), []);
  const play = useCallback(
    (from: number, to: number, speedAt: number) => {
      newRun();
      setSpeedIdx(speedAt);
      seek(from);
      setStopAt(to);
      setPlaying(true);
    },
    [newRun, seek],
  );
  const stop = useCallback(() => {
    newRun();
    setPlaying(false);
  }, [newRun]);

  // A new setup throws the rounds away: back to 3.1.
  useEffect(() => {
    if (!dist) {
      stop();
      seek(0);
      if (sub > 0) setSub(0);
    }
  }, [dist, sub, setSub, seek, stop]);

  // Entering a small step sets up its playback.
  useEffect(() => {
    if (!dist) return;
    const n = dist.rounds.length;
    if (sub === 1) play(0, END_OF_FIRST, ONE_ROUND);
    else if (sub === 2) play(1, n, MANY);
    else if (sub === 3) {
      stop();
      seek(n);
      setStopAt(n);
    }
  }, [sub, dist, seek, play, stop]);

  // One state update per frame; the loop stops itself at stopAt.
  useEffect(() => {
    if (!playing) return;
    const mine = runRef.current;
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      if (runRef.current !== mine) return; // a newer playback took over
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
  }, [playing, stopAt, run]);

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
      stop();
      seek(Math.max(0, Math.min(total - 1, i)));
    },
    [total, seek, stop],
  );
  /** 3.2: play round i slowly, stage by stage. */
  const playOne = (i: number) => play(i, i + END_OF_FIRST, ONE_ROUND);

  const round = dist?.rounds[cur] ?? null;
  // Each person's bits from the key rounds, shown only when they rebuild the exact shares the vault handed out.
  const km = useMemo(() => {
    if (!dist || !vault.vkey || !vault.shares || cfg.rule !== "all") return null;
    const m = keyMaterial(dist, cfg.holders.length, vault.vkey.key);
    return m &&
      matchesShares(
        m,
        vault.shares,
        cfg.holders.map((h) => h.id),
      )
      ? m
      : null;
  }, [dist, vault.vkey, vault.shares, cfg]);
  const { pick, onPick, clear } = usePick(); // 3.4: a column of the collected bits
  const busy = vault.busy === "distribute";
  const link = seen?.worstLink ?? null;
  const linkName = link && (cfg.holders[link.holder - 1]?.name || "a holder");
  const tests = link ?? { checks: seen?.checks ?? 0, errors: seen?.errors ?? 0 };
  const rate = tests.checks ? tests.errors / tests.checks : 0;
  const undelivered = Boolean(dist?.undelivered);
  const fast = playing && !detailed;
  // any-k: one 2-qubit link per holder (the mock runs GHZ rounds in both modes, so ask the rounds)
  const pairs = cfg.rule !== "all" && (!dist || dist.rounds[0]?.parties.length === 2);
  const noisy = cfg.noise === "high";
  /** any-k: the round map in one block per holder's link */
  const mapRows = useMemo<MapRow[] | undefined>(
    () =>
      pairs && dist
        ? cfg.holders.map((h, i) => ({
            id: h.id,
            label: (
              <>
                <HolderAvatar holder={h} color={holderColor(cfg.holders, h.id)} size={18} />
                {h.name || `Holder ${i + 1}`}
              </>
            ),
            indices: dist.rounds.flatMap((r, j) => (r.parties[1] === i + 1 ? [j] : [])),
          }))
        : undefined,
    [pairs, dist, cfg.holders],
  );
  const perLink = pairs && seen ? linkTallies(seen.rounds) : null;

  // 3.4: the tests are picked only after every round is measured. The user runs it a click at a time: discard the
  // dropped rounds (they shrink out of the map), pick a quarter of the kept ones as tests (yellow), run the tests
  // (green or red). Then the right side turns into one round's check, and the results below appear.
  const [inspect, setInspect] = useState<number | null>(null);
  const [mapStage, setMapStage] = useState<MapStage>("sift");
  const [checked, setChecked] = useState(false);
  useEffect(() => {
    setInspect(null);
    setMapStage("sift");
    setChecked(false);
  }, [sub, dist]);
  // Each change sweeps across the map (SWEEP_MS, then one square's CELL_MS); the buttons wait for it to finish.
  // After the cut the grid closes up; after the tests, the colours get a moment before the round's check appears.
  const [moving, setMoving] = useState(false);
  useEffect(() => {
    setMoving(false);
  }, [sub, dist]);
  useEffect(() => {
    if (mapStage === "sift") return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const wait = calm ? 0 : mapStage === "kept" ? GLIDE_MS : SWEEP_MS + CELL_MS + (mapStage === "tested" ? 700 : 0);
    const t = window.setTimeout(() => {
      if (mapStage === "cut") setMapStage("kept");
      else if (mapStage === "tested") setChecked(true);
      else setMoving(false);
    }, wait);
    return () => window.clearTimeout(t);
  }, [mapStage]);
  const pipeStep = { sift: 0, cut: 1, kept: 1, pick: 2, tested: 3 }[mapStage];
  const runPipe = () => {
    setMoving(true);
    setMapStage((m) => (m === "sift" ? "cut" : m === "kept" ? "pick" : m === "pick" ? "tested" : m));
  };
  /** The round shown at 3.4: the one clicked, else the first failed test, else the first test. */
  const shown = useMemo(() => {
    if (inspect !== null || !dist) return inspect ?? 0;
    const failed = dist.rounds.findIndex((r) => r.error);
    return failed >= 0
      ? failed
      : Math.max(
          0,
          dist.rounds.findIndex((r) => r.check),
        );
  }, [inspect, dist]);

  return (
    <>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={dist ? sub : 0}
          className={styles.grid}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
        >
          {/* 3.1 Entangle */}
          {(!dist || sub === 0) && (
            <>
              <section className={styles.stage}>
                <span className={ui.label}>{pairs ? "The circuits, run on Qiskit Aer" : "The circuit, run on Qiskit Aer"}</span>
                {pairs ? <LinkCircuits holders={cfg.holders} eve={cfg.eve} noisy={noisy} /> : <GhzCircuit holders={cfg.holders} eve={cfg.eve} noisy={noisy} />}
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
                <span className={ui.label}>{pairs ? "The circuits, one round" : "The circuit, one round"}</span>
                {pairs ? (
                  <LinkCircuits holders={cfg.holders} eve={cfg.eve} noisy={noisy} rounds={dist.rounds} current={cur} phase={phase} />
                ) : (
                  <GhzCircuit holders={cfg.holders} eve={cfg.eve} noisy={noisy} round={round} phase={phase} />
                )}
              </section>
              <section className={styles.panel}>
                <RoundExplorer round={round} total={total} holders={cfg.holders} phase={phase} />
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
                  <BuiltBits rounds={dist.rounds.slice(0, counted)} holders={cfg.holders} />
                </div>
              )}
              <section className={styles.stage}>
                {round &&
                  (pairs ? (
                    <LinkCircuits holders={cfg.holders} eve={cfg.eve} noisy={noisy} rounds={dist.rounds} current={cur} phase={phase} fast={fast} />
                  ) : (
                    <GhzCircuit holders={cfg.holders} eve={cfg.eve} noisy={noisy} round={round} phase={phase} fast={fast} />
                  ))}
                <div className={styles.live}>
                  <div className={styles.stats}>
                    <Stat label="Rounds" value={`${counted}`} sub={`of ${total}`} />
                    <Stat label="Kept" value={`${seen.kept}`} sub="even Y count" />
                    <Stat label="Dropped" value={`${counted - seen.kept}`} sub="odd Y count" />
                  </div>
                  {!pairs && <RoundMap rounds={dist.rounds} counted={counted} current={cur} onPick={jump} />}
                </div>
              </section>
              <section className={styles.panel}>
                {/* any-k: the squares, one block per link, sit here; the round they open goes below */}
                {pairs ? (
                  <RoundMap rounds={dist.rounds} counted={counted} current={cur} onPick={jump} rows={mapRows} />
                ) : (
                  round && !fast && <RoundExplorer round={round} total={total} holders={cfg.holders} phase={phase} />
                )}
                <button className={cx(ui.btn, ui.primary, styles.go)} onClick={() => setSub(3)}>
                  Check for a spy
                </button>
              </section>
              {pairs && round && !fast && (
                <section className={cx(styles.panel, styles.full)}>
                  <RoundExplorer
                    round={round}
                    total={total}
                    holders={cfg.holders}
                    phase={phase}
                    wide
                    aside={<LinkSwitch holders={cfg.holders} rows={mapRows} current={cur} onPick={jump} />}
                  />
                </section>
              )}
            </>
          )}

          {/* 3.4 Check the tests */}
          {dist && sub === 3 && seen && (
            <>
              <section className={styles.picking}>
                <div className={styles.pickMap}>
                  <span className={ui.label}>
                    Pick the tests <span className={styles.pickRatio}>(1 in 4 · QRNG)</span>
                  </span>
                  <RoundMap rounds={dist.rounds} counted={counted} current={shown} onPick={setInspect} rows={mapRows} stage={mapStage} />
                </div>
                <AnimatePresence mode="wait" initial={false}>
                  {!checked ? (
                    <motion.div key="pipe" className={styles.pipe} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25 }}>
                      <NodeSteps
                        current={pipeStep}
                        busy={moving}
                        onRun={runPipe}
                        steps={[
                          {
                            title: "Discard the dropped rounds",
                            todo: "An odd Y count gives no fixed XOR, so those rounds are no use.",
                            done: `${fmt(counted - seen.kept)} discarded · ${fmt(seen.kept)} kept`,
                            action: "Discard",
                          },
                          {
                            title: "Pick the tests with the QRNG",
                            todo: "Measured qubits pick 1 in 4 of the kept rounds as tests; the rest stay secret as key bits.",
                            done: `${fmt(seen.checks)} tests · ${fmt(seen.kept - seen.checks)} key bits`,
                            action: "Pick the tests",
                          },
                          {
                            title: "Run the tests",
                            todo: "Everyone reveals their bit on each test and checks the XOR rule.",
                            done: `${fmt(seen.checks - seen.errors)} matched · ${fmt(seen.errors)} broke the rule`,
                            action: "Run the tests",
                          },
                        ]}
                      />
                    </motion.div>
                  ) : (
                    dist.rounds[shown] && (
                      <motion.div key="check" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
                        <CheckExplorer
                          round={dist.rounds[shown]}
                          total={total}
                          holders={cfg.holders}
                          eve={cfg.eve}
                          aside={pairs ? <LinkSwitch holders={cfg.holders} rows={mapRows} current={shown} onPick={setInspect} /> : undefined}
                        />
                      </motion.div>
                    )
                  )}
                </AnimatePresence>
              </section>
              {checked && (
                <motion.div className={styles.after} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
                  <section className={styles.stage}>
                    <span className={ui.label}>Where the rounds went</span>
                    <div className={styles.went}>
                      <RoundFunnel total={counted} kept={seen.kept} tests={seen.checks} broken={seen.errors} />
                      <div className={styles.col}>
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
                        {perLink && <LinkResults links={perLink} holders={cfg.holders} worst={link?.holder ?? null} />}
                        <ErrorGauge rate={rate} checks={tests.checks} />
                      </div>
                    </div>
                  </section>
                  {!dist.aborted && km && (
                    <div className={styles.collected}>
                      <span className={ui.label}>What each person collected · {km.K.length} key rounds</span>
                      {cfg.holders.map((h, i) => (
                        <div key={h.id} className={styles.person}>
                          <HolderAvatar holder={h} color={holderColor(cfg.holders, h.id)} size={26} />
                          <MathML className={styles.personMath} label={`r${i + 1}`} markup={msub(mi("r"), mn(i + 1))} />
                          <BitString bits={km.r[i]} color={holderColor(cfg.holders, h.id)} pick={pick} onPick={onPick} />
                        </div>
                      ))}
                      <div className={cx(styles.person, styles.sumRow)}>
                        <span className={styles.vaultDot}>V</span>
                        <MathML className={styles.personMath} label="R" markup={mi("R")} />
                        <BitString bits={km.R} color="var(--ink)" pick={pick} onPick={onPick} />
                      </div>
                      <PickLine
                        pick={pick}
                        round={pick !== null ? km.rounds[pick] : undefined}
                        terms={pick !== null ? cfg.holders.map((h, i) => ({ label: `r${"₁₂₃₄₅₆₇₈₉"[i]}`, bit: km.r[i][pick], color: holderColor(cfg.holders, h.id) })) : []}
                        result={{ label: "R", bit: pick !== null ? km.R[pick] : 0 }}
                        onClear={clear}
                      />
                    </div>
                  )}
                  <div className={cx(styles.verdict, styles.full, dist.aborted ? styles.bad : styles.good)}>
                    {dist.reason === "ok" && (
                      <>
                        <b>Distribution accepted</b>
                        <p>
                          e = {(dist.errorRate * 100).toFixed(1)}%, under the {THRESHOLD * 100}% limit, so nobody was listening. Each participant now holds a share of K.
                        </p>
                      </>
                    )}
                    {dist.reason === "spy" && (
                      <>
                        <b>Eavesdropper detected · aborted</b>
                        <p>
                          e = {(dist.errorRate * 100).toFixed(1)}%, close to the 25% a measuring spy causes. The distribution is aborted, so no shares are handed out and Eve learns
                          nothing.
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
                </motion.div>
              )}
            </>
          )}
        </motion.div>
      </AnimatePresence>
      {vault.error && (
        <p className={styles.error} role="alert">
          {vault.error}
        </p>
      )}
      <StepNav onBack={vault.back} next={vault.next} nextLabel={NEXT_LABEL[dist ? sub : 0]} disabled={!vault.canNext || (sub === 3 && !!dist && !checked)} />
    </>
  );
}

const fmt = (n: number) => n.toLocaleString("en-US");

/** any-k: show the same round on another holder's link (the n-th round of each link run side by side). */
function LinkSwitch({ holders, rows, current, onPick }: { holders: Holder[]; rows?: MapRow[]; current: number; onPick: (i: number) => void }) {
  const mine = rows?.findIndex((r) => r.indices.includes(current)) ?? -1;
  if (!rows || mine < 0) return null;
  const nth = rows[mine].indices.indexOf(current);
  return (
    <Dropdown
      label="Participant"
      value={mine}
      options={holders.map((x, i) => ({
        value: i,
        label: x.name || `Holder ${i + 1}`,
        icon: <HolderAvatar holder={x} color={holderColor(holders, x.id)} size={20} />,
      }))}
      onChange={(i) => {
        const target = rows[i].indices;
        onPick(target[Math.min(nth, target.length - 1)]);
      }}
    />
  );
}

/** any-k: every holder's link, tested on its own. One link over the limit stops the distribution. */
function LinkResults({ links, holders, worst }: { links: LinkTally[]; holders: Holder[]; worst: number | null }) {
  return (
    <div className={styles.links}>
      <span className={ui.label}>Each link</span>
      {links.map((l) => {
        const h = holders[l.holder - 1];
        const e = linkRate(l);
        const over = e > THRESHOLD;
        return (
          <div key={l.holder} className={cx(styles.linkRow, l.holder === worst && links.length > 1 && styles.linkWorst)}>
            {h && <HolderAvatar holder={h} color={holderColor(holders, h.id)} size={22} />}
            <span className={styles.linkName}>{h?.name || `Holder ${l.holder}`}</span>
            <span className={styles.linkTests}>
              {l.errors} of {l.checks} tests failed
            </span>
            <b className={over ? styles.linkBad : styles.linkOk}>{(e * 100).toFixed(1)}%</b>
            <span className={cx(styles.linkChip, over ? styles.linkBad : styles.linkOk)}>{over ? "refused" : "passed"}</span>
          </div>
        );
      })}
    </div>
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

"use client";

import { AnimatePresence, motion } from "motion/react";
import { useMemo } from "react";
import { GhzMath } from "@/components/ui/GhzMath";
import { TipBody, Tooltip, useTooltip } from "@/components/ui/Tooltip";
import { RESULT_AT, type Round } from "@/domain/protocol";
import type { Holder } from "@/domain/vault";
import { cx } from "@/lib/cx";
import { roundLabel } from "../RoundExplorer";
import styles from "./GhzCircuit.module.css";

const ROW = 44;
const TOP = 26;
const X_WIRE = 92;
const X_H = 136;
const X_CNOT0 = 186;
const STEP = 44;
const BASES_AT = 0.2; // phase when the bases appear (RoundExplorer stage 2)

interface GateTip {
  label: string;
  tag: string;
  what: string;
}

const short = (s: string) => (s.length > 9 ? `${s.slice(0, 8)}…` : s || "?");

interface Props {
  holders: Holder[];
  /** Who the bare circuit (no round) draws: the vault (0) and holder numbers. Default: everyone, the GHZ circuit. */
  parties?: number[];
  /** The bare circuit's caption (the state it makes). LinkCircuits shows one caption for all its pairs instead. */
  caption?: boolean;
  /** ids of the holders whose lines Eve taps */
  eve?: string[];
  /** Noisy channel: mark where gate and readout noise can strike */
  noisy?: boolean;
  /** Error suppression: the Y basis is one gate (U) instead of S† then H */
  suppress?: boolean;
  /** A round to play on the circuit. Without one, the bare circuit builds itself once. */
  round?: Round | null;
  /** 0 → 1 through the round; 1 shows it finished. */
  phase?: number;
  /** Fast playback: results appear without fading. */
  fast?: boolean;
}

/**
 * The GHZ circuit: H on the vault's qubit and a CNOT chain make (|0…0⟩ + |1…1⟩)/√2.
 * With a round it plays that round: gates fire, each wire gets its random basis (X: H; Y: S† then H), then its measured bit.
 * In any-k mode each holder has their own 2-qubit pair: see LinkCircuits.
 */
export function GhzCircuit({ holders, parties, caption = true, eve = [], noisy = false, suppress = false, round = null, phase = 1, fast = false }: Props) {
  const who = round ? round.parties : (parties ?? [0, ...holders.map((_, i) => i + 1)]);
  const nameOf = (p: number) => (p === 0 ? "Vault" : short(holders[p - 1]?.name.trim() ?? "?"));
  const n = who.length;
  /** holder numbers whose lines Eve taps */
  const tapped = new Set(holders.flatMap((h, i) => (eve.includes(h.id) ? [i + 1] : [])));
  const isTapped = (p: number) => tapped.has(p);

  const xLast = X_CNOT0 + (n - 2) * STEP;
  const xEve = xLast + 34;
  // basis change: S† (Y basis only), then H, then measure
  const xSdg = xLast + 66;
  const xBH = xSdg + 36;
  const xMeter = xBH + 44;
  const xBit = xMeter + 34;
  const W = xBit + 40; // room for the bit and its basis, "1 (Y)"
  const H = TOP + (n - 1) * ROW + 28;
  const y = (i: number) => TOP + i * ROW;

  // Without a round the gates build once on mount (motion delays); with one they follow the phase.
  const playing = !!round;
  const gateOn = (k: number) => !playing || phase >= 0.02 + (k * (BASES_AT - 0.04)) / n;
  const basesOn = playing && phase >= BASES_AT;
  const bitsOn = playing && phase >= RESULT_AT;
  const entangled = (i: number) => (playing ? gateOn(i) : true);
  const { tip, bind } = useTooltip<GateTip>();
  const name = (i: number) => (who[i] === 0 ? "the vault" : nameOf(who[i]));

  return (
    <figure className={styles.fig}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className={styles.svg}
        role="img"
        aria-label={round ? `Round ${round.index + 1}: bases ${round.bases.join(", ")}, results ${round.bits.join(", ")}` : "GHZ circuit: H, then a chain of CNOTs"}
      >
        {who.map((p, i) => (
          <g key={i}>
            <text x={0} y={y(i) + 4} className={styles.name}>
              {nameOf(p)}
            </text>
            <text x={X_WIRE - 30} y={y(i) + 4} className={styles.ket0}>
              |0⟩
            </text>
            <line x1={X_WIRE} x2={xMeter - 16} y1={y(i)} y2={y(i)} className={cx(styles.wire, entangled(i) && styles.wireOn)} />
          </g>
        ))}

        {/* H */}
        <motion.g
          initial={playing ? false : { opacity: 0, scale: 0.6 }}
          animate={{ opacity: gateOn(0) ? 1 : 0.25, scale: 1 }}
          transition={{ delay: playing ? 0 : 0.2 }}
          style={{ originX: `${X_H}px`, originY: `${y(0)}px` }}
          className={styles.hit}
          {...bind({ label: "H", tag: "Hadamard", what: "Puts the vault's qubit into 0 and 1 at once, (|0⟩ + |1⟩)/√2." })}
        >
          <rect x={X_H - 15} y={y(0) - 15} width={30} height={30} rx={6} className={styles.h} />
          <text x={X_H} y={y(0) + 5} textAnchor="middle" className={styles.hText}>
            H
          </text>
        </motion.g>

        {/* CNOT chain (one CNOT for a pair) */}
        {Array.from({ length: n - 1 }, (_, k) => {
          const x = X_CNOT0 + k * STEP;
          const c = k;
          const t = k + 1;
          return (
            <motion.g
              key={k}
              initial={playing ? false : { opacity: 0 }}
              animate={{ opacity: gateOn(k + 1) ? 1 : 0.25 }}
              transition={{ delay: playing ? 0 : 0.2 + 0.45 * (k + 1) }}
              className={cx(styles.cnot, styles.hit)}
              {...bind({ label: "CNOT", tag: "links two qubits", what: `Flips ${name(t)}'s qubit when ${name(c)}'s is 1, so both end up 0 together or 1 together.` })}
            >
              <line x1={x} x2={x} y1={y(c)} y2={y(t) + 11} />
              <circle cx={x} cy={y(c)} r={5} className={styles.dot} />
              <circle cx={x} cy={y(t)} r={11} className={styles.target} />
              <line x1={x - 11} x2={x + 11} y1={y(t)} y2={y(t)} />
            </motion.g>
          );
        })}

        {/* Eve sits on each tapped wire, after the qubit leaves the vault */}
        {tapped.size > 0 &&
          who.map((p, i) =>
            isTapped(p) ? (
              <g
                key={`eve${i}`}
                className={cx(styles.eve, styles.hit)}
                {...bind({ label: "Eve", tag: "spy", what: `Measures ${name(i)}'s qubit on its way and sends a copy on. That breaks the link, so tests start to fail.` })}
              >
                <circle cx={xEve} cy={y(i)} r={10} />
                <text x={xEve} y={y(i) + 4} textAnchor="middle">
                  E
                </text>
              </g>
            ) : null,
          )}

        {/* noise in play: every gate can scramble its qubit (p), every readout can flip (r) */}
        {noisy && (
          <motion.g initial={playing ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: playing ? 0 : 0.3 + 0.45 * n }} aria-hidden="true">
            <g className={cx(styles.noise, round?.broken && !tapped.size && bitsOn && styles.noiseHit)}>
              <Zap x={X_H + 18} y={y(0) - 17} />
              {Array.from({ length: n - 1 }, (_, k) => {
                const x = X_CNOT0 + k * STEP;
                return [k, k + 1].map((row) => <Zap key={`${k}-${row}`} x={x + 9} y={y(row) - 17} />);
              })}
              {who.map((_, i) => (
                <g key={`m${i}`}>
                  <Zap x={xBH + 15} y={y(i) - 19} />
                  <path d={FLIP} transform={`translate(${xMeter + 11},${y(i) - 24})`} className={styles.flipMark} />
                </g>
              ))}
            </g>
          </motion.g>
        )}

        {/* basis gate, meter and result */}
        {who.map((p, i) => {
          const basis = round?.bases[i];
          const bit = round?.bits[i];
          const hit = !!round && bitsOn && round.broken && isTapped(p);
          return (
            <g key={`m${i}`}>
              {basesOn && basis ? (
                <motion.g key={basis} initial={fast ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }}>
                  {basis === "Y" && !suppress && (
                    <g className={styles.hit} {...bind({ label: "S†", tag: "Y basis", what: "Turns the Y axis onto X, so the H after it can read Y." })}>
                      <Gate x={xSdg} y={y(i)} label="S†" cls={styles.basisY} />
                    </g>
                  )}
                  <g
                    className={styles.hit}
                    {...bind(
                      basis === "Y" && suppress
                        ? { label: "U", tag: "Y basis, suppressed", what: "S† and H as one gate: the same turn, but one chance for noise instead of two." }
                        : basis === "Y"
                        ? { label: "H", tag: "Y basis", what: "After S†, turns Y into 0/1 so the meter reads the Y basis." }
                        : { label: "H", tag: "X basis", what: "Turns the X axis into 0/1 so the meter reads the X basis." },
                    )}
                  >
                    <Gate x={xBH} y={y(i)} label={basis === "Y" && suppress ? "U" : "H"} cls={basis === "Y" ? styles.basisY : styles.basisX} />
                  </g>
                </motion.g>
              ) : (
                <g className={styles.hit} {...bind({ label: "?", tag: "basis", what: "Each person picks X or Y at random every round. X: H. Y: S† then H." })}>
                  <rect x={xSdg - 15} y={y(i) - 15} width={xBH - xSdg + 30} height={30} rx={6} className={styles.basis} />
                  <text x={(xSdg + xBH) / 2} y={y(i) + 5} textAnchor="middle" className={styles.basisText}>
                    ?
                  </text>
                </g>
              )}
              <g className={styles.hit} {...bind({ label: "Measure", tag: nameOf(who[i]), what: "Reads the qubit as 0 or 1." })}>
                <rect x={xMeter - 16} y={y(i) - 14} width={32} height={28} rx={6} className={cx(styles.meter, bitsOn && styles.meterOn)} />
                <path d={`M${xMeter - 9} ${y(i) + 6} a9 9 0 0 1 18 0 M${xMeter} ${y(i) + 6} l6 -9`} className={styles.dial} />
              </g>
              {bitsOn && bit !== undefined && fast && (
                <text x={xBit} y={y(i) + 6} textAnchor="middle" className={cx(styles.bit, hit && styles.bitBad)}>
                  {bit}
                </text>
              )}
              {/* the basis this bit was measured in */}
              {bitsOn && basis && (
                <motion.text
                  key={`b${round!.index}-${i}`}
                  x={xBit + 10}
                  y={y(i) + 5}
                  className={cx(styles.bitBasis, basis === "Y" && styles.bitBasisY)}
                  initial={fast ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.2, delay: i * 0.05 }}
                >
                  ({basis})
                </motion.text>
              )}
              <AnimatePresence>
                {bitsOn && bit !== undefined && !fast && (
                  <motion.text
                    key={`${round!.index}-${i}`}
                    x={xBit}
                    y={y(i) + 6}
                    textAnchor="middle"
                    className={cx(styles.bit, hit && styles.bitBad)}
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2, delay: i * 0.05 }}
                  >
                    {bit}
                  </motion.text>
                )}
              </AnimatePresence>
            </g>
          );
        })}
      </svg>
      <AnimatePresence>
        {tip && (
          <Tooltip key="tip" rect={tip.rect}>
            <TipBody label={tip.value.label} tag={tip.value.tag}>
              {tip.value.what}
            </TipBody>
          </Tooltip>
        )}
      </AnimatePresence>

      <figcaption className={styles.cap}>
        {round ? (
          <span className={styles.roundLine}>
            Round <b>{round.index + 1}</b> · {round.yCount} Y{round.yCount === 1 ? "" : "s"} ·{" "}
            {bitsOn ? (
              <>
                XOR <b>{round.bits.reduce((a, b) => a ^ b, 0)}</b> · <i className={round.kept ? styles.tOk : styles.tBad}>{roundLabel(round)}</i>
              </>
            ) : (
              "measuring…"
            )}
          </span>
        ) : (
          caption && (
            <motion.span className={styles.capBody} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 + 0.45 * n }}>
              <GhzMath n={n} />
              <span>All {n} qubits are 0 together or 1 together. The vault keeps one and sends one to each participant.</span>
            </motion.span>
          )
        )}
      </figcaption>
    </figure>
  );
}

/**
 * Any-k mode: one 2-qubit circuit per holder, named, since each holder has their own link with the vault.
 * With rounds, the pair whose round is playing is lit and plays it; every other pair keeps its own last result.
 */
export function LinkCircuits({
  holders,
  eve = [],
  noisy = false,
  suppress = false,
  rounds,
  current = 0,
  phase = 1,
  fast = false,
}: {
  holders: Holder[];
  eve?: string[];
  noisy?: boolean;
  suppress?: boolean;
  rounds?: Round[];
  current?: number;
  phase?: number;
  fast?: boolean;
}) {
  /** For each holder number, the index of their latest round up to the current one. */
  const latest = useMemo(() => {
    const at = new Map<number, number>();
    if (!rounds) return at;
    for (let i = Math.min(current, rounds.length - 1); i >= 0 && at.size < holders.length; i--) {
      const p = rounds[i].parties[1];
      if (!at.has(p)) at.set(p, i);
    }
    return at;
  }, [rounds, current, holders.length]);

  return (
    <div className={styles.links}>
      {holders.map((h, i) => {
        const at = latest.get(i + 1);
        const on = rounds !== undefined && at === current;
        return (
          <div key={h.id} className={cx(styles.link, on && styles.linkOn)}>
            <GhzCircuit
              holders={holders}
              parties={[0, i + 1]}
              caption={false}
              eve={eve}
              noisy={noisy}
              suppress={suppress}
              round={rounds && at !== undefined ? rounds[at] : null}
              phase={on ? phase : 1}
              fast={on ? fast : true}
            />
          </div>
        );
      })}
      {!rounds && (
        <motion.p className={cx(styles.cap, styles.capBody)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.2 }}>
          <GhzMath n={2} />
          <span>Each pair is 0 together or 1 together. One pair per holder; the vault keeps one qubit of each.</span>
        </motion.p>
      )}
    </div>
  );
}

/** One basis-change gate on a wire. */
function Gate({ x, y, label, cls }: { x: number; y: number; label: string; cls: string }) {
  return (
    <>
      <rect x={x - 15} y={y - 15} width={30} height={30} rx={6} className={cx(styles.basis, cls)} />
      <text x={x} y={y + 5} textAnchor="middle" className={styles.basisText}>
        {label}
      </text>
    </>
  );
}

const ZAP = "M5 0 1 7h3.5L3 12l5-7.5H4.5L6 0Z";

/** A small lightning mark on the circuit: gate noise can strike here. */
function Zap({ x, y }: { x: number; y: number }) {
  return <path d={ZAP} transform={`translate(${x - 4},${y})`} className={styles.zap} />;
}

/** A double arrow: a readout can flip here. */
const FLIP = "M3.5 0 7 3.5H4.5v5H7L3.5 12 0 8.5h2.5v-5H0Z";

/** The same marks as icons, for text: lightning for gate noise, a double arrow for a readout flip. */
export function NoiseIcon({ kind }: { kind: "gate" | "readout" }) {
  return kind === "gate" ? (
    <svg width="9" height="12" viewBox="0 0 9 12" className={styles.zapIcon} aria-hidden="true">
      <path d={ZAP} />
    </svg>
  ) : (
    <svg width="7" height="12" viewBox="0 0 7 12" className={styles.flipIcon} aria-hidden="true">
      <path d={FLIP} />
    </svg>
  );
}

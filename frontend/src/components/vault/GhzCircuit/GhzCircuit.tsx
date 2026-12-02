"use client";

import { AnimatePresence, motion } from "motion/react";
import { GhzMath } from "@/components/ui/GhzMath";
import type { Round } from "@/domain/protocol";
import type { Holder, Rule } from "@/domain/vault";
import { cx } from "@/lib/cx";
import { RESULT_AT } from "../NetworkDiagram";
import { roundLabel } from "../RoundExplorer";
import styles from "./GhzCircuit.module.css";

const ROW = 44;
const TOP = 26;
const X_WIRE = 92;
const X_H = 136;
const X_CNOT0 = 186;
const STEP = 44;
const BASES_AT = 0.2; // phase when the bases appear (RoundExplorer stage 2)

const short = (s: string) => (s.length > 9 ? `${s.slice(0, 8)}…` : s || "?");

interface Props {
  holders: Holder[];
  rule: Rule;
  eve?: string | null;
  /** A round to play on the circuit. Without one, the bare circuit builds itself once. */
  round?: Round | null;
  /** 0 → 1 through the round; 1 shows it finished. */
  phase?: number;
  /** Fast playback: results appear without fading. */
  fast?: boolean;
}

/**
 * The GHZ circuit: H on the vault's qubit and a CNOT chain make (|0…0⟩ + |1…1⟩)/√2.
 * With a round it plays that round: gates fire, each wire gets its random basis (X or Y), then its measured bit.
 * In any-k mode each holder has their own 2-qubit pair, so a round shows the vault and one holder.
 */
export function GhzCircuit({ holders, rule, eve = null, round = null, phase = 1, fast = false }: Props) {
  const pairs = rule !== "all" && holders.length > 1;
  const who = round ? round.parties : pairs ? [0, -1] : [0, ...holders.map((_, i) => i + 1)];
  const nameOf = (p: number) => (p === 0 ? "Vault" : p < 0 ? "Holder" : short(holders[p - 1]?.name.trim() ?? "?"));
  const n = who.length;
  const eveAt = eve ? holders.findIndex((h) => h.id === eve) + 1 : 0;

  const xLast = X_CNOT0 + (n - 2) * STEP;
  const xEve = xLast + 34;
  const xBasis = xLast + 70;
  const xMeter = xBasis + 46;
  const xBit = xMeter + 34;
  const W = xBit + 16;
  const H = TOP + (n - 1) * ROW + 28;
  const y = (i: number) => TOP + i * ROW;

  // Without a round the gates build once on mount (motion delays); with one they follow the phase.
  const playing = !!round;
  const gateOn = (k: number) => !playing || phase >= 0.02 + (k * (BASES_AT - 0.04)) / n;
  const basesOn = playing && phase >= BASES_AT;
  const bitsOn = playing && phase >= RESULT_AT;
  const entangled = (i: number) => (playing ? gateOn(i) : true);

  return (
    <figure className={styles.fig}>
      <svg viewBox={`0 0 ${W} ${H}`} className={styles.svg} role="img" aria-label={round ? `Round ${round.index + 1}: bases ${round.bases.join(", ")}, results ${round.bits.join(", ")}` : "GHZ circuit: H, then a chain of CNOTs"}>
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
        >
          <rect x={X_H - 15} y={y(0) - 15} width={30} height={30} rx={6} className={styles.h} />
          <text x={X_H} y={y(0) + 5} textAnchor="middle" className={styles.hText}>
            H
          </text>
        </motion.g>

        {/* CNOT chain (one CNOT for a pair) */}
        {Array.from({ length: n - 1 }, (_, k) => {
          const x = X_CNOT0 + k * STEP;
          const c = pairs ? 0 : k;
          const t = k + 1;
          return (
            <motion.g
              key={k}
              initial={playing ? false : { opacity: 0 }}
              animate={{ opacity: gateOn(k + 1) ? 1 : 0.25 }}
              transition={{ delay: playing ? 0 : 0.2 + 0.45 * (k + 1) }}
              className={styles.cnot}
            >
              <line x1={x} x2={x} y1={y(c)} y2={y(t) + 11} />
              <circle cx={x} cy={y(c)} r={5} className={styles.dot} />
              <circle cx={x} cy={y(t)} r={11} className={styles.target} />
              <line x1={x - 11} x2={x + 11} y1={y(t)} y2={y(t)} />
            </motion.g>
          );
        })}

        {/* Eve sits on her target's wire, after the qubit leaves the vault */}
        {eveAt > 0 &&
          who.map((p, i) =>
            p === eveAt ? (
              <g key={`eve${i}`} className={styles.eve}>
                <circle cx={xEve} cy={y(i)} r={10} />
                <text x={xEve} y={y(i) + 4} textAnchor="middle">
                  E
                </text>
              </g>
            ) : null,
          )}

        {/* basis gate, meter and result */}
        {who.map((p, i) => {
          const basis = round?.bases[i];
          const bit = round?.bits[i];
          const hit = !!round && bitsOn && round.flipped !== null && round.flipped === p && p === eveAt;
          return (
            <g key={`m${i}`}>
              <rect x={xBasis - 15} y={y(i) - 15} width={30} height={30} rx={6} className={cx(styles.basis, basesOn && basis === "Y" && styles.basisY, basesOn && basis === "X" && styles.basisX)} />
              <text x={xBasis} y={y(i) + 5} textAnchor="middle" className={styles.basisText}>
                {basesOn ? basis : "?"}
              </text>
              <rect x={xMeter - 16} y={y(i) - 14} width={32} height={28} rx={6} className={cx(styles.meter, bitsOn && styles.meterOn)} />
              <path d={`M${xMeter - 9} ${y(i) + 6} a9 9 0 0 1 18 0 M${xMeter} ${y(i) + 6} l6 -9`} className={styles.dial} />
              {bitsOn && bit !== undefined && fast && (
                <text x={xBit} y={y(i) + 6} textAnchor="middle" className={cx(styles.bit, hit && styles.bitBad)}>
                  {bit}
                </text>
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

      <figcaption className={styles.cap}>
        {round ? (
          <span className={styles.roundLine}>
            Round <b>{round.index + 1}</b> · {round.yCount} Y{round.yCount === 1 ? "" : "s"} ·{" "}
            {bitsOn ? (
              <>
                XOR <b>{round.bits.reduce((a, b) => a ^ b, 0)}</b> · <i className={cx(!round.kept ? styles.tDrop : round.check ? (round.error ? styles.tBad : styles.tOk) : styles.tKey)}>{roundLabel(round)}</i>
              </>
            ) : (
              "measuring…"
            )}
          </span>
        ) : (
          <motion.span className={styles.capBody} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 + 0.45 * n }}>
            <GhzMath n={n} />
            <span>
              {pairs
                ? `All 0 or all 1. One pair like this for each of the ${holders.length} holders; the vault keeps one qubit of each.`
                : `All ${n} qubits are 0 together or 1 together. The vault keeps one and sends one to each participant.`}
            </span>
          </motion.span>
        )}
        <span className={styles.legend}>X basis: H then measure · Y basis: S† then H, then measure</span>
      </figcaption>
    </figure>
  );
}

"use client";

// AI-assisted (Claude): styling and animation refinements; the circuit itself is the students' work.
// AI-assisted (ChatGPT): gate and readout noise markers.

import { AnimatePresence } from "motion/react";
import { useMemo } from "react";
import { GhzMath } from "@/components/ui/math/GhzMath";
import { TipBody, Tooltip, useTooltip } from "@/components/ui/overlays/Tooltip";
import { RESULT_AT, type Round } from "@/domain/protocol";
import type { Holder } from "@/domain/vault";
import { cx } from "@/lib/cx";
import { roundLabel } from "@/components/vault/3-distribute/RoundExplorer";
import styles from "./GhzCircuit.module.css";
import { Icon } from "@/components/ui/base/Icon";

const ROW = 44;
const TOP = 26;
const X_WIRE = 92;
const X_H = 136;
const X_CNOT0 = 186;
const STEP = 44;
const BASES_AT = 0.2;

interface GateTip {
  label: string;
  tag: string;
  what: string;
}

const short = (s: string) => (s.length > 9 ? `${s.slice(0, 8)}…` : s || "?");

interface Props {
  holders: Holder[];
  parties?: number[];
  caption?: boolean;
  eve?: string[];
  noisy?: boolean;
  suppress?: boolean;
  round?: Round | null;
  phase?: number;
  fast?: boolean;
}

export function GhzCircuit({ holders, parties, caption = true, eve = [], noisy = false, suppress = false, round = null, phase = 1, fast = false }: Props) {
  const who = round ? round.parties : (parties ?? [0, ...holders.map((_, i) => i + 1)]);
  const nameOf = (p: number) => (p === 0 ? "Vault" : short(holders[p - 1]?.name.trim() ?? "?"));
  const n = who.length;
  const tapped = new Set(holders.flatMap((h, i) => (eve.includes(h.id) ? [i + 1] : [])));
  const isTapped = (p: number) => tapped.has(p);

  const xLast = X_CNOT0 + (n - 2) * STEP;
  const xEve = xLast + 34;
  const xSdg = xLast + 66;
  const xBH = xSdg + 36;
  const xMeter = xBH + 44;
  const xBit = xMeter + 34;
  const W = xBit + 40;
  const H = TOP + (n - 1) * ROW + 28;
  const y = (i: number) => TOP + i * ROW;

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

        <g
          style={{ opacity: gateOn(0) ? 1 : 0.25 }}
          className={styles.hit}
          {...bind({ label: "H", tag: "Hadamard", what: "Puts the vault's qubit into 0 and 1 at once, (|0⟩ + |1⟩)/√2." })}
        >
          <rect x={X_H - 15} y={y(0) - 15} width={30} height={30} rx={6} className={styles.h} />
          <text x={X_H} y={y(0) + 5} textAnchor="middle" className={styles.hText}>
            H
          </text>
        </g>

        {Array.from({ length: n - 1 }, (_, k) => {
          const x = X_CNOT0 + k * STEP;
          const c = k;
          const t = k + 1;
          return (
            <g
              key={k}
              style={{ opacity: gateOn(k + 1) ? 1 : 0.25 }}
              className={cx(styles.cnot, styles.hit)}
              {...bind({ label: "CNOT", tag: "links two qubits", what: `Flips ${name(t)}'s qubit when ${name(c)}'s is 1, so both end up 0 together or 1 together.` })}
            >
              <line x1={x} x2={x} y1={y(c)} y2={y(t) + 11} />
              <circle cx={x} cy={y(c)} r={5} className={styles.dot} />
              <circle cx={x} cy={y(t)} r={11} className={styles.target} />
              <line x1={x - 11} x2={x + 11} y1={y(t)} y2={y(t)} />
            </g>
          );
        })}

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

        {noisy && (
          <g aria-hidden="true">
            <g className={cx(round?.broken && !tapped.size && bitsOn && styles.noiseHit)}>
              <Zap x={X_H + 18} y={y(0) - 17} />
              {Array.from({ length: n - 1 }, (_, k) => {
                const x = X_CNOT0 + k * STEP;
                return [k, k + 1].map((row) => <Zap key={`${k}-${row}`} x={x + 9} y={y(row) - 17} />);
              })}
              {who.map((_, i) => (
                <g key={`m${i}`}>
                  <Zap x={xBH + 15} y={y(i) - 19} />
                  <use href="/icons/flip.svg#i" transform={`translate(${xMeter + 11},${y(i) - 24})`} className={styles.flipMark} />
                </g>
              ))}
            </g>
          </g>
        )}

        {who.map((p, i) => {
          const basis = round?.bases[i];
          const bit = round?.bits[i];
          const hit = !!round && bitsOn && round.broken && isTapped(p);
          return (
            <g key={`m${i}`}>
              {basesOn && basis ? (
                <g key={basis}>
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
                </g>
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
              {bitsOn && basis && (
                <text
                  key={`b${round!.index}-${i}`}
                  x={xBit + 10}
                  y={y(i) + 5}
                  className={cx(styles.bitBasis, basis === "Y" && styles.bitBasisY)}
                >
                  ({basis})
                </text>
              )}
              {bitsOn && bit !== undefined && !fast && (
                <text
                  key={`${round!.index}-${i}`}
                  x={xBit}
                  y={y(i) + 6}
                  textAnchor="middle"
                  className={cx(styles.bit, hit && styles.bitBad)}
                >
                  {bit}
                </text>
              )}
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
            Round <b>{round.index + 1}</b>, {round.yCount} Y{round.yCount === 1 ? "" : "s"},{" "}
            {bitsOn ? (
              <>
                XOR <b>{round.bits.reduce((a, b) => a ^ b, 0)}</b>, <i className={round.kept ? styles.tOk : styles.tBad}>{roundLabel(round)}</i>
              </>
            ) : (
              "measuring…"
            )}
          </span>
        ) : (
          caption && (
            <span className={styles.capBody}>
              <GhzMath n={n} />
              <span>All {n} qubits are 0 together or 1 together. The vault keeps one and sends one to each participant.</span>
            </span>
          )
        )}
      </figcaption>
    </figure>
  );
}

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
        <p className={cx(styles.cap, styles.capBody)}>
          <GhzMath n={2} />
          <span>Each pair is 0 together or 1 together. One pair per holder; the vault keeps one qubit of each.</span>
        </p>
      )}
    </div>
  );
}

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

function Zap({ x, y }: { x: number; y: number }) {
  return <use href="/icons/zap.svg#i" transform={`translate(${x - 4},${y})`} className={styles.zap} />;
}

export function NoiseIcon({ kind }: { kind: "gate" | "readout" }) {
  return kind === "gate" ? <Icon name="zap" width={9} height={12} className={styles.zapIcon} /> : <Icon name="flip" width={7} height={12} className={styles.flipIcon} />;
}

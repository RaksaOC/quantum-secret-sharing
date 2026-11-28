/* FAKE HBB distribution for the demo. Nothing quantum runs here: the rounds are drawn from a
   seeded random generator with the same statistics the real protocol (backend, Qiskit Aer)
   produces, so the numbers and the spy/noise behaviour look right. */
import { mulberry32 } from "@/lib/prng";
import { merminBounds } from "./layers";
import type { Basis, Noise, VaultConfig } from "./types";

/** Abort when more than 11% of check rounds disagree (the usual QKD bound). */
export const THRESHOLD = 0.11;
export const TOTAL_ROUNDS = 1024;
export const KEY_BITS = 256;

export const NOISE: Record<Noise, { label: string; p: number; description: string }> = {
  none: { label: "Clean", p: 0.004, description: "Almost perfect links, like a short lab fibre." },
  low: { label: "Some noise", p: 0.035, description: "A few qubits flip on the way. Error correction fixes them." },
  high: { label: "Very noisy", p: 0.21, description: "So many flips that a spy can't be ruled out." },
};

/** Error rate a spy causes: measuring a GHZ qubit in the wrong basis breaks the correlation in 1 of 4 check rounds. */
export const SPY_ERROR = 0.25;

export interface Round {
  index: number;
  bases: Basis[]; // dealer first, then each holder
  yCount: number;
  kept: boolean; // even number of Y bases: the results are correlated and usable
  check: boolean; // kept round sacrificed to test for errors
  bits: number[]; // everyone's measurement result, dealer first
  parity: number; // kept rounds: what the XOR of all results must be, (Y count / 2) mod 2
  flipped: number | null; // kept rounds: who had their result flipped on the way (Eve or noise), dealer = 0
  error: boolean | null; // only for check rounds
}

export interface Distribution {
  rounds: Round[];
  kept: number;
  checks: number;
  errors: number;
  errorRate: number;
  aborted: boolean;
  reason: "ok" | "spy" | "noise";
  /** Mermin value S estimated from the test rounds, and its quantum and classical maxima */
  mermin: { S: number; quantum: number; classical: number };
}

export function distribute(cfg: VaultConfig, seed: number): Distribution {
  const rand = mulberry32(seed);
  const parties = cfg.holders.length + 1;
  const eveAt = cfg.eve ? cfg.holders.findIndex((h) => h.id === cfg.eve) + 1 : 0;
  const p = Math.min(0.5, (cfg.eve ? SPY_ERROR : 0) + NOISE[cfg.noise].p);
  const rounds: Round[] = Array.from({ length: TOTAL_ROUNDS }, (_, index) => {
    const bases: Basis[] = Array.from({ length: parties }, () => (rand() < 0.5 ? "X" : "Y"));
    const yCount = bases.filter((b) => b === "Y").length;
    const kept = yCount % 2 === 0;
    const check = kept && rand() < 0.25;
    const parity = kept ? (yCount / 2) % 2 : 0;
    const bits: number[] = Array.from({ length: parties }, () => (rand() < 0.5 ? 1 : 0));
    let flipped: number | null = null;
    if (kept) {
      bits[parties - 1] ^= bits.reduce((a, b) => a ^ b, 0) ^ parity;
      if (rand() < p) {
        flipped = eveAt > 0 ? eveAt : 1 + Math.floor(rand() * cfg.holders.length);
        bits[flipped] ^= 1;
      }
    }
    return { index, bases, yCount, kept, check, bits, parity, flipped, error: check ? flipped !== null : null };
  });
  return summarise(rounds, cfg);
}

/** Counts over the rounds seen so far (the UI calls this while the animation plays). */
export function summarise(rounds: Round[], cfg: VaultConfig): Distribution {
  const kept = rounds.filter((r) => r.kept).length;
  const checks = rounds.filter((r) => r.check).length;
  const errors = rounds.filter((r) => r.error).length;
  const errorRate = checks ? errors / checks : 0;
  const aborted = errorRate > THRESHOLD;
  return { rounds, kept, checks, errors, errorRate, aborted, reason: !aborted ? "ok" : cfg.eve ? "spy" : "noise", mermin: mermin(rounds, cfg) };
}

/** Mermin S from the test rounds. Each kept basis combination contributes (−1)^(m/2) · E, with E = 1 − 2·P(XOR = 1).
    Because XOR = parity unless an error flipped it, every combination's term is 1 − 2·(its error rate).
    Scaled to all 2^(n−1) combinations, so it can be read against the bounds before every combination has been tested. */
function mermin(rounds: Round[], cfg: VaultConfig) {
  const bounds = merminBounds(cfg.holders.length + 1);
  const byCombo = new Map<string, { n: number; err: number }>();
  for (const r of rounds) {
    if (!r.check) continue;
    const key = r.bases.join("");
    const c = byCombo.get(key) ?? { n: 0, err: 0 };
    c.n += 1;
    c.err += r.error ? 1 : 0;
    byCombo.set(key, c);
  }
  if (byCombo.size === 0) return { S: 0, ...bounds };
  let sum = 0;
  for (const { n, err } of byCombo.values()) sum += 1 - (2 * err) / n;
  return { S: (sum / byCombo.size) * bounds.quantum, ...bounds };
}

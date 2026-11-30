import { merminBounds } from "./layers";
import type { Basis, VaultConfig } from "./vault";

/** Abort when more than 11% of check rounds disagree (the usual QKD bound). */
export const THRESHOLD = 0.11;

export interface Round {
  index: number;
  parties: number[]; // who measured: 0 = dealer, i = holder i; a link round has two
  bases: Basis[]; // same order as parties
  yCount: number;
  kept: boolean; // even number of Y bases: the results are correlated and usable
  check: boolean; // kept round sacrificed to test for errors
  bits: number[]; // same order as parties
  parity: number; // kept rounds: what the XOR of all results must be, (Y count / 2) mod 2
  broken: boolean; // kept rounds: the results break that rule
  flipped: number | null; // the holder it can be pinned on, null when unknown (real noise)
  error: boolean | null; // only for check rounds
}

export interface Mermin {
  S: number;
  quantum: number;
  classical: number;
}

export interface Link {
  holderId: string;
  errorRate: number;
  checks: number;
  accepted: boolean;
  delivered: boolean; // both ends got the same key
}

/** What only a real run can report. */
export interface RunInfo {
  qubits: number;
  ms: number;
  errorRate: number; // the rate the verdict was based on (any-k: the worst link)
  threshold: number;
  maskHex: string | null;
  links: Link[];
  mitigated: { errorRate: number; S: number } | null;
}

export interface WorstLink {
  holder: number;
  checks: number;
  errors: number;
}

export interface Distribution {
  rounds: Round[];
  kept: number;
  checks: number;
  errors: number;
  errorRate: number;
  aborted: boolean;
  reason: "ok" | "spy" | "noise";
  mermin: Mermin | null;
  worstLink: WorstLink | null;
  run: RunInfo | null; // null in mock mode
}

/** The any-k link with the highest error rate. Filled in by Person 2. */
export function worst(_rounds: Round[]): WorstLink | null {
  return null;
}

/** Counts over the rounds seen so far (the UI calls this while the animation plays). */
export function summarise(rounds: Round[], cfg: VaultConfig): Distribution {
  const kept = rounds.filter((r) => r.kept).length;
  const checks = rounds.filter((r) => r.check).length;
  const errors = rounds.filter((r) => r.error).length;
  const errorRate = checks ? errors / checks : 0;
  const worstLink = worst(rounds);
  const aborted = (worstLink?.checks ? worstLink.errors / worstLink.checks : errorRate) > THRESHOLD;
  return {
    rounds,
    kept,
    checks,
    errors,
    errorRate,
    aborted,
    reason: !aborted ? "ok" : cfg.eve ? "spy" : "noise",
    mermin: mermin(rounds, cfg),
    worstLink,
    run: null,
  };
}

/** Mermin S from the test rounds. Each kept basis combination contributes (−1)^(m/2) · E, with E = 1 − 2·P(XOR = 1).
    Because XOR = parity unless an error flipped it, every combination's term is 1 − 2·(its error rate).
    Scaled to all 2^(n−1) combinations, so it can be read against the bounds before every combination has been tested. */
function mermin(rounds: Round[], cfg: VaultConfig): Mermin | null {
  if (cfg.rule !== "all") return null;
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

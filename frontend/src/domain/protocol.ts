/* The protocol's rules and the shapes the vault UI draws: rounds, the running tally, the verdict.
   Pure: the rounds themselves come from a VaultService (Qiskit Aer, or the mock). */
import { merminBounds } from "./layers";
import type { Basis, Noise, VaultConfig } from "./vault";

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
  parties: number[]; // who took part (0 = vault): everyone for a GHZ round, [0, i] for a link round
  bases: Basis[]; // one per party, in the order of `parties`
  yCount: number;
  kept: boolean; // even number of Y bases: the results are correlated and usable
  check: boolean; // kept round sacrificed to test for errors
  bits: number[]; // everyone's measurement result, dealer first
  parity: number; // kept rounds: what the XOR of all results must be, (Y count / 2) mod 2
  flipped: number | null; // holder Eve disturbed in this round, if the break was hers
  broken: boolean; // kept round whose XOR breaks the rule (visible to the simulator, even on key rounds)
  error: boolean | null; // only for check rounds
}

/** What the backend run reports beyond the rounds. */
export interface RunInfo {
  ms: number;
  qrngJobs: number;
  nQubits: number;
  noise: { p: number; r: number };
  mitigated: { e: number; S: number | null } | null;
  links: { holderId: string; errorRate: number; accepted: boolean; delivered: boolean }[] | null;
  maskHex: string | null;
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
  /** any-k mode: each holder has their own 2-qubit link; e is the worst link's */
  worstLink: { holder: number; checks: number; errors: number } | null;
  /** set when the rounds came from the backend */
  run?: RunInfo;
}

/** Counts over the rounds seen so far (the UI calls this while the animation plays). */
export function summarise(rounds: Round[], cfg: VaultConfig): Distribution {
  const kept = rounds.filter((r) => r.kept).length;
  const checks = rounds.filter((r) => r.check).length;
  const errors = rounds.filter((r) => r.error).length;
  const worstLink = worst(rounds);
  const errorRate = worstLink ? (worstLink.checks ? worstLink.errors / worstLink.checks : 0) : checks ? errors / checks : 0;
  const aborted = errorRate > THRESHOLD;
  return { rounds, kept, checks, errors, errorRate, aborted, reason: !aborted ? "ok" : cfg.eve ? "spy" : "noise", mermin: mermin(rounds, cfg), worstLink };
}

/** Link rounds (any-k mode): each link is checked on its own, so the worst one decides.
    Null for GHZ rounds (everyone in every round), where all check rounds count together. */
function worst(rounds: Round[]): { holder: number; checks: number; errors: number } | null {
  if (rounds.length === 0 || rounds.some((r) => r.parties.length !== 2)) return null;
  const links = new Map<number, { holder: number; checks: number; errors: number }>();
  for (const r of rounds) {
    const holder = r.parties[1];
    const link = links.get(holder) ?? { holder, checks: 0, errors: 0 };
    if (r.check) {
      link.checks += 1;
      if (r.error) link.errors += 1;
    }
    links.set(holder, link);
  }
  const rate = (l: { checks: number; errors: number }) => (l.checks ? l.errors / l.checks : 0);
  let worstLink: { holder: number; checks: number; errors: number } | null = null;
  for (const link of links.values()) if (!worstLink || rate(link) > rate(worstLink)) worstLink = link;
  return worstLink;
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

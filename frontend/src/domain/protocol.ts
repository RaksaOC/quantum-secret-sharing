/* The protocol's rules and the shapes the vault UI draws: rounds, the running tally, the verdict.
   Pure: the rounds themselves come from a VaultService (Qiskit Aer, or the mock). */
import { merminBounds } from "./layers";
import type { Basis, VaultConfig } from "./vault";

/** Abort when more than 11% of check rounds disagree (the usual QKD bound). */
export const THRESHOLD = 0.11;
export const TOTAL_ROUNDS = 1024;
export const KEY_BITS = 256;
/** Where a round's animation shows the measured results (0 → 1 through the round). */
export const RESULT_AT = 0.8;

/** The noisy channel's starting values (backend/app/quantum/noise.py) and the sliders' ranges. */
export const NOISE_DEFAULT = { p: 0.06, r: 0.03 };
export const NOISE_MAX = { p: 0.15, r: 0.1 };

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
  broken: boolean; // kept round whose XOR breaks the rule (visible to the simulator, even on key rounds)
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
  /** any-k mode: each holder has their own 2-qubit link; e is the worst link's */
  worstLink: LinkTally | null;
  /** any-k, from the backend: a link passed its test, yet its two ends measured different keys */
  undelivered?: boolean;
  /** any-k, from the backend: each holder's link key q as the vault drew it, in holder order (shown for the demo, like K) */
  linkKeys?: number[][];
}

/** Counts over the rounds seen so far (the UI calls this while the animation plays). */
export function summarise(rounds: Round[], cfg: VaultConfig): Distribution {
  const kept = rounds.filter((r) => r.kept).length;
  const checks = rounds.filter((r) => r.check).length;
  const errors = rounds.filter((r) => r.error).length;
  const worstLink = worst(rounds);
  const errorRate = worstLink ? linkRate(worstLink) : checks ? errors / checks : 0;
  const aborted = errorRate > THRESHOLD;
  return { rounds, kept, checks, errors, errorRate, aborted, reason: !aborted ? "ok" : cfg.eve.length ? "spy" : "noise", mermin: mermin(rounds, cfg), worstLink };
}

/** One holder's 2-qubit link (any-k mode): its tests so far. */
export interface LinkTally {
  holder: number; // holder number, 1…N
  rounds: number;
  checks: number;
  errors: number;
}

export const linkRate = (l: { checks: number; errors: number }) => (l.checks ? l.errors / l.checks : 0);

/** Link rounds (any-k mode), tallied per holder in holder order.
    Null for GHZ rounds (everyone in every round), where all check rounds count together. */
export function linkTallies(rounds: Round[]): LinkTally[] | null {
  if (rounds.length === 0 || rounds.some((r) => r.parties.length !== 2)) return null;
  const links = new Map<number, LinkTally>();
  for (const r of rounds) {
    const holder = r.parties[1];
    const link = links.get(holder) ?? { holder, rounds: 0, checks: 0, errors: 0 };
    link.rounds += 1;
    if (r.check) {
      link.checks += 1;
      if (r.error) link.errors += 1;
    }
    links.set(holder, link);
  }
  return [...links.values()].sort((x, y) => x.holder - y.holder);
}

/** Each link is checked on its own, so the worst one decides. */
function worst(rounds: Round[]): LinkTally | null {
  let worstLink: LinkTally | null = null;
  for (const link of linkTallies(rounds) ?? []) if (!worstLink || linkRate(link) > linkRate(worstLink)) worstLink = link;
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

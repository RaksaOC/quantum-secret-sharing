import { merminBounds } from "./layers";
import type { Basis, VaultConfig } from "./vault";

export const THRESHOLD = 0.11;
export const TOTAL_ROUNDS = 1024;
export const KEY_BITS = 256;
export const RESULT_AT = 0.8;

export const NOISE_DEFAULT = { p: 0.06, r: 0.03 };
export const NOISE_MAX = { p: 0.15, r: 0.1 };

export const SPY_ERROR = 0.25;

export interface Round {
  index: number;
  parties: number[];
  bases: Basis[];
  yCount: number;
  kept: boolean;
  check: boolean;
  bits: number[];
  parity: number;
  broken: boolean;
  error: boolean | null;
}

export interface Distribution {
  rounds: Round[];
  kept: number;
  checks: number;
  errors: number;
  errorRate: number;
  aborted: boolean;
  reason: "ok" | "spy" | "noise";
  mermin: { S: number; quantum: number; classical: number };
  worstLink: LinkTally | null;
  undelivered?: boolean;
  linkKeys?: number[][];
}

export function summarise(rounds: Round[], cfg: VaultConfig): Distribution {
  const kept = rounds.filter((r) => r.kept).length;
  const checks = rounds.filter((r) => r.check).length;
  const errors = rounds.filter((r) => r.error).length;
  const worstLink = worst(rounds);
  const errorRate = worstLink ? linkRate(worstLink) : checks ? errors / checks : 0;
  const aborted = errorRate > THRESHOLD;
  return { rounds, kept, checks, errors, errorRate, aborted, reason: !aborted ? "ok" : cfg.eve.length ? "spy" : "noise", mermin: mermin(rounds, cfg), worstLink };
}

export interface LinkTally {
  holder: number;
  rounds: number;
  checks: number;
  errors: number;
}

export const linkRate = (l: { checks: number; errors: number }) => (l.checks ? l.errors / l.checks : 0);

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

function worst(rounds: Round[]): LinkTally | null {
  let worstLink: LinkTally | null = null;
  for (const link of linkTallies(rounds) ?? []) if (!worstLink || linkRate(link) > linkRate(worstLink)) worstLink = link;
  return worstLink;
}

// AI-assisted (<Claude Sonnet 5.5>): debugging.
/** Each combination's term is 1 − 2·(its error rate), scaled to all 2^(n−1) combinations. */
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

/* Fake HBB rounds: a seeded generator with the statistics the real protocol has. */
import { summarise, type Distribution, type Round } from "@/domain/protocol";
import type { Basis, Noise, VaultConfig } from "@/domain/vault";
import { mulberry32 } from "@/lib/prng";

const TOTAL_ROUNDS = 1024;

export const NOISE: Record<Noise, { label: string; p: number; description: string }> = {
  none: { label: "Clean", p: 0.004, description: "Almost perfect links, like a short lab fibre." },
  low: { label: "Some noise", p: 0.035, description: "A few qubits flip on the way. Error correction fixes them." },
  high: { label: "Very noisy", p: 0.21, description: "So many flips that a spy can't be ruled out." },
};

/** Error rate a spy causes: measuring a GHZ qubit in the wrong basis breaks the correlation in 1 of 4 check rounds. */
export const SPY_ERROR = 0.25;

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
    return { index, parties: Array.from({ length: parties }, (_, i) => i), bases, yCount, kept, check, bits, parity, flipped, broken: flipped !== null, error: check ? flipped !== null : null };
  });
  return summarise(rounds, cfg);
}

/* Mirrors backend/app/quantum/hbb.py key_and_shares: R = d ⊕ p, M = K ⊕ R, S₁ = M ⊕ r₁, Sᵢ = rᵢ. */
import type { Distribution } from "./protocol";
import type { Share } from "./vault";

export interface KeyMaterial {
  R: number[];
  M: number[];
  r: number[][];
  S: number[][];
  K: number[];
  rounds: number[];
}

export const toBits = (bytes: number[]) => bytes.flatMap((b) => Array.from({ length: 8 }, (_, i) => (b >> (7 - i)) & 1));
const toBytes = (bits: number[]) => Array.from({ length: bits.length / 8 }, (_, i) => bits.slice(i * 8, i * 8 + 8).reduce((a, b) => (a << 1) | b, 0));
const xor = (a: number[], b: number[]) => a.map((x, i) => x ^ b[i]);

export function keyMaterial(dist: Distribution, holders: number, key: number[]): KeyMaterial | null {
  const K = toBits(key);
  const rounds = dist.rounds.filter((r) => r.kept && !r.check && r.parties.length === holders + 1).slice(0, K.length);
  if (rounds.length < K.length) return null;
  const R = rounds.map((r) => r.bits[0] ^ r.parity);
  const r = Array.from({ length: holders }, (_, i) => rounds.map((x) => x.bits[i + 1]));
  const M = xor(K, R);
  const S = r.map((ri, i) => (i === 0 ? xor(M, ri) : ri));
  return { R, M, r, S, K, rounds: rounds.map((x) => x.index) };
}

export interface LinkKeyMaterial {
  d: number[];
  p: number[];
  vault: number[];
  r: number[];
  rounds: number[];
}

export const LINK_KEY_BITS = 256;

export function linkKeyMaterial(dist: Distribution, holder: number): LinkKeyMaterial | null {
  const rounds = dist.rounds.filter((r) => r.kept && !r.check && r.parties.length === 2 && r.parties[1] === holder).slice(0, LINK_KEY_BITS);
  if (rounds.length < LINK_KEY_BITS) return null;
  const d = rounds.map((r) => r.bits[0]);
  const p = rounds.map((r) => r.parity);
  return { d, p, vault: xor(d, p), r: rounds.map((x) => x.bits[1]), rounds: rounds.map((x) => x.index) };
}

export function matchesShares(km: KeyMaterial, shares: Share[], order: string[]): boolean {
  return order.every((id, i) => {
    const s = shares.find((x) => x.holderId === id);
    const mine = toBytes(km.S[i]);
    return !!s && s.bytes.length === mine.length && s.bytes.every((b, j) => b === mine[j]);
  });
}

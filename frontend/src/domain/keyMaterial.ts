/* How the GHZ rounds lock K into shares (all-N mode), rebuilt from the rounds the backend returned.
   Mirrors backend app/quantum/hbb.py key_and_shares:
     key rounds = kept, not tested, in round order; the first 256 are used
     r_i = holder i's bits      R = d ⊕ p (the vault's bit XOR the round's parity)
     M = K ⊕ R (public)         S_1 = M ⊕ r_1,  S_i = r_i   →  S_1 ⊕ … ⊕ S_N = K
   Pure. Returns null when the rounds can't give it (any-k mode, too few key rounds). */
import type { Distribution } from "./protocol";
import type { Share } from "./vault";

export interface KeyMaterial {
  R: number[]; // 256 bits
  M: number[];
  r: number[][]; // r_i per holder
  S: number[][]; // S_i per holder
  K: number[];
  rounds: number[]; // the round each column came from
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

/** How one holder's link carries their link key q (any-k mode). The same lock as all-N with one holder:
     R = d ⊕ p over the link's key rounds     M = q ⊕ R (public)     the holder takes q = M ⊕ r */
export interface LinkKeyMaterial {
  q: number[]; // 256 bits, drawn by the vault from the QRNG
  R: number[];
  M: number[];
  r: number[]; // the holder's results
  got: number[]; // M ⊕ r: the holder's copy of q
  rounds: number[];
}

export function linkKeyMaterial(dist: Distribution, holder: number, key: number[]): LinkKeyMaterial | null {
  const q = toBits(key);
  const rounds = dist.rounds.filter((r) => r.kept && !r.check && r.parties.length === 2 && r.parties[1] === holder).slice(0, q.length);
  if (rounds.length < q.length) return null;
  const R = rounds.map((r) => r.bits[0] ^ r.parity);
  const r = rounds.map((x) => x.bits[1]);
  const M = xor(q, R);
  return { q, R, M, r, got: xor(M, r), rounds: rounds.map((x) => x.index) };
}

/** True when the rebuilt shares are exactly the ones the vault handed out (so the picture is the real one). */
export function matchesShares(km: KeyMaterial, shares: Share[], order: string[]): boolean {
  return order.every((id, i) => {
    const s = shares.find((x) => x.holderId === id);
    const mine = toBytes(km.S[i]);
    return !!s && s.bytes.length === mine.length && s.bytes.every((b, j) => b === mine[j]);
  });
}

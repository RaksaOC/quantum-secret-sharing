/* Mock key material: random bytes, and "reconstructing" checks who handed in a share instead of
   doing real Shamir maths. Enough to click through the rules with no backend. */
import type { ReconstructResult, Share, VaultConfig, VaultKey } from "@/domain/vault";
import { mulberry32, randomHex, xorBytes } from "@/lib/prng";

export function makeVaultKey(seed: number, size: number): VaultKey {
  const rand = mulberry32(seed ^ 0x9e3779b9);
  return { id: `mock-${seed}`, key: randomHex(rand, 32), nonce: randomHex(rand, 12), cipherHead: randomHex(rand, 24), tag: randomHex(rand, 16), sealedSize: size + 28, qrng: null };
}

/**
 * All N: shares that XOR to K (K = S1 ⊕ S2 ⊕ … ⊕ SN), the outcome GHZ-based sharing gives.
 * k of N: Shamir points (random-looking here).
 */
export function makeShares(cfg: VaultConfig, key: number[], seed: number): Share[] {
  const rand = mulberry32(seed ^ 0x5bd1e995);
  if (cfg.rule === "all") {
    const rest = cfg.holders.slice(1).map(() => randomHex(rand, 32));
    return [xorBytes(key, ...rest), ...rest].map((bytes, i) => ({ holderId: cfg.holders[i].id, x: i + 1, bytes }));
  }
  return cfg.holders.map((h, i) => ({ holderId: h.id, x: i + 1, bytes: randomHex(rand, 32) }));
}

export function reconstruct(cfg: VaultConfig, key: number[], shares: Share[], present: string[]): ReconstructResult {
  const need = cfg.rule === "all" ? cfg.holders.length : cfg.k;
  const used = shares.filter((s) => present.includes(s.holderId)).map((s) => s.bytes);
  const have = used.length;
  if (have >= need) return { ok: true, combined: key, have, need, envelopeBytes: null };
  // too few shares: the result looks just as random as K, but isn't K
  const mixed = used.length ? xorBytes(...used) : key.map(() => 0);
  return {
    ok: false,
    combined:
      cfg.rule === "all"
        ? mixed
        : xorBytes(
            mixed,
            key.map((b, i) => (b * 7 + i * 13) & 255),
          ),
    have,
    need,
    envelopeBytes: null,
  };
}

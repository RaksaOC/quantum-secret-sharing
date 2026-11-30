/* The vault's shapes. Pure types: no fetch, no React. Mirrors backend/app/schemas/vault.py. */

export type Basis = "X" | "Y";
export type Rule = "all" | "threshold";
export type Noise = "none" | "low" | "high";

export interface Holder {
  id: string;
  name: string;
  role: string;
}

export interface VaultConfig {
  holders: Holder[];
  rule: Rule;
  /** shares needed when rule is "threshold" */
  k: number;
  /** id of the holder whose quantum link is tapped, or null */
  eve: string | null;
  noise: Noise;
}

export interface VaultFile {
  name: string;
  size: number;
  type: string;
  blob: Blob;
}

/** What step 2 (Encrypt) produces: the key K and the AES-256-GCM output. */
export interface VaultKey {
  id: string; // the vault id
  key: number[]; // K, 32 bytes = 256 bits (shown for the demo; a real vault never returns it)
  nonce: number[]; // 12 bytes
  cipherHead: number[]; // first bytes of the encrypted PDF
  tag: number[]; // 16-byte GCM tag
  sealedSize: number; // nonce + ciphertext + tag
  qrng: { jobs: number; bitsUsed: number; ms: number } | null; // how K was drawn (null in mock mode)
}

export interface Share {
  holderId: string;
  x: number; // share number (the x in Shamir's (x, y) points)
  bytes: number[];
}

export interface ReconstructResult {
  ok: boolean; // the AES-GCM tag accepted the rebuilt key
  combined: number[]; // the key the shares produce
  have: number;
  need: number;
  envelopeBytes: number | null; // one share sealed back to the vault with ML-KEM-768
}

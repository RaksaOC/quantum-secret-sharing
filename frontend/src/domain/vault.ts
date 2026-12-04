/* The vault's shapes. Pure types: no fetch, no React. Mirrors backend/app/schemas/vault.py. */

export type Basis = "X" | "Y";
export type Rule = "all" | "threshold";
export type Noise = "none" | "high";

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
  /** ids of the holders whose quantum links Eve taps: none, one or several */
  eve: string[];
  noise: Noise;
  /** Noisy channel: depolarising error on every gate, 0 to 0.15 */
  p: number;
  /** Noisy channel: readout error on every result, 0 to 0.10 */
  r: number;
  /** Error suppression: the Y basis as one gate instead of two */
  suppress: boolean;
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
}

export interface Share {
  holderId: string;
  x: number; // share number (the x in Shamir's (x, y) points)
  bytes: number[];
}

/** ML-KEM-768: one public key. The private key dk stays with its owner and is never sent. */
export interface KemKey {
  owner: string; // a holder id, or "vault"
  ekBytes: number; // 1,184
  ekHead: number[]; // first bytes, for display
}

/** A share sealed with ML-KEM: the ciphertext ct plus the share under AES-GCM with L = HKDF(ss). */
export interface Envelope {
  holderId: string;
  ctBytes: number; // 1,088
  sealedBytes: number; // nonce + share + tag
  opened: boolean;
}

/** Step 5.1: fresh key pairs for the vault and every holder, made once the shares exist. */
export interface KemKeys {
  vault: KemKey;
  holders: KemKey[];
}

/** Step 5.3, any-k mode: each Shamir share sealed to its holder with L = HKDF(ss ‖ q). */
export interface Sealing {
  deliveries: Envelope[];
}

export interface ReconstructResult {
  ok: boolean; // the AES-GCM tag accepted the rebuilt key
  combined: number[]; // the key the shares produce
  have: number;
  need: number;
  envelopes: Envelope[]; // each present holder's sealed share
}

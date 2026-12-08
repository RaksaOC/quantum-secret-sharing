/* Mirrors backend/app/schemas/vault.py. */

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
  k: number;
  eve: string[];
  noise: Noise;
  p: number;
  r: number;
  suppress: boolean;
}

export interface VaultFile {
  name: string;
  size: number;
  type: string;
  blob: Blob;
}

export interface VaultKey {
  id: string;
  key: number[]; // K, 32 bytes = 256 bits (shown for the demo; a real vault never returns it)
  nonce: number[];
  cipherHead: number[];
  tag: number[];
  sealedSize: number;
}

export interface Share {
  holderId: string;
  x: number;
  bytes: number[];
}

export interface KemKey {
  owner: string;
  ekBytes: number;
  ekHead: number[];
}

export interface Envelope {
  holderId: string;
  ctBytes: number;
  sealedBytes: number;
  opened: boolean;
}

export interface KemKeys {
  vault: KemKey;
  holders: KemKey[];
}

export interface Sealing {
  deliveries: Envelope[];
}

export interface ReconstructResult {
  ok: boolean;
  combined: number[];
  have: number;
  need: number;
  envelopes: Envelope[];
}

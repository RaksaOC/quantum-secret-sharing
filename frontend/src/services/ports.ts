/* Ports: what the UI needs from "the backend", as interfaces. Hooks and components only use these,
   so the real API (src/data/api) and the mock (src/data/mock) are interchangeable. */
import type { Distribution } from "@/domain/protocol";
import type { KemKeys, ReconstructResult, Sealing, Share, VaultConfig, VaultFile, VaultKey } from "@/domain/vault";

/** A session read back after a reload: what each step answered last time; null for a step that hasn't run. */
export interface VaultSnapshot {
  vkey: VaultKey;
  dist: Distribution | null;
  shares: Share[] | null;
  keys: KemKeys | null;
  sealed: Sealing | null;
  result: ReconstructResult | null;
}

export interface VaultService {
  /** Step 2: K from the QRNG, then AES-256-GCM over the file. */
  create(file: VaultFile): Promise<VaultKey>;
  /** Step 3: the quantum distribution. Shares only exist if the checks passed. */
  distribute(vault: VaultKey, cfg: VaultConfig): Promise<{ dist: Distribution; shares: Share[] | null }>;
  /** Step 5.1: ML-KEM-768 key generation for the vault and every holder. */
  keygen(vault: VaultKey, cfg: VaultConfig): Promise<KemKeys>;
  /** Step 5.3, any-k mode: seal each share to its holder (ML-KEM + quantum link key). */
  seal(vault: VaultKey, cfg: VaultConfig): Promise<Sealing>;
  /** Step 5: the present holders send their shares back (sealed with ML-KEM) and the vault combines them. */
  reconstruct(vault: VaultKey, cfg: VaultConfig, shares: Share[], present: string[]): Promise<ReconstructResult>;
  /** Step 6: AES-GCM decrypt with the rebuilt key. Resolves to the decrypted file. */
  unlock(vault: VaultKey, original: VaultFile): Promise<VaultFile>;
  /** The session so far (after a reload). Throws a "not_found" ServiceError if it no longer exists. */
  load(id: string, cfg: VaultConfig): Promise<VaultSnapshot>;
  /** Start over: delete the session. No error if it is already gone. */
  remove(id: string): Promise<void>;
}

export interface Health {
  qiskit: string | null;
  qiskitAer: string | null;
  cryptography: string | null;
}

export interface HealthService {
  check(): Promise<Health>;
}

export type DataSource = "api" | "mock";

export interface Services {
  source: DataSource;
  vault: VaultService;
  health: HealthService;
}

/** Every adapter throws this, so the UI can show one kind of error. */
export type ErrorKind = "offline" | "invalid" | "not_found" | "conflict" | "server";

export class ServiceError extends Error {
  constructor(
    public kind: ErrorKind,
    message: string,
  ) {
    super(message);
    this.name = "ServiceError";
  }
}

/** A message for any thrown value. */
export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Please try again.");

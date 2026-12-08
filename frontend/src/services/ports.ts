import type { Distribution } from "@/domain/protocol";
import type { KemKeys, ReconstructResult, Sealing, Share, VaultConfig, VaultFile, VaultKey } from "@/domain/vault";

export interface VaultSnapshot {
  vkey: VaultKey;
  dist: Distribution | null;
  shares: Share[] | null;
  keys: KemKeys | null;
  sealed: Sealing | null;
  result: ReconstructResult | null;
}

export interface VaultService {
  create(file: VaultFile): Promise<VaultKey>;
  distribute(vault: VaultKey, cfg: VaultConfig): Promise<{ dist: Distribution; shares: Share[] | null }>;
  keygen(vault: VaultKey, cfg: VaultConfig): Promise<KemKeys>;
  seal(vault: VaultKey, cfg: VaultConfig): Promise<Sealing>;
  reconstruct(vault: VaultKey, cfg: VaultConfig, shares: Share[], present: string[]): Promise<ReconstructResult>;
  unlock(vault: VaultKey, original: VaultFile): Promise<VaultFile>;
  load(id: string, cfg: VaultConfig): Promise<VaultSnapshot>;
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

export interface Services {
  vault: VaultService;
  health: HealthService;
}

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

export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Please try again.");

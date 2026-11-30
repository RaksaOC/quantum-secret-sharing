import type { Distribution } from "@/domain/protocol";
import type { ReconstructResult, Share, VaultConfig, VaultFile, VaultKey } from "@/domain/vault";

export interface VaultService {
  create(file: VaultFile): Promise<VaultKey>;
  /** shares is null when the run was aborted */
  distribute(id: string, cfg: VaultConfig): Promise<{ distribution: Distribution; shares: Share[] | null }>;
  reconstruct(id: string, present: string[]): Promise<ReconstructResult>;
  unlock(id: string): Promise<Blob>;
}

export interface HealthInfo {
  status: "ok";
  qiskit: string | null;
  qiskitAer: string | null;
  cryptography: string | null;
}

export interface HealthService {
  check(): Promise<HealthInfo>;
}

export interface Services {
  source: "api" | "mock";
  vault: VaultService;
  health: HealthService;
}

export type ServiceErrorKind = "offline" | "not_found" | "conflict" | "invalid" | "server";

export class ServiceError extends Error {
  constructor(
    public kind: ServiceErrorKind,
    message: string,
  ) {
    super(message);
    this.name = "ServiceError";
  }
}

export const errorMessage = (e: unknown) => (e instanceof ServiceError ? e.message : "Something went wrong. Please try again.");

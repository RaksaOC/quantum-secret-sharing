/* What the backend sends: every JSON response is an ApiResponse<T> (backend/app/schemas/envelope.py),
   and T is one of the payloads below (backend/app/schemas/vault.py). Same field names as the backend. */
import type { Basis } from "@/domain/vault";

/** Outcome kinds, the same strings as the backend's Code. */
export type ApiCode = "ok" | "invalid" | "not_found" | "conflict" | "server";

/** The envelope: the HTTP status and request path, repeated in the body, then the payload or the reason it failed. */
export interface ApiResponse<T> {
  status: number;
  code: ApiCode;
  path: string;
  data: T | null; // null on an error
  message: string | null; // null on success
}

export interface HealthDto {
  qiskit: string | null;
  qiskit_aer: string | null;
  cryptography: string | null;
}

export interface CreateDto {
  session_id: string;
  sealed_size: number;
  nonce_hex: string;
  cipher_head_hex: string;
  tag_hex: string;
  key_hex: string;
}

export interface RoundDto {
  index: number;
  parties: number[];
  bases: Basis[];
  bits: number[];
  kept: boolean;
  check: boolean;
  parity: number | null;
  broken: boolean;
  error: boolean | null;
}

export interface KemKeyDto {
  owner: string;
  ek_bytes: number;
  ek_head_hex: string;
}

export interface EnvelopeDto {
  holder_id: string;
  ct_bytes: number;
  sealed_bytes: number;
  opened: boolean;
}

export interface DistributeDto {
  rounds: RoundDto[];
  aborted: boolean;
  reason: "ok" | "spy" | "noise";
  /** the test passed, but noise left wrong key bits (older sessions lack it) */
  undelivered?: boolean;
  mermin: { S: number; quantum: number; classical: number } | null;
  links: { q_hex: string; accepted: boolean; delivered: boolean }[] | null;
  shares: { holder_id: string; x: number; hex: string }[] | null;
}

export interface KeygenDto {
  vault: KemKeyDto;
  holders: KemKeyDto[];
}

export interface SealDto {
  deliveries: EnvelopeDto[];
}

/** GET /vault/{id}: what each step answered last time; null for a step that hasn't run. */
export interface SessionDto {
  session_id: string;
  filename: string;
  create: CreateDto;
  distribute: DistributeDto | null;
  keygen: KeygenDto | null;
  seal: SealDto | null;
  reconstruct: ReconstructDto | null;
}

export interface ReconstructDto {
  ok: boolean;
  have: number;
  need: number;
  combined_hex: string;
  envelopes: EnvelopeDto[];
}

/* Same names as backend/app/schemas. */
import type { Basis } from "@/domain/vault";

export interface HealthDto {
  status: "ok";
  qiskit: string | null;
  qiskit_aer: string | null;
  cryptography: string | null;
}

export interface CreateDto {
  session_id: string;
  filename: string;
  size: number;
  sealed_size: number;
  nonce_hex: string;
  cipher_head_hex: string;
  tag_hex: string;
  key_hex: string;
  key_fingerprint: string;
  qrng: { jobs: number; bits_used: number; ms: number };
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
  flipped: number | null;
  error: boolean | null;
}

export interface DistributeDto {
  n_qubits: number;
  rounds: RoundDto[];
  kept: number;
  checks: number;
  errors: number;
  error_rate: number;
  threshold: number;
  aborted: boolean;
  reason: "ok" | "spy" | "noise";
  mermin: { S: number; quantum: number; classical: number } | null;
  mitigated: { e: number; S: number | null } | null;
  links: { holder_id: string; error_rate: number; check_rounds: number; accepted: boolean; delivered: boolean }[] | null;
  shares: { holder_id: string; x: number; hex: string }[] | null;
  mask_hex: string | null;
  noise: { p: number; r: number };
  qrng_jobs: number;
  ms: number;
}

export interface ReconstructDto {
  ok: boolean;
  have: number;
  need: number;
  combined_hex: string;
  combined_fingerprint: string;
  key_fingerprint: string;
  envelope_bytes: number;
}

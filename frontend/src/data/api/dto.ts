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
  key_hex: string;
  key_fingerprint: string;
  nonce_hex: string;
  cipher_head_hex: string;
  tag_hex: string;
  sealed_size: number;
  qrng: { jobs: number; bits_used: number; ms: number };
}

export interface RoundDto {
  index: number;
  parties: number[];
  bases: Basis[];
  bits: number[];
  kept: boolean;
  check: boolean;
  parity: number;
  broken: boolean;
  error: boolean | null;
}

export interface DistributeDto {
  session_id: string;
  n_qubits: number;
  rounds: RoundDto[];
  error_rate: number;
  threshold: number;
  aborted: boolean;
  reason: "ok" | "spy" | "noise";
  mermin: { S: number; quantum: number; classical: number } | null;
  mitigated: { error_rate: number; S: number } | null;
  links: { holder_id: string; error_rate: number; check_rounds: number; accepted: boolean; delivered: boolean }[];
  mask_hex: string | null;
  shares: { holder_id: string; x: number; share_hex: string }[] | null;
  ms: number;
}

export interface ReconstructDto {
  ok: boolean;
  combined_hex: string;
  have: number;
  need: number;
  envelope_bytes: number;
}

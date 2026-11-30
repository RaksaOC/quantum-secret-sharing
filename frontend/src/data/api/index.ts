import { summarise, type Distribution, type Round } from "@/domain/protocol";
import type { VaultConfig } from "@/domain/vault";
import type { Services } from "@/services/ports";
import type { CreateDto, DistributeDto, HealthDto, ReconstructDto, RoundDto } from "./dto";
import { http } from "./http";

const bytes = (hex: string) => (hex.match(/../g) ?? []).map((b) => parseInt(b, 16));
const vaultPath = (id: string, action: string) => `/vault/${encodeURIComponent(id)}/${action}`;

function toRound(r: RoundDto, eveAt: number): Round {
  return {
    ...r,
    yCount: r.bases.filter((b) => b === "Y").length,
    flipped: r.broken && eveAt > 0 && r.parties.includes(eveAt) ? eveAt : null,
  };
}

function toDistribution(d: DistributeDto, cfg: VaultConfig): Distribution {
  const eveAt = cfg.holders.findIndex((h) => h.id === cfg.eve) + 1;
  return {
    ...summarise(d.rounds.map((r) => toRound(r, eveAt)), cfg),
    aborted: d.aborted,
    reason: d.reason,
    mermin: d.mermin,
    run: {
      qubits: d.n_qubits,
      ms: d.ms,
      errorRate: d.error_rate,
      threshold: d.threshold,
      maskHex: d.mask_hex,
      links: d.links.map((l) => ({
        holderId: l.holder_id,
        errorRate: l.error_rate,
        checks: l.check_rounds,
        accepted: l.accepted,
        delivered: l.delivered,
      })),
      mitigated: d.mitigated && { errorRate: d.mitigated.error_rate, S: d.mitigated.S },
    },
  };
}

export function createApiServices(): Services {
  return {
    source: "api",
    vault: {
      async create(file) {
        const form = new FormData();
        form.set("file", file.blob, file.name);
        const d = await http.json<CreateDto>("/vault/create", { method: "POST", body: form });
        return {
          id: d.session_id,
          key: bytes(d.key_hex),
          nonce: bytes(d.nonce_hex),
          cipherHead: bytes(d.cipher_head_hex),
          tag: bytes(d.tag_hex),
          sealedSize: d.sealed_size,
          qrng: { jobs: d.qrng.jobs, bitsUsed: d.qrng.bits_used, ms: d.qrng.ms },
        };
      },
      async distribute(id, cfg) {
        const { rule, k, eve, noise } = cfg;
        const holders = cfg.holders.map(({ id, name }) => ({ id, name }));
        const d = await http.post<DistributeDto>(vaultPath(id, "distribute"), { holders, rule, k, eve, noise });
        const shares = d.shares?.map((s) => ({ holderId: s.holder_id, x: s.x, bytes: bytes(s.share_hex) })) ?? null;
        return { distribution: toDistribution(d, cfg), shares };
      },
      async reconstruct(id, present) {
        const d = await http.post<ReconstructDto>(vaultPath(id, "reconstruct"), { present });
        return { ok: d.ok, combined: bytes(d.combined_hex), have: d.have, need: d.need, envelopeBytes: d.envelope_bytes };
      },
      unlock: (id) => http.blob(vaultPath(id, "unlock"), { method: "POST" }),
    },
    health: {
      async check() {
        const { qiskit_aer, ...rest } = await http.json<HealthDto>("/health", { cache: "no-store" });
        return { ...rest, qiskitAer: qiskit_aer };
      },
    },
  };
}

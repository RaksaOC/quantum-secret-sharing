import { summarise, type Distribution, type Round } from "@/domain/protocol";
import type { VaultConfig } from "@/domain/vault";
import type { Services } from "@/services/ports";
import type { CreateDto, DistributeDto, HealthDto, ReconstructDto, RoundDto } from "./dto";
import { http } from "./http";

const bytes = (hex: string) => (hex.match(/../g) ?? []).map((b) => parseInt(b, 16));
const vaultPath = (id: string, action: string) => `/vault/${encodeURIComponent(id)}/${action}`;

const toRound = (r: RoundDto): Round => ({
  ...r,
  yCount: r.bases.filter((b) => b === "Y").length,
  parity: r.parity ?? 0,
});

function toDistribution(d: DistributeDto, cfg: VaultConfig): Distribution {
  const tally = summarise(d.rounds.map(toRound), cfg);
  return {
    ...tally,
    aborted: d.aborted,
    reason: d.reason,
    mermin: d.mermin ?? tally.mermin,
    run: {
      ms: d.ms,
      qrngJobs: d.qrng_jobs,
      nQubits: d.n_qubits,
      noise: d.noise,
      mitigated: d.mitigated,
      links:
        d.links?.map((l) => ({ holderId: l.holder_id, errorRate: l.error_rate, accepted: l.accepted, delivered: l.delivered })) ?? null,
      maskHex: d.mask_hex,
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
      async distribute(vault, cfg) {
        const { rule, k, eve, noise } = cfg;
        const holders = cfg.holders.map(({ id, name }) => ({ id, name }));
        const d = await http.post<DistributeDto>(vaultPath(vault.id, "distribute"), { holders, rule, k, eve, noise });
        const shares = d.shares?.map((s) => ({ holderId: s.holder_id, x: s.x, bytes: bytes(s.hex) })) ?? null;
        return { dist: toDistribution(d, cfg), shares };
      },
      async reconstruct(vault, _cfg, _shares, present) {
        const d = await http.post<ReconstructDto>(vaultPath(vault.id, "reconstruct"), { present });
        return { ok: d.ok, combined: bytes(d.combined_hex), have: d.have, need: d.need, envelopeBytes: d.envelope_bytes };
      },
      async unlock(vault, original) {
        const blob = await http.blob(vaultPath(vault.id, "unlock"), { method: "POST" });
        return { name: original.name, size: blob.size, type: original.type, blob };
      },
    },
    health: {
      async check() {
        const d = await http.json<HealthDto>("/health", { cache: "no-store" });
        return { ok: d.status === "ok", qiskit: d.qiskit, qiskitAer: d.qiskit_aer, cryptography: d.cryptography };
      },
    },
  };
}

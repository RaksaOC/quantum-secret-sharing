import { summarise, type Distribution, type Round } from "@/domain/protocol";
import type { VaultConfig } from "@/domain/vault";
import type { Services } from "@/services/ports";
import type { CreateDto, DistributeDto, EnvelopeDto, HealthDto, KemKeyDto, KeygenDto, ReconstructDto, RoundDto, SealDto } from "./dto";
import { http } from "./http";

const bytes = (hex: string) => (hex.match(/../g) ?? []).map((b) => parseInt(b, 16));
const vaultPath = (id: string, action: string) => `/vault/${encodeURIComponent(id)}/${action}`;

const toKey = (k: KemKeyDto) => ({ owner: k.owner, ekBytes: k.ek_bytes, ekHead: bytes(k.ek_head_hex) });
const toEnvelope = (e: EnvelopeDto) => ({ holderId: e.holder_id, ctBytes: e.ct_bytes, sealedBytes: e.sealed_bytes, opened: e.opened });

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
    undelivered: Boolean(d.links?.some((l) => l.accepted && !l.delivered)),
    linkKeys: d.links?.map((l) => bytes(l.q_hex)),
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
        };
      },
      async distribute(vault, cfg) {
        const { rule, k, eve, noise } = cfg;
        const holders = cfg.holders.map(({ id, name }) => ({ id, name }));
        const d = await http.post<DistributeDto>(vaultPath(vault.id, "distribute"), { holders, rule, k, eve, noise });
        const shares = d.shares?.map((s) => ({ holderId: s.holder_id, x: s.x, bytes: bytes(s.hex) })) ?? null;
        return { dist: toDistribution(d, cfg), shares };
      },
      async keygen(vault) {
        const d = await http.post<KeygenDto>(vaultPath(vault.id, "keygen"), {});
        return { vault: toKey(d.vault), holders: d.holders.map(toKey) };
      },
      async seal(vault) {
        const d = await http.post<SealDto>(vaultPath(vault.id, "seal"), {});
        return { deliveries: d.deliveries.map(toEnvelope) };
      },
      async reconstruct(vault, _cfg, _shares, present) {
        const d = await http.post<ReconstructDto>(vaultPath(vault.id, "reconstruct"), { present });
        return { ok: d.ok, combined: bytes(d.combined_hex), have: d.have, need: d.need, envelopes: d.envelopes.map(toEnvelope) };
      },
      async unlock(vault, original) {
        const blob = await http.blob(vaultPath(vault.id, "unlock"), { method: "POST" });
        return { name: original.name, size: blob.size, type: original.type, blob };
      },
    },
    health: {
      async check() {
        const d = await http.json<HealthDto>("/health", { cache: "no-store" });
        return { qiskit: d.qiskit, qiskitAer: d.qiskit_aer, cryptography: d.cryptography };
      },
    },
  };
}

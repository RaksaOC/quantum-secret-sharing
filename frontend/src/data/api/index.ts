import { summarise, type Distribution, type Round } from "@/domain/protocol";
import type { VaultConfig } from "@/domain/vault";
import type { Services } from "@/services/ports";
import type { CreateDto, DistributeDto, EnvelopeDto, HealthDto, KemKeyDto, KeygenDto, ReconstructDto, RoundDto, SealDto, SessionDto } from "./dto";
import { http } from "./http";

const bytes = (hex: string) => (hex.match(/../g) ?? []).map((b) => parseInt(b, 16));
const vaultPath = (id: string, action = "") => `/vault/${encodeURIComponent(id)}${action && `/${action}`}`;

const toKey = (k: KemKeyDto) => ({ owner: k.owner, ekBytes: k.ek_bytes, ekHead: bytes(k.ek_head_hex) });
const toEnvelope = (e: EnvelopeDto) => ({ holderId: e.holder_id, ctBytes: e.ct_bytes, sealedBytes: e.sealed_bytes, opened: e.opened });

const toRound = (r: RoundDto): Round => ({
  ...r,
  yCount: r.bases.filter((b) => b === "Y").length,
  parity: r.parity ?? 0,
});

const toVaultKey = (d: CreateDto) => ({
  id: d.session_id,
  key: bytes(d.key_hex),
  nonce: bytes(d.nonce_hex),
  cipherHead: bytes(d.cipher_head_hex),
  tag: bytes(d.tag_hex),
  sealedSize: d.sealed_size,
});
const toShares = (d: DistributeDto) => d.shares?.map((s) => ({ holderId: s.holder_id, x: s.x, bytes: bytes(s.hex) })) ?? null;
const toKeys = (d: KeygenDto) => ({ vault: toKey(d.vault), holders: d.holders.map(toKey) });
const toSealing = (d: SealDto) => ({ deliveries: d.deliveries.map(toEnvelope) });
const toResult = (d: ReconstructDto) => ({ ok: d.ok, combined: bytes(d.combined_hex), have: d.have, need: d.need, envelopes: d.envelopes.map(toEnvelope) });

function toDistribution(d: DistributeDto, cfg: VaultConfig): Distribution {
  const tally = summarise(d.rounds.map(toRound), cfg);
  return {
    ...tally,
    aborted: d.aborted,
    reason: d.reason,
    mermin: d.mermin ?? tally.mermin,
    undelivered: Boolean(d.undelivered || d.links?.some((l) => l.accepted && !l.delivered)),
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
        return toVaultKey(await http.json<CreateDto>("/vault/create", { method: "POST", body: form }));
      },
      async distribute(vault, cfg) {
        const { rule, k, eve, noise, p, r, suppress } = cfg;
        const holders = cfg.holders.map(({ id, name }) => ({ id, name }));
        const d = await http.post<DistributeDto>(vaultPath(vault.id, "distribute"), { holders, rule, k, eve, noise, p, r, suppress });
        return { dist: toDistribution(d, cfg), shares: toShares(d) };
      },
      async keygen(vault) {
        return toKeys(await http.post<KeygenDto>(vaultPath(vault.id, "keygen"), {}));
      },
      async seal(vault) {
        return toSealing(await http.post<SealDto>(vaultPath(vault.id, "seal"), {}));
      },
      async reconstruct(vault, _cfg, _shares, present) {
        return toResult(await http.post<ReconstructDto>(vaultPath(vault.id, "reconstruct"), { present }));
      },
      async unlock(vault, original) {
        const blob = await http.blob(vaultPath(vault.id, "unlock"), { method: "POST" });
        return { name: original.name, size: blob.size, type: original.type, blob };
      },
      async load(id, cfg) {
        const d = await http.json<SessionDto>(vaultPath(id), { cache: "no-store" });
        return {
          vkey: toVaultKey(d.create),
          dist: d.distribute && toDistribution(d.distribute, cfg),
          shares: d.distribute && toShares(d.distribute),
          keys: d.keygen && toKeys(d.keygen),
          sealed: d.seal && toSealing(d.seal),
          result: d.reconstruct && toResult(d.reconstruct),
        };
      },
      async remove(id) {
        await http.send(vaultPath(id), { method: "DELETE" });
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

/* Mock mode: no backend. A seeded stand-in with the same statistics as the real protocol, so the
   vault can be clicked through offline. It waits a little on each call, like the real API does. */
import { ServiceError, type Services, type VaultSnapshot } from "@/services/ports";
import { makeKeys, makeSealing, makeShares, makeVaultKey, reconstruct } from "./keys";
import { distribute } from "./protocol";

const wait = () => new Promise((r) => setTimeout(r, 200 + Math.random() * 300));

export function createMockServices(): Services {
  let seed = 7;
  /** Sessions live in this tab only: after a reload the mock has none, and the page starts over. */
  const sessions = new Map<string, VaultSnapshot>();
  const keep = (id: string, patch: Partial<VaultSnapshot>) => {
    const s = sessions.get(id);
    if (s) sessions.set(id, { ...s, ...patch });
  };
  return {
    source: "mock",
    vault: {
      async create(file) {
        await wait();
        const vkey = makeVaultKey(++seed, file.size);
        sessions.set(vkey.id, { vkey, dist: null, shares: null, keys: null, sealed: null, result: null });
        return vkey;
      },
      async distribute(vault, cfg) {
        await wait();
        const dist = distribute(cfg, ++seed);
        const shares = dist.aborted ? null : makeShares(cfg, vault.key, seed);
        keep(vault.id, { dist, shares, keys: null, sealed: null, result: null });
        return { dist, shares };
      },
      async keygen(vault, cfg) {
        await wait();
        const keys = makeKeys(cfg, ++seed);
        keep(vault.id, { keys, sealed: null, result: null });
        return keys;
      },
      async seal(vault, cfg) {
        await wait();
        const sealed = makeSealing(cfg);
        keep(vault.id, { sealed, result: null });
        return sealed;
      },
      async reconstruct(vault, cfg, shares, present) {
        await wait();
        const result = reconstruct(cfg, vault.key, shares, present);
        keep(vault.id, { result });
        return result;
      },
      async unlock(_vault, original) {
        await wait();
        return original;
      },
      async load(id) {
        const s = sessions.get(id);
        if (!s) throw new ServiceError("not_found", "That session no longer exists.");
        return s;
      },
      async remove(id) {
        sessions.delete(id);
      },
    },
    health: { check: async () => ({ qiskit: null, qiskitAer: null, cryptography: null }) },
  };
}

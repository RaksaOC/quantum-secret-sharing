/* Mock mode: no backend. A seeded stand-in with the same statistics as the real protocol, so the
   vault can be clicked through offline. It waits a little on each call, like the real API does. */
import type { Services } from "@/services/ports";
import { makeKeys, makeSealing, makeShares, makeVaultKey, reconstruct } from "./keys";
import { distribute } from "./protocol";

const wait = () => new Promise((r) => setTimeout(r, 200 + Math.random() * 300));

export function createMockServices(): Services {
  let seed = 7;
  return {
    source: "mock",
    vault: {
      async create(file) {
        await wait();
        return makeVaultKey(++seed, file.size);
      },
      async distribute(vault, cfg) {
        await wait();
        const dist = distribute(cfg, ++seed);
        return { dist, shares: dist.aborted ? null : makeShares(cfg, vault.key, seed) };
      },
      async keygen(_vault, cfg) {
        await wait();
        return makeKeys(cfg, ++seed);
      },
      async seal(_vault, cfg) {
        await wait();
        return makeSealing(cfg);
      },
      async reconstruct(vault, cfg, shares, present) {
        await wait();
        return reconstruct(cfg, vault.key, shares, present);
      },
      async unlock(_vault, original) {
        await wait();
        return original;
      },
    },
    health: { check: async () => ({ qiskit: null, qiskitAer: null, cryptography: null }) },
  };
}

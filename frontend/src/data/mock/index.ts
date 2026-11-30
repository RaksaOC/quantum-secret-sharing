import type { Share, VaultConfig, VaultFile, VaultKey } from "@/domain/vault";
import { ServiceError, type Services } from "@/services/ports";
import { makeShares, makeVaultKey, reconstruct } from "./keys";
import { distribute } from "./protocol";

interface Session {
  file: VaultFile;
  key: VaultKey;
  cfg: VaultConfig | null;
  shares: Share[];
  open: boolean;
}

export function createMockServices(): Services {
  const sessions = new Map<string, Session>();
  let seed = 7;
  const get = (id: string) => {
    const s = sessions.get(id);
    if (!s) throw new ServiceError("not_found", "That vault no longer exists.");
    return s;
  };

  return {
    source: "mock",
    vault: {
      async create(file) {
        seed += 1;
        const id = `mock-${seed}`;
        const key = makeVaultKey(id, file.size, seed);
        sessions.set(id, { file, key, cfg: null, shares: [], open: false });
        return key;
      },
      async distribute(id, cfg) {
        const s = get(id);
        seed += 1;
        const distribution = distribute(cfg, seed);
        const shares = distribution.aborted ? null : makeShares(cfg, s.key.key, seed);
        sessions.set(id, { ...s, cfg: shares && cfg, shares: shares ?? [], open: false });
        return { distribution, shares };
      },
      async reconstruct(id, present) {
        const s = get(id);
        if (!s.cfg) throw new ServiceError("conflict", "The key has not been distributed yet.");
        const result = reconstruct(s.cfg, s.key.key, s.shares, present);
        sessions.set(id, { ...s, open: result.ok });
        return result;
      },
      async unlock(id) {
        const s = get(id);
        if (!s.open) throw new ServiceError("conflict", "Reconstruct the key first.");
        return s.file.blob;
      },
    },
    health: {
      async check() {
        throw new ServiceError("offline", "Mock mode: no backend.");
      },
    },
  };
}

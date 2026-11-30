/* Only the health check is real. Module 3 replaces this with the full adapter. */
import { ServiceError, type Services } from "@/services/ports";

const todo = async (): Promise<never> => {
  throw new ServiceError("server", "data/api is not built yet (Module 3)");
};

async function check() {
  const res = await fetch("/api/health", { cache: "no-store" });
  if (!res.ok) throw new ServiceError("offline", "The quantum backend isn't responding.");
  const h = await res.json();
  return { ok: h.status === "ok", qiskit: h.qiskit, qiskitAer: h.qiskit_aer, cryptography: h.cryptography };
}

export function createApiServices(): Services {
  return { source: "api", vault: { create: todo, distribute: todo, reconstruct: todo, unlock: todo }, health: { check } };
}

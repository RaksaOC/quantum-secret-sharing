"use client";

import { useRef, useState } from "react";
import { DEFAULT_CONFIG, withChannel, type Channel } from "@/domain/participants";
import type { Distribution } from "@/domain/protocol";
import type { ReconstructResult, Rule, Share, VaultConfig, VaultFile, VaultKey } from "@/domain/vault";
import { errorMessage, services } from "@/services";

/** The six steps of the vault. What runs behind each one (quantum, post-quantum, classical) is in domain/layers.ts. */
export const STEPS = [
  { label: "Upload PDF", kind: "classical" },
  { label: "Encrypt", kind: "classical" },
  { label: "Distribute key", kind: "quantum" },
  { label: "Shares", kind: "classical" },
  { label: "Reconstruct", kind: "classical" },
  { label: "Unlock", kind: "classical" },
] as const;

/** Small steps inside a big one, drawn as dots between the numbered nodes. */
export type Substeps = Partial<Record<number, readonly string[]>>;
const BASE_SUBSTEPS: Substeps = {
  1: ["Make K", "Lock the PDF"],
  2: ["Entangle", "Measure one round", "All rounds", "Check for a spy"],
};
/** All-N mode also splits the shares step, following the slides: R, then M = K ⊕ R, then the shares. */
export const substepsFor = (rule: Rule): Substeps => (rule === "all" ? { ...BASE_SUBSTEPS, 3: ["R from the rounds", "Mask M = K ⊕ R", "The shares"] } : BASE_SUBSTEPS);

type Operation = "encrypt" | "distribute" | "reconstruct" | "unlock";

/** One run of the vault: PDF → key → distribution → shares → reconstruct → unlock. Every step goes
    through services.vault (the backend, or the mock), never straight to fetch. */
export function useVault() {
  const [step, setStep] = useState(0);
  const [sub, setSub] = useState(0);
  const [file, setFileState] = useState<VaultFile | null>(null);
  const [vkey, setVkey] = useState<VaultKey | null>(null);
  const [cfg, setCfgState] = useState<VaultConfig>(DEFAULT_CONFIG);
  const [dist, setDist] = useState<Distribution | null>(null);
  const [shares, setShares] = useState<Share[] | null>(null);
  const [present, setPresent] = useState<string[]>(DEFAULT_CONFIG.holders.map((h) => h.id));
  const [result, setResult] = useState<ReconstructResult | null>(null);
  const [opened, setOpened] = useState<VaultFile | null>(null);
  const [busy, setBusy] = useState<Operation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef<{ stale: boolean } | null>(null);

  async function run<T>(operation: Operation, request: () => Promise<T>, update: (value: T) => void) {
    if (pending.current) return false;
    const active = { stale: false };
    pending.current = active;
    setBusy(operation);
    setError(null);

    try {
      const value = await request();
      if (active.stale) return false;
      update(value);
      return true;
    } catch (cause) {
      if (!active.stale) setError(errorMessage(cause));
      return false;
    } finally {
      if (pending.current === active) {
        pending.current = null;
        setBusy(null);
      }
    }
  }

  const invalidate = () => {
    if (pending.current) pending.current.stale = true;
    setError(null);
  };

  /** Changing an earlier step throws away everything after it. */
  const clearDistribution = () => {
    setDist(null);
    setShares(null);
    setResult(null);
    setOpened(null);
  };

  const setFile = (f: VaultFile | null) => {
    invalidate();
    // A different file starts a new vault and can proceed while the old request finishes.
    pending.current = null;
    setBusy(null);
    setFileState(f);
    setVkey(null);
    clearDistribution();
  };

  const encrypt = async () => {
    if (!file || vkey) return false;
    return run("encrypt", () => services.vault.create(file), setVkey);
  };

  const setCfg = (patch: Partial<VaultConfig>) => {
    const next = { ...cfg, ...patch };
    next.k = Math.min(Math.max(2, next.k), next.holders.length);
    if (next.eve && !next.holders.some((h) => h.id === next.eve)) next.eve = (next.holders[1] ?? next.holders[0]).id;
    invalidate();
    setCfgState(next);
    setPresent(next.holders.map((h) => h.id));
    clearDistribution();
  };

  const setChannel = (ch: Channel) => setCfg(withChannel(cfg, ch));

  /** Resolves true once new rounds are in, so the caller can start playing them. */
  const distributeKey = async () => {
    if (!vkey) return false;
    return run(
      "distribute",
      () => {
        setShares(null);
        setResult(null);
        setOpened(null);
        return services.vault.distribute(vkey, cfg);
      },
      ({ dist, shares }) => {
        setDist(dist);
        setShares(shares);
      },
    );
  };

  const togglePresent = (id: string) => {
    invalidate();
    setPresent((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
    setResult(null);
    setOpened(null);
  };

  const combine = async () => {
    if (!vkey || !shares) return false;
    return run(
      "reconstruct",
      () => {
        setResult(null);
        setOpened(null);
        return services.vault.reconstruct(vkey, cfg, shares, present);
      },
      setResult,
    );
  };

  const unlock = async () => {
    if (!vkey || !file || !result?.ok) return false;
    return run("unlock", () => services.vault.unlock(vkey, file), setOpened);
  };

  /** Furthest step the user may open. */
  const reachable = !file ? 0 : !vkey ? 1 : !shares ? 2 : !result?.ok ? 4 : 5;
  /** Furthest small step inside step `s`. */
  const substeps = substepsFor(cfg.rule);
  const subReachable = (s: number) => (s === 1 ? (vkey ? 1 : 0) : s === 2 ? (dist ? 3 : 0) : s === 3 && substeps[3] ? (shares ? 2 : 0) : 0);

  /** Open step `s`. A finished step opens on its last small step, a new one on its first. */
  const go = (s: number, at?: number) => {
    setError(null);
    const next = Math.max(0, Math.min(s, reachable));
    setStep(next);
    setSub(Math.min(at ?? subReachable(next), subReachable(next)));
    const el = document.getElementById("vault-steps");
    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  /** Back and Next walk the small steps first, then move to the step before or after. */
  const lastSub = (s: number) => (substeps[s]?.length ?? 1) - 1;
  const canBack = step > 0 || sub > 0;
  const canNext = sub < lastSub(step) ? sub + 1 <= subReachable(step) : step + 1 <= reachable;
  const back = () => {
    setError(null);
    if (sub > 0) setSub(sub - 1);
    else if (step > 0) go(step - 1); // opens the step before on its last small step
  };
  const next = () => {
    if (!canNext) return;
    setError(null);
    if (sub < lastSub(step)) setSub(sub + 1);
    else go(step + 1, 0);
  };

  const restart = () => {
    setStep(0);
    setSub(0);
    setFile(null);
    setCfgState(DEFAULT_CONFIG);
    setPresent(DEFAULT_CONFIG.holders.map((h) => h.id));
  };

  return {
    source: services.source,
    step,
    go,
    reachable,
    sub,
    setSub,
    substeps,
    subReachable,
    back,
    next,
    canBack,
    canNext,
    file,
    setFile,
    vkey,
    encrypt,
    cfg,
    setCfg,
    setChannel,
    dist,
    shares,
    distributeKey,
    present,
    togglePresent,
    result,
    combine,
    opened,
    unlock,
    busy,
    error,
    restart,
  };
}

export type Vault = ReturnType<typeof useVault>;

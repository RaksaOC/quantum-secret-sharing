"use client";

import { useRef, useState } from "react";
import { DEFAULT_CONFIG, withChannel, type Channel } from "@/domain/participants";
import type { Distribution } from "@/domain/protocol";
import type { ReconstructResult, Share, VaultConfig, VaultFile, VaultKey } from "@/domain/vault";
import { services } from "@/services";
import { errorMessage } from "@/services/ports";

export type Busy = "encrypt" | "distribute" | "combine" | "unlock";

/** The six steps of the vault. What runs behind each one (quantum, post-quantum, classical) is in domain/layers.ts. */
export const STEPS = [
  { label: "Upload PDF", kind: "classical" },
  { label: "Encrypt", kind: "classical" },
  { label: "Distribute key", kind: "quantum" },
  { label: "Shares", kind: "classical" },
  { label: "Reconstruct", kind: "classical" },
  { label: "Unlock", kind: "classical" },
] as const;

/** Everything one run of the vault needs: PDF → key → distribution → shares → reconstruct → unlock. */
export function useVault() {
  const [step, setStep] = useState(0);
  const [file, setFileState] = useState<VaultFile | null>(null);
  const [vkey, setVkey] = useState<VaultKey | null>(null);
  const [cfg, setCfgState] = useState<VaultConfig>(DEFAULT_CONFIG);
  const [dist, setDist] = useState<Distribution | null>(null);
  const [shares, setShares] = useState<Share[] | null>(null);
  const [present, setPresent] = useState<string[]>(DEFAULT_CONFIG.holders.map((h) => h.id));
  const [result, setResult] = useState<ReconstructResult | null>(null);
  const [opened, setOpened] = useState<VaultFile | null>(null);
  const [busy, setBusy] = useState<Busy | null>(null);
  const [error, setError] = useState<string | null>(null);
  const call = useRef(0);

  /** Drops the answer of a call that is still running. */
  const cancel = () => {
    call.current += 1;
    setBusy(null);
    setError(null);
  };

  /** One service call at a time; null when it failed or was cancelled. */
  const run = async <T>(what: Busy, send: () => Promise<T>): Promise<T | null> => {
    const id = ++call.current;
    setBusy(what);
    setError(null);
    try {
      const value = await send();
      return id === call.current ? value : null;
    } catch (e) {
      if (id === call.current) setError(errorMessage(e));
      return null;
    } finally {
      if (id === call.current) setBusy(null);
    }
  };

  /** Changing an earlier step throws away everything after it. */
  const clearDistribution = () => {
    cancel();
    setDist(null);
    setShares(null);
    setResult(null);
    setOpened(null);
  };

  const setFile = (f: VaultFile | null) => {
    setFileState(f);
    setVkey(null);
    clearDistribution();
  };

  const encrypt = async () => {
    if (!file) return;
    clearDistribution();
    const key = await run("encrypt", () => services.vault.create(file));
    if (key) setVkey(key);
  };

  const setCfg = (patch: Partial<VaultConfig>) => {
    const next = { ...cfg, ...patch };
    next.k = Math.min(Math.max(2, next.k), next.holders.length);
    if (next.eve && !next.holders.some((h) => h.id === next.eve)) next.eve = (next.holders[1] ?? next.holders[0]).id;
    setCfgState(next);
    setPresent(next.holders.map((h) => h.id));
    clearDistribution();
  };

  const setChannel = (ch: Channel) => setCfg(withChannel(cfg, ch));

  /** True when the run finished, accepted or aborted. Shares only exist if it was accepted. */
  const distributeKey = async (): Promise<boolean> => {
    if (!vkey) return false;
    clearDistribution();
    const out = await run("distribute", () => services.vault.distribute(vkey.id, cfg));
    if (!out) return false;
    setDist(out.distribution);
    setShares(out.shares);
    return true;
  };

  const togglePresent = (id: string) => {
    cancel();
    setPresent((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
    setResult(null);
    setOpened(null);
  };

  const combine = async () => {
    if (!vkey || !shares) return;
    setOpened(null);
    const out = await run("combine", () => services.vault.reconstruct(vkey.id, present));
    if (out) setResult(out);
  };

  const unlock = async (): Promise<boolean> => {
    if (!vkey || !file) return false;
    const blob = await run("unlock", () => services.vault.unlock(vkey.id));
    if (!blob) return false;
    setOpened({ name: file.name, size: blob.size, type: file.type, blob });
    return true;
  };

  /** Furthest step the user may open. */
  const reachable = !file ? 0 : !vkey ? 1 : !shares ? 2 : !result?.ok ? 4 : 5;

  const go = (s: number) => {
    setStep(Math.max(0, Math.min(s, reachable)));
    const el = document.getElementById("vault-steps");
    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const restart = () => {
    setStep(0);
    setFileState(null);
    setVkey(null);
    setCfgState(DEFAULT_CONFIG);
    setPresent(DEFAULT_CONFIG.holders.map((h) => h.id));
    clearDistribution();
  };

  return {
    source: services.source,
    step,
    go,
    reachable,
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
    unlocked: !!opened,
    unlock,
    busy,
    error,
    restart,
  };
}

export type Vault = ReturnType<typeof useVault>;

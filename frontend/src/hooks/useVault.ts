"use client";

import { useState } from "react";
import { DEFAULT_CONFIG, withChannel, type Channel } from "@/domain/participants";
import type { Distribution } from "@/domain/protocol";
import type { ReconstructResult, Share, VaultConfig, VaultFile, VaultKey } from "@/domain/vault";
import { services } from "@/services";

/** The six steps of the vault. What runs behind each one (quantum, post-quantum, classical) is in domain/layers.ts. */
export const STEPS = [
  { label: "Upload PDF", kind: "classical" },
  { label: "Encrypt", kind: "classical" },
  { label: "Distribute key", kind: "quantum" },
  { label: "Shares", kind: "classical" },
  { label: "Reconstruct", kind: "classical" },
  { label: "Unlock", kind: "classical" },
] as const;

type Busy = "encrypt" | "distribute" | "reconstruct" | "unlock" | null;

/** One run of the vault: PDF → key → distribution → shares → reconstruct → unlock. Every step goes
    through services.vault (the backend, or the mock), never straight to fetch. */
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
  const busy = null as Busy; // Module 4: real busy flag
  const error = null as string | null; // Module 4: one place for errors

  /** Changing an earlier step throws away everything after it. */
  const clearDistribution = () => {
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
    const k = await services.vault.create(file);
    if (k) setVkey(k);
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

  /** Resolves true once new rounds are in, so the caller can start playing them. */
  const distributeKey = async () => {
    if (!vkey) return false;
    setResult(null);
    setOpened(null);
    const r = await services.vault.distribute(vkey, cfg);
    if (!r) return false;
    setDist(r.dist);
    setShares(r.shares);
    return true;
  };

  const togglePresent = (id: string) => {
    setPresent((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
    setResult(null);
    setOpened(null);
  };

  const combine = async () => {
    if (!vkey || !shares) return;
    const r = await services.vault.reconstruct(vkey, cfg, shares, present);
    if (r) setResult(r);
  };

  const unlock = async () => {
    if (!vkey || !file) return false;
    const f = await services.vault.unlock(vkey, file);
    if (f) setOpened(f);
    return !!f;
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
    unlocked: !!opened, // old name, removed in the last step
    unlock,
    busy,
    error,
    restart,
  };
}

export type Vault = ReturnType<typeof useVault>;

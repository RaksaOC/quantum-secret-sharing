"use client";

import { useEffect, useRef, useState } from "react";
import { clearSession, readFile, readSession, writeFile, writeSession } from "@/data/browser/session";
import { DEFAULT_CONFIG, withChannel, type Channel } from "@/domain/participants";
import type { Distribution } from "@/domain/protocol";
import type { KemKeys, ReconstructResult, Sealing, Rule, Share, VaultConfig, VaultFile, VaultKey } from "@/domain/vault";
import { errorMessage, ServiceError, services } from "@/services";

/** The seven steps of the vault. What runs behind each one (quantum, post-quantum, classical) is in domain/layers.ts. */
export const STEPS = [
  { label: "Upload PDF", kind: "classical" },
  { label: "Encrypt", kind: "classical" },
  { label: "Distribute key", kind: "quantum" },
  { label: "Shares", kind: "classical" },
  { label: "ML-KEM", kind: "post-quantum" },
  { label: "Reconstruct", kind: "classical" },
  { label: "Unlock", kind: "classical" },
] as const;

/** Small steps inside a big one, drawn as dots between the numbered nodes. */
export type Substeps = Partial<Record<number, readonly string[]>>;
const BASE_SUBSTEPS: Substeps = {
  1: ["Make K", "Lock the PDF"],
  2: ["Entangle", "Measure one round", "All rounds", "Check for a spy"],
  5: ["Rebuild K′", "Test K′"],
};
/** ML-KEM runs once the shares exist: key pairs, swap the public halves, then how a share travels. */
const kemSubsteps = (rule: Rule) => ["Key pairs", "Swap public keys", rule === "all" ? "The way back" : "Send the shares out"] as const;
/** The shares step, in small steps. All-N follows the slides: R, then M = K ⊕ R, then the shares.
    Any-k first shows where each link key q comes from, then the Shamir shares. */
export const substepsFor = (rule: Rule): Substeps =>
  rule === "all"
    ? {
        ...BASE_SUBSTEPS,
        3: ["R from the rounds", "Mask M = K ⊕ R", "The shares"],
        4: kemSubsteps(rule),
      }
    : { ...BASE_SUBSTEPS, 3: ["Link keys q", "The shares"], 4: kemSubsteps(rule) };

type Operation = "encrypt" | "distribute" | "keygen" | "seal" | "reconstruct" | "unlock";

/** What the user has made so far. */
interface Made {
  file: VaultFile | null;
  vkey: VaultKey | null;
  dist: Distribution | null;
  shares: Share[] | null;
  keys: KemKeys | null;
  sealed: Sealing | null;
  result: ReconstructResult | null;
  rule: Rule;
}

/** How far the user may go with what they have made: the furthest step, and the furthest small step in each. */
function progress(m: Made) {
  const substeps = substepsFor(m.rule);
  /** The ML-KEM step is done once keys exist, and (any-k) the shares are sealed. */
  const kemDone = Boolean(m.keys) && (m.rule === "all" || Boolean(m.sealed));
  const reachable = !m.file ? 0 : !m.vkey ? 1 : !m.shares ? 2 : !kemDone ? 4 : !m.result?.ok ? 5 : 6;
  const subReachable = (s: number) =>
    s === 1
      ? m.vkey
        ? 1
        : 0
      : s === 2
        ? m.dist
          ? 3
          : 0
        : s === 3 && substeps[3]
          ? m.shares
            ? substeps[3].length - 1
            : 0
          : s === 4
            ? m.keys
              ? 2
              : 0
            : s === 5
              ? m.result
                ? 1
                : 0
              : 0;
  return { substeps, reachable, subReachable };
}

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
  const [keys, setKeys] = useState<KemKeys | null>(null);
  const [sealed, setSealed] = useState<Sealing | null>(null);
  const [present, setPresent] = useState<string[]>(DEFAULT_CONFIG.holders.map((h) => h.id));
  const [result, setResult] = useState<ReconstructResult | null>(null);
  const [opened, setOpened] = useState<VaultFile | null>(null);
  const [busy, setBusy] = useState<Operation | null>(null);
  /** the distribute step is playing rounds right now */
  const [measuring, setMeasuring] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef<{ stale: boolean } | null>(null);
  /** 3.4: the test rounds were run (kept, so going back or reloading shows them done) */
  const [tested, setTested] = useState(false);
  /** reading the saved session back after a reload */
  const [restoring, setRestoring] = useState(true);
  /** the steps were just restored: they open finished instead of replaying, until the user moves */
  const [restored, setRestored] = useState(false);
  /** said once, e.g. that the saved session was gone */
  const [notice, setNotice] = useState<string | null>(null);

  // A reload picks the session up where the user was: the vault from the server, the place in it from the browser.
  useEffect(() => {
    const saved = readSession();
    if (!saved) {
      setRestoring(false);
      return;
    }
    let live = true;
    (async () => {
      try {
        const [snap, original, unlocked] = await Promise.all([services.vault.load(saved.id, { ...DEFAULT_CONFIG, ...saved.cfg }), readFile("original"), readFile("opened")]);
        if (!live) return;
        if (!original) {
          // the server has the vault, but this browser no longer has the PDF to show
          await clearSession();
          services.vault.remove(saved.id).catch(() => {});
          setNotice("This browser no longer has the PDF of your last session, so this is a new one.");
          return;
        }
        const made = { ...snap, file: original, rule: saved.cfg.rule };
        const { reachable, subReachable } = progress(made);
        const at = Math.min(saved.step, reachable);
        setFileState(original);
        setCfgState({ ...DEFAULT_CONFIG, ...saved.cfg }); // sessions saved before p, r and suppress existed
        setPresent(saved.present);
        setVkey(snap.vkey);
        setDist(snap.dist);
        setShares(snap.shares);
        setKeys(snap.keys);
        setSealed(snap.sealed);
        setResult(snap.result);
        setOpened(snap.result?.ok ? unlocked : null);
        setTested(saved.tested && Boolean(snap.dist));
        setStep(at);
        setSub(Math.min(at === saved.step ? saved.sub : subReachable(at), subReachable(at)));
        setRestored(true);
      } catch (cause) {
        if (!live) return;
        if (cause instanceof ServiceError && cause.kind === "not_found") {
          await clearSession();
          setNotice("Your last session no longer exists, so this is a new one.");
        } else setError(errorMessage(cause)); // offline: keep the saved session for the next reload
      } finally {
        if (live) setRestoring(false);
      }
    })();
    return () => {
      live = false;
    };
  }, []);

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
    setTested(false);
    setDist(null);
    setShares(null);
    setKeys(null);
    setSealed(null);
    setResult(null);
    setOpened(null);
  };

  /** Forget the session here and on the server (a new file, or starting over). */
  const dropSession = () => {
    if (!vkey) return;
    const id = vkey.id;
    void clearSession();
    services.vault.remove(id).catch(() => {}); // already gone or offline: nothing to do
  };

  /** A different file starts a new vault, so a session that exists is deleted. */
  const setFile = (f: VaultFile | null) => {
    dropSession();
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
    return run(
      "encrypt",
      () => services.vault.create(file),
      (v) => {
        setVkey(v); // the session starts here
        void writeFile("original", file);
      },
    );
  };

  const setCfg = (patch: Partial<VaultConfig>) => {
    const next = { ...cfg, ...patch };
    next.k = Math.min(Math.max(2, next.k), next.holders.length);
    // Eve only taps lines that still exist, and stays on at least one while the channel is "Eavesdropper".
    const tapped = next.eve.filter((id) => next.holders.some((h) => h.id === id));
    next.eve = next.eve.length && !tapped.length ? [(next.holders[1] ?? next.holders[0]).id] : tapped;
    invalidate();
    setCfgState(next);
    setPresent(next.holders.map((h) => h.id));
    clearDistribution();
  };

  const setChannel = (ch: Channel) => setCfg(withChannel(cfg, ch));
  /** Tap or untap one holder's line. The last tapped line stays tapped. */
  const toggleTap = (id: string) => {
    const on = cfg.eve.includes(id);
    if (on && cfg.eve.length === 1) return;
    setCfg({ eve: on ? cfg.eve.filter((x) => x !== id) : [...cfg.eve, id] });
  };

  /** Resolves true once new rounds are in, so the caller can start playing them. */
  const distributeKey = async () => {
    if (!vkey) return false;
    return run(
      "distribute",
      () => {
        setShares(null);
        setKeys(null);
        setSealed(null);
        setResult(null);
        setOpened(null);
        return services.vault.distribute(vkey, cfg);
      },
      ({ dist, shares }) => {
        setTested(false);
        setDist(dist);
        setShares(shares);
      },
    );
  };

  /** 5.1: everyone makes an ML-KEM key pair. New keys mean any sealed share must be sealed again. */
  const keygen = async () => {
    if (!vkey || !shares) return false;
    return run(
      "keygen",
      () => {
        setSealed(null);
        setResult(null);
        setOpened(null);
        return services.vault.keygen(vkey, cfg);
      },
      setKeys,
    );
  };

  /** 5.3, any-k mode: the vault seals each share to its holder. */
  const seal = async () => {
    if (!vkey || !keys || cfg.rule === "all") return false;
    return run("seal", () => services.vault.seal(vkey, cfg), setSealed);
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
    return run(
      "unlock",
      () => services.vault.unlock(vkey, file),
      (f) => {
        setOpened(f);
        void writeFile("opened", f);
      },
    );
  };

  /** Furthest step the user may open, and the furthest small step inside step `s`. */
  const { substeps, reachable, subReachable } = progress({ file, vkey, dist, shares, keys, sealed, result, rule: cfg.rule });

  // Remember where the user is, so a reload comes back here. Only once there is a session (after encrypting).
  useEffect(() => {
    if (!restoring && vkey) writeSession({ id: vkey.id, step, sub, cfg, present, tested });
  }, [restoring, vkey, step, sub, cfg, present, tested]);

  /** Open step `s`. A finished step opens on its last small step, a new one on its first. */
  const go = (s: number, at?: number) => {
    setError(null);
    setRestored(false);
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
    setRestored(false);
    if (sub > 0) setSub(sub - 1);
    else if (step > 0) go(step - 1); // opens the step before on its last small step
  };
  const next = () => {
    if (!canNext) return;
    setError(null);
    setRestored(false);
    if (sub < lastSub(step)) setSub(sub + 1);
    else go(step + 1, 0);
  };

  /** Start over: the session is deleted on the server and forgotten here. */
  const startOver = () => {
    setStep(0);
    setSub(0);
    setFile(null);
    setCfgState(DEFAULT_CONFIG);
    setPresent(DEFAULT_CONFIG.holders.map((h) => h.id));
    setRestored(false);
    setNotice(null);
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
    toggleTap,
    dist,
    shares,
    keys,
    keygen,
    sealed,
    seal,
    distributeKey,
    present,
    togglePresent,
    result,
    combine,
    opened,
    unlock,
    busy,
    measuring,
    setMeasuring,
    error,
    startOver,
    /** the session's id, once the PDF is encrypted */
    sessionId: vkey?.id ?? null,
    restoring,
    restored,
    tested,
    setTested,
    notice,
  };
}

export type Vault = ReturnType<typeof useVault>;

/* Who holds what, at each step of the vault. Pure: the panel draws it, the hook's state feeds it. */
import type { Holder, Rule } from "./vault";

export interface Item {
  id: string; // stays the same when an item is renamed (rᵢ becomes Sᵢ), so the chip can morph
  label: string; // short symbol, e.g. "K", "ek₁"
  note: string; // tooltip: what it is
  secret: boolean; // only its owner may see it
  fresh: boolean; // arrived at the step being shown
  live: boolean; // still changing: qubit results while the rounds are being measured
  locked?: boolean; // drawn with a lock icon (the encrypted PDF)
}

export interface Holdings {
  vault: Item[];
  /** empty until the participants are chosen (3.1) */
  holders: { holder: Holder; items: Item[] }[];
  public: Item[];
}

export interface HoldingsInput {
  rule: Rule;
  holders: Holder[];
  /** where the user is: step * 10 + sub-step, e.g. 4.2 → 41 (0-based sub) */
  at: number;
  file: boolean;
  key: boolean;
  rounds: boolean; // the distribution has run
  accepted: boolean; // and passed the checks, so shares exist
  keys: boolean; // ML-KEM key pairs made (5.1)
  sealed: boolean; // any-k: shares sealed to the holders (5.3)
  combined: string[] | null; // ids of the holders whose shares the vault combined
  rebuilt: boolean; // K′ passed the AES tag
  opened: boolean;
  measuring: boolean; // rounds are playing right now
}

const SUB = "₀₁₂₃₄₅₆₇₈₉";
const sub = (n: number) => String(n).replace(/\d/g, (d) => SUB[+d]);
/** "ek₁ ek₂ ek₃" for a few holders, "ek₁…ek₆" for more */
const each = (base: string, n: number) => (n <= 3 ? Array.from({ length: n }, (_, i) => base + sub(i + 1)).join(" ") : `${base}₁…${base}${sub(n)}`);

/** Sub-step positions, as step * 10 + sub. */
const AT = {
  file: 0,
  key: 10,
  lock: 11,
  participants: 20,
  oneRound: 21,
  check: 23,
  R: 30,
  M: 31,
  shares: 32,
  pairs: 40,
  swap: 41,
  seal: 42,
  reconstruct: 50,
  unlock: 60,
} as const;

export function holdings(s: HoldingsInput): Holdings {
  const all = s.rule === "all";
  const n = s.holders.length;
  const vault: Item[] = [];
  const pub: Item[] = [];
  // Participants only exist once they're chosen, in 3.1.
  const per = s.at >= AT.participants ? s.holders.map((holder) => ({ holder, items: [] as Item[] })) : [];

  /** Qubit results keep changing while rounds are measured. */
  const LIVE = new Set(["d", "share", "link"]);
  const add = (list: Item[], from: number, label: string, note: string, secret = true, until = Infinity, id = label, locked = false) => {
    if (s.at >= from && s.at < until) list.push({ id, label, note, secret, fresh: s.at === from, live: s.measuring && LIVE.has(id), ...(locked && { locked }) });
  };
  const perHolder = (from: number, label: (i: number) => string, note: (i: number) => string, secret = true, until = Infinity, id?: string) =>
    per.forEach((p, i) => add(p.items, from, label(i + 1), note(i + 1), secret, until, id));
  // Shares only exist when the checks passed; the threshold-mode shares are only sent at 5.3.
  const sharesAt = all ? AT.shares : AT.seal;

  /* the vault */
  if (s.file) add(vault, AT.file, "PDF", "Your file, still readable", true, s.key ? AT.lock : Infinity);
  if (s.key) {
    add(vault, AT.key, "K", "The AES key. This trusted-server demo keeps it.");
    add(vault, AT.lock, "PDF", "Locked PDF: ciphertext, nonce and tag", true, Infinity, "PDF locked", true);
  }
  if (s.rounds) add(vault, AT.oneRound, all ? "d" : "link bits", all ? "The vault's own qubit results" : "The vault's end of each 2-qubit link", true, Infinity, all ? "d" : "link");
  if (s.accepted) {
    if (all) {
      add(vault, AT.R, "R", "R = r₁ ⊕ … ⊕ rₙ, worked out from the vault's own results");
      add(vault, AT.M, "M", "M = K ⊕ R", false);
    } else {
      add(vault, AT.R, each("q", n), "Link keys, one per holder: drawn from the QRNG, sent over each link as Mᵢ = qᵢ ⊕ Rᵢ");
      add(vault, AT.M, each("y", n), "The Shamir shares it made from K");
    }
  }
  if (s.keys) {
    add(vault, AT.pairs, "ek_V", "The vault's ML-KEM public key", false);
    add(vault, AT.pairs, "dk_V", "The vault's ML-KEM private key. Never sent");
    add(vault, AT.swap, each("ek", n), "Each holder's public key", false);
    if (!all && s.sealed) {
      add(vault, AT.seal, each("ss", n), "One ML-KEM shared secret per holder, from Encaps(ekᵢ). Used once, not stored");
      add(vault, AT.seal, each("L", n), "Lᵢ = HKDF(ssᵢ ‖ qᵢ): one AES key per share. Used once, not stored");
      add(vault, AT.seal, "sealed y's", "Each share under AES-GCM with its Lᵢ, sent with ctᵢ");
    }
  }
  if (s.combined) {
    add(vault, AT.reconstruct, s.combined.length === n ? each("S", n) : `${s.combined.length} of ${n} shares`, "Shares sent back, sealed to ek_V and opened with dk_V");
    if (s.rebuilt) add(vault, AT.reconstruct, "K′", "The rebuilt key, kept to decrypt the PDF. The AES tag, not a comparison with K, says it is right");
  }
  if (s.opened) add(vault, AT.unlock, "PDF", "Decrypted again with the rebuilt key");

  /* the holders */
  // All-N: a holder's results rᵢ become their share Sᵢ once M is out (S₁ = M ⊕ r₁, Sᵢ = rᵢ), so the chip morphs.
  if (s.rounds)
    perHolder(
      AT.oneRound,
      (i) => (all ? `r${sub(i)}` : "link bits"),
      () => (all ? "Their own qubit results, growing each round" : "Their end of their link"),
      true,
      all && s.accepted ? AT.shares : Infinity,
      all ? "share" : "link",
    );
  if (s.accepted) {
    if (!all)
      perHolder(
        AT.R,
        (i) => `q${sub(i)}`,
        (i) => `Their link key: q${sub(i)} = M${sub(i)} ⊕ r${sub(i)}, from their own results and the public mask`,
      );
    if (all)
      perHolder(
        sharesAt,
        (i) => `S${sub(i)}`,
        (i) => (i === 1 ? "S₁ = M ⊕ r₁: the first holder's results, unmasked with the public M" : `S${sub(i)} = r${sub(i)}: their results are their share`),
        true,
        Infinity,
        "share",
      );
  }
  if (s.keys) {
    perHolder(
      AT.pairs,
      (i) => `ek${sub(i)}`,
      () => "Their ML-KEM public key",
      false,
    );
    perHolder(
      AT.pairs,
      (i) => `dk${sub(i)}`,
      () => "Their ML-KEM private key. Never leaves them",
    );
    perHolder(
      AT.swap,
      () => "ek_V",
      () => "The vault's public key, for sending the share back",
      false,
    );
    if (!all && s.sealed) {
      perHolder(
        AT.seal,
        (i) => `ss${sub(i)}`,
        (i) => `Decaps(dk${sub(i)}, ct${sub(i)}): the same secret the vault has`,
      );
      perHolder(
        AT.seal,
        (i) => `L${sub(i)}`,
        (i) => `L${sub(i)} = HKDF(ss${sub(i)} ‖ q${sub(i)}): needs both their dk and their link key`,
      );
      perHolder(
        sharesAt,
        (i) => `y${sub(i)}`,
        () => "Their Shamir share, opened with L",
      );
    }
  }

  /* everyone */
  if (s.rounds) {
    add(pub, AT.oneRound, "bases", "Everyone announces X or Y each round", false);
    add(pub, AT.check, "test bits", "Results of the test rounds, compared in public", false);
  }
  if (s.accepted && all) add(pub, AT.M, "M", "Safe to publish: R is random and used once", false);
  if (s.accepted && !all) add(pub, AT.R, each("M", n), "One mask per link, Mᵢ = qᵢ ⊕ Rᵢ: safe to publish, Rᵢ is random and used once", false);
  if (s.keys) {
    add(pub, AT.swap, "ek's", "Public keys can be seen by anyone", false);
    if (!all && s.sealed) add(pub, AT.seal, each("ct", n), "ML-KEM ciphertexts: useless without the private key", false);
  }
  if (s.combined) add(pub, AT.reconstruct, "ct + sealed S", "What travels back: safe without dk_V", false);

  return { vault, holders: per, public: pub };
}

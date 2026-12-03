import type { Rule } from "./vault";

/** The three security layers the backend combines. Each vault step names the ones it uses. */
export type Layer = "quantum" | "post-quantum" | "classical";

export interface Tech {
  name: string;
  layer: Layer;
  /** one line for the tooltip: what this piece does in this step */
  what: string;
}

export const LAYER_LABEL: Record<Layer, string> = {
  quantum: "Quantum",
  "post-quantum": "Post-quantum",
  classical: "Classical",
};

/* The pieces, with what each does. One source of randomness (the QRNG) feeds every random choice in the backend. */
const QRNG = (what: string): Tech => ({ name: "QRNG", layer: "quantum", what });
const GHZ: Tech = { name: "GHZ state", layer: "quantum", what: "H then a chain of CNOTs: every qubit is all 0 or all 1 together until measured." };
const LINKS: Tech = { name: "Quantum links", layer: "quantum", what: "One entangled pair per participant, vault on one end, participant on the other." };
const SIFT: Tech = { name: "Sifting", layer: "quantum", what: "HBB step: only the bases go public. Rounds with an even number of Y's keep a fixed XOR rule; the rest are dropped." };
const ERROR_RATE: Tech = { name: "Error rate e", layer: "quantum", what: "HBB step: the share of tests that break the XOR rule. A measuring spy breaks about 25%; above 11% the run aborts." };
const MERMIN: Tech = { name: "Mermin check", layer: "quantum", what: "The tests show the correlations are quantum: S above the classical limit." };
const KEM = (what: string): Tech => ({ name: "ML-KEM-768", layer: "post-quantum", what });
const AES = (what: string): Tech => ({ name: "AES-256-GCM", layer: "classical", what });
const XOR = (what: string): Tech => ({ name: "XOR", layer: "classical", what });
const SHAMIR = (what: string): Tech => ({ name: "Shamir", layer: "classical", what });

/**
 * What runs behind each small step, so the tags say what this screen uses (not the whole step).
 * `sub` is the small step within the step; steps without small steps use 0.
 */
export function techFor(step: number, sub: number, rule: Rule): Tech[] {
  const all = rule === "all";
  switch (step) {
    case 0:
      return [];
    case 1:
      return sub === 0
        ? [QRNG("K's 256 bits come from measuring qubits in superposition, simulated on Qiskit Aer.")]
        : [AES("Encrypts the PDF with K. A wrong key is refused, never turned into garbage.")];
    case 2:
      return (
        [
          // 3.1 the circuit
          [all ? GHZ : LINKS],
          // 3.2 one round
          [QRNG("Picks each person's basis, X or Y, for every round."), all ? GHZ : LINKS],
          // 3.3 all the rounds
          [SIFT],
          // 3.4 the check
          [QRNG("Picks which kept rounds become tests (1 in 4), only after everyone has measured."), ERROR_RATE, ...(all ? [MERMIN] : [])],
        ][sub] ?? []
      );
    case 3:
      if (all)
        return (
          [
            // 4.1 R = d ⊕ p
            [{ name: "From measurements", layer: "quantum" as const, what: "The vault works out R = d ⊕ p from its own results; each rᵢ stays with its participant." }],
            // 4.2 M = K ⊕ R
            [XOR("M = K ⊕ R hides K behind R, a one-time pad only the participants together can lift.")],
            // 4.3 the shares
            [XOR("S₁ = M ⊕ r₁, and Sᵢ = rᵢ: each share is that participant's own qubit results.")],
          ][sub] ?? []
        );
      return (
        (
          [
            // 4.1 the link keys
            [QRNG("Draws each participant's 256-bit link key q."), { ...LINKS, what: "Mᵢ = qᵢ ⊕ Rᵢ carries q over the link; only the holder's rᵢ takes it back off." }],
            // 4.2 the shares
            [SHAMIR("Splits K so that any k shares rebuild it and fewer reveal nothing."), QRNG("Draws the curve's random coefficients.")],
          ] as Tech[][]
        )[sub] ?? []
      );
    case 4:
      return (
        [
          // 5.1 key pairs
          [
          QRNG("Draws each key pair's 64-byte seed."),
          KEM("KeyGen turns each seed into a key pair, for the vault and each participant (NIST FIPS 203)."),
        ],
          // 5.2 swap the public halves
          [KEM("Only the public keys ek are sent. A quantum computer can't recover a private key from them.")],
          // 5.3 a share travels
          all
            ? [KEM("Encaps to the vault's ek gives a fresh shared secret ss per share."), AES("Seals Sᵢ with L = HKDF(ss).")]
            : [
                KEM("Encaps to the holder's ek gives a fresh shared secret ss per share."),
                { name: "Link key q", layer: "quantum" as const, what: "Mixed in too: L = HKDF(ss ‖ q). Both would have to be broken." },
                AES("Seals yᵢ with L."),
              ],
        ][sub] ?? []
      );
    case 5:
      return sub === 0
        ? [
            KEM("Each share travels back to the vault sealed to the vault's public key."),
            all ? XOR("All shares XOR back to K.") : SHAMIR("Any k shares fit the curve whose value at 0 is K."),
          ]
        : [AES("Recomputes the tag from K′, the filename and the ciphertext; decrypts only if it equals the stored tag.")];
    default:
      return [AES("Decrypts the PDF with the rebuilt key, or refuses.")];
  }
}

/** Mermin bounds for n qubits: quantum maximum 2^(n−1), classical maximum 2^⌊n/2⌋. */
export const merminBounds = (n: number) => ({ quantum: 2 ** (n - 1), classical: 2 ** Math.floor(n / 2) });

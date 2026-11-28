import type { Rule } from "./types";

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

/** What runs behind each of the six steps. The journey doesn't change; these labels say what the backend does. */
export function techFor(step: number, rule: Rule): Tech[] {
  const all = rule === "all";
  switch (step) {
    case 0:
      return [{ name: "Vault setup", layer: "classical", what: "Pick the PDF. Participants and the access rule are set in step 3." }];
    case 1:
      return [
        { name: "QRNG", layer: "quantum", what: "K's 256 bits come from measuring qubits in superposition (simulated on Qiskit Aer)." },
        { name: "AES-256-GCM", layer: "classical", what: "Encrypts the PDF with K. A wrong key is refused, never turned into garbage." },
      ];
    case 2:
      return all
        ? [
            { name: "GHZ + HBB", layer: "quantum", what: "Entangled rounds share K so that every participant is needed." },
            { name: "Mermin check", layer: "quantum", what: "The test rounds show the correlations are quantum: S above the classical limit." },
          ]
        : [
            { name: "Shamir", layer: "classical", what: "Splits K so that any k shares rebuild it and fewer reveal nothing." },
            { name: "ML-KEM-768", layer: "post-quantum", what: "A fresh shared secret per participant that a quantum computer can't break (NIST FIPS 203)." },
            { name: "Quantum links", layer: "quantum", what: "A second secret per participant over entangled pairs; a spy on the link is detected." },
          ];
    case 3:
      return all
        ? [{ name: "From measurements", layer: "quantum", what: "Each share comes from that participant's own qubit results, so it never travels." }]
        : [{ name: "Sealed with ML-KEM + link key", layer: "post-quantum", what: "Each share arrives sealed with a key from both secrets: both would have to be broken." }];
    case 4:
      return [
        { name: "ML-KEM-768", layer: "post-quantum", what: "Each share travels back to the vault sealed for the vault alone." },
        all
          ? { name: "XOR", layer: "classical", what: "All shares XOR back to K." }
          : { name: "Shamir", layer: "classical", what: "Any k shares fit the curve whose value at 0 is K." },
      ];
    default:
      return [
        { name: "AES-256-GCM", layer: "classical", what: "Decrypts the PDF with the rebuilt key, or refuses." },
        { name: "Audit log", layer: "classical", what: "Every creation, refusal and opening is recorded, never the key itself." },
      ];
  }
}

/** Mermin bounds for n qubits: quantum maximum 2^(n−1), classical maximum 2^⌊n/2⌋. */
export const merminBounds = (n: number) => ({ quantum: 2 ** (n - 1), classical: 2 ** Math.floor(n / 2) });

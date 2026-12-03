/* The sources this project builds on, and what each is used for. Shown at the bottom of the guide.
   Links go to the free full text (arXiv preprint or the publisher's PDF) where there is one. */

export interface Reference {
  cite: string;
  /** what the project takes from it */
  use: string;
  /** the free full text: arXiv or the publisher's own PDF */
  url?: string;
  /** set when only the abstract is free to read */
  abstractOnly?: boolean;
}

export const REFERENCES: Reference[] = [
  {
    cite: "M. Hillery, V. Bužek, A. Berthiaume, “Quantum secret sharing,” Phys. Rev. A 59, 1829 (1999).",
    use: "The HBB protocol: GHZ rounds, random X/Y bases, keeping even-Y rounds.",
    url: "https://arxiv.org/pdf/quant-ph/9806063",
  },
  {
    cite: "L. Xiao, G. L. Long, F.-G. Deng, J.-W. Pan, “Efficient multiparty quantum-secret-sharing schemes,” Phys. Rev. A 69, 052307 (2004).",
    use: "Multiparty HBB and its efficiency.",
    url: "https://arxiv.org/pdf/quant-ph/0405179",
  },
  {
    cite: "R. Cleve, D. Gottesman, H.-K. Lo, “How to share a quantum secret,” Phys. Rev. Lett. 83, 648 (1999).",
    use: "Threshold (k of n) quantum secret sharing.",
    url: "https://arxiv.org/pdf/quant-ph/9901025",
  },
  {
    cite: "D. M. Greenberger, M. A. Horne, A. Zeilinger, “Going beyond Bell’s theorem,” in Bell’s Theorem, Quantum Theory and Conceptions of the Universe, Kluwer (1989), pp. 69–72.",
    use: "The GHZ state, (|0…0⟩ + |1…1⟩)/√2.",
    url: "https://arxiv.org/pdf/0712.0921",
  },
  {
    cite: "N. D. Mermin, “Extreme quantum entanglement in a superposition of macroscopically distinct states,” Phys. Rev. Lett. 65, 1838 (1990).",
    use: "The Mermin value S and its classical and quantum limits.",
    url: "https://journals.aps.org/prl/abstract/10.1103/PhysRevLett.65.1838",
    abstractOnly: true,
  },
  {
    cite: "P. W. Shor, J. Preskill, “Simple proof of security of the BB84 quantum key distribution protocol,” Phys. Rev. Lett. 85, 441 (2000).",
    use: "The 11% error-rate limit, where 1 − 2h(e) reaches 0.",
    url: "https://arxiv.org/pdf/quant-ph/0003004",
  },
  {
    cite: "A. Shamir, “How to share a secret,” Commun. ACM 22(11), 612–613 (1979).",
    use: "Any-k mode: a curve whose value at 0 is K, rebuilt by Lagrange.",
    url: "https://dl.acm.org/doi/10.1145/359168.359176",
  },
  {
    cite: "NIST, FIPS 203: Module-Lattice-Based Key-Encapsulation Mechanism Standard (2024).",
    use: "ML-KEM-768: sealing each share for the trip to and from the vault.",
    url: "https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.203.pdf",
  },
  {
    cite: "M. Dworkin, NIST SP 800-38D: Galois/Counter Mode (GCM) and GMAC (2007).",
    use: "AES-256-GCM: locks the PDF; a wrong key is refused by the tag.",
    url: "https://nvlpubs.nist.gov/nistpubs/Legacy/SP/nistspecialpublication800-38d.pdf",
  },
  {
    cite: "H. Krawczyk, P. Eronen, RFC 5869: HMAC-based Extract-and-Expand Key Derivation Function (HKDF) (2010).",
    use: "L = HKDF(ss ‖ q): mixing the quantum link key into the ML-KEM secret.",
    url: "https://www.rfc-editor.org/rfc/rfc5869.html",
  },
  {
    cite: "P. W. Shor, “Polynomial-time algorithms for prime factorization and discrete logarithms on a quantum computer,” SIAM J. Comput. 26(5), 1484–1509 (1997).",
    use: "Why RSA-style key exchange isn't enough, and why ML-KEM.",
    url: "https://arxiv.org/pdf/quant-ph/9508027",
  },
  {
    cite: "A. Javadi-Abhari et al., “Quantum computing with Qiskit,” arXiv:2405.08810 (2024).",
    use: "Qiskit and the Aer simulator that run every circuit here.",
    url: "https://arxiv.org/pdf/2405.08810",
  },
  {
    cite: "Basak et al. (2023), Qiskit implementation of GHZ-based secret sharing.",
    use: "Earlier Qiskit work on GHZ secret sharing.",
  },
];

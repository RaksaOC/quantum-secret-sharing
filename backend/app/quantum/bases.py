"""Basis choice and the parity rule (Module 2).

    X basis:  H            Y basis:  S† then H   (suppressed: one gate, U(π/2, 0, π/2) = H·S†)

For an (N+1)-qubit GHZ state measured in X/Y, the XOR of everyone's result is fixed only
when the number of Y bases m is even:

    XOR(results) == (m / 2) mod 2

Rounds with odd m give uncorrelated results and are dropped in sifting.
"""

import math
import random

from qiskit import QuantumCircuit


def random_bases(n_qubits: int, rng: random.Random) -> list[str]:
    """Each party picks X or Y uniformly at random: one random bit each. Index 0 is the dealer."""
    return ["XY"[rng.getrandbits(1)] for _ in range(n_qubits)]


def apply_measurement_bases(qc: QuantumCircuit, bases: list[str], suppress: bool = False) -> QuantumCircuit:
    """Rotate each qubit into its basis, then measure all.

    suppress: do the Y basis as one gate instead of two. Same rotation, but the qubit passes one
    noisy gate instead of two, so fewer errors happen (error suppression)."""
    if len(bases) != qc.num_qubits:
        raise ValueError(f"{len(bases)} bases for a {qc.num_qubits}-qubit circuit")
    for q, b in enumerate(bases):
        if b == "X":
            qc.h(q)                  # H turns |+>, |-> into |0>, |1>
        elif b == "Y" and suppress:
            qc.u(math.pi / 2, 0, math.pi / 2, q)   # H·S† in one gate
        elif b == "Y":
            qc.sdg(q)                # S† turns |+i>, |-i> into |+>, |-> …
            qc.h(q)                  # … then H turns those into |0>, |1>
        else:
            raise ValueError(f"basis must be 'X' or 'Y', got {b!r}")
    qc.measure_all()
    return qc


def expected_parity(bases: list[str]) -> int | None:
    """The XOR the results must have, or None for a dropped round (odd number of Y)."""
    m = list(bases).count("Y")
    if m % 2:
        return None                  # odd m: the sign is ±i, which fixes no parity
    return (m // 2) % 2              # m = 0, 4 → 0 · m = 2 → 1   (not m % 2)

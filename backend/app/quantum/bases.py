"""Basis choice and the parity rule (Module 2).

    X basis:  H            Y basis:  S† then H

For an (N+1)-qubit GHZ state measured in X/Y, the XOR of everyone's result is fixed only
when the number of Y bases m is even:

    XOR(results) == (m / 2) mod 2

Rounds with odd m give uncorrelated results and are dropped in sifting.
"""

import random

from qiskit import QuantumCircuit


def random_bases(n_qubits: int, rng: random.Random) -> list[str]:
    """Each party picks X or Y uniformly at random. Index 0 is the dealer."""
    raise NotImplementedError("quantum.bases.random_bases")


def apply_measurement_bases(qc: QuantumCircuit, bases: list[str]) -> QuantumCircuit:
    """Rotate each qubit into its basis, then measure all."""
    raise NotImplementedError("quantum.bases.apply_measurement_bases")


def expected_parity(bases: list[str]) -> int | None:
    """The XOR the results must have, or None for a dropped round (odd number of Y)."""
    raise NotImplementedError("quantum.bases.expected_parity")

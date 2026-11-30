"""Quantum random number generator (Module 1) and its randomness tests (Module 6).

Every qubit in |+> = H|0> is measured as 0 or 1 with probability 1/2. One Aer job of
16 qubits x 4,096 shots gives 65,536 random bits. `QuantumRandom` wraps that as a
drop-in `random.Random`, so every random choice in the protocol (bases, check rounds,
the key K, Shamir coefficients) comes from measured qubits.

Honest caveat: Aer samples measurement outcomes with a classical PRNG, so on the simulator
these bits are not physically quantum. Only `qrng_bits` would change on real hardware.
"""

import math
import random

import numpy as np
from qiskit import QuantumCircuit
from qiskit_aer import AerSimulator
from scipy.stats import chi2


def qrng_circuit(n_qubits: int) -> QuantumCircuit:
    """H on every qubit, then measure them all."""
    raise NotImplementedError("quantum.qrng.qrng_circuit")


def qrng_bits(n_qubits: int = 16, shots: int = 4096, seed: int | None = None) -> list[int]:
    """n_qubits x shots random bits as a flat list of 0/1."""
    raise NotImplementedError("quantum.qrng.qrng_bits")


class QuantumRandom(random.Random):
    """A random.Random whose bits come from measuring |+> qubits.
    seed=None -> unrepeatable; seed=int -> the same stream every time (for tests and demos)."""

    def __init__(self, seed: int | None = None, qubits: int = 16, shots: int = 4096):
        raise NotImplementedError("quantum.qrng.__init__")

    def seed(self, *args, **kwargs):
        raise NotImplementedError("quantum.qrng.seed")

    def _refill(self) -> None:
        # a new Aer seed per job, spread out so seeds 1, 2, 3 … give unrelated streams
        raise NotImplementedError("quantum.qrng._refill")

    def getrandbits(self, k: int) -> int:
        raise NotImplementedError("quantum.qrng.getrandbits")

    def random(self) -> float:
        raise NotImplementedError("quantum.qrng.random")

    @property
    def bits_used(self) -> int:
        raise NotImplementedError("quantum.qrng.bits_used")


def new_rng(seed: int | None = None) -> QuantumRandom:
    """The project's one random source."""
    return random.Random(seed)  # replaced by QuantumRandom(seed) in Module 1


# ── randomness tests (Module 6). p < 0.01 means "not random" ──────────────────────────────
def monobit_test(bits: list[int]) -> float:
    """NIST SP 800-22 frequency test."""
    raise NotImplementedError("quantum.qrng.monobit_test")


def runs_test(bits: list[int]) -> float:
    """NIST SP 800-22 runs test: does it switch between 0 and 1 as often as a fair coin?"""
    raise NotImplementedError("quantum.qrng.runs_test")


def byte_chi2_test(data: bytes) -> float:
    """Are all 256 byte values equally common?"""
    raise NotImplementedError("quantum.qrng.byte_chi2_test")

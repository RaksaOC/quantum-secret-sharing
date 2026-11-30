"""Quantum random number generator (Module 1) and its randomness tests (Module 6).

Every qubit in |+> = H|0> is measured as 0 or 1 with probability 1/2. One Aer job of
16 qubits x 4,096 shots gives 65,536 random bits. `QuantumRandom` wraps that as a
drop-in `random.Random`, so every random choice in the protocol (bases, check rounds,
the key K, Shamir coefficients) comes from measured qubits.

Honest caveat: Aer samples measurement outcomes with a classical PRNG, so on the simulator
these bits are not physically quantum. Only `qrng_bits` would change on real hardware.
"""

import math
import operator
import random

import numpy as np
from qiskit import QuantumCircuit
from qiskit_aer import AerSimulator
from scipy.stats import chi2


def qrng_circuit(n_qubits: int) -> QuantumCircuit:
    """H on every qubit, then measure them all."""
    qc = QuantumCircuit(n_qubits)
    qc.h(range(n_qubits))
    qc.measure_all()
    return qc


def qrng_bits(n_qubits: int = 16, shots: int = 4096, seed: int | None = None) -> list[int]:
    """n_qubits x shots random bits as a flat list of 0/1."""
    mem = AerSimulator(seed_simulator=seed).run(qrng_circuit(n_qubits), shots=shots, memory=True).result().get_memory()
    return [int(c) for s in mem for c in s]


class QuantumRandom(random.Random):
    """A random.Random whose bits come from measuring |+> qubits.
    seed=None -> unrepeatable; seed=int -> the same stream every time (for tests and demos)."""

    def __init__(self, seed: int | None = None, qubits: int = 16, shots: int = 4096):
        self._seed, self._qubits, self._shots = seed, qubits, shots
        self._pool, self._pos, self.jobs = "", 0, 0
        super().__init__()

    def seed(self, *args, **kwargs):
        pass

    def _refill(self) -> None:
        # a new Aer seed per job, spread out so seeds 1, 2, 3 … give unrelated streams
        seed = None if self._seed is None else (self._seed * 1_000_003 + self.jobs) % 2**31
        self._pool = self._pool[self._pos:] + "".join(map(str, qrng_bits(self._qubits, self._shots, seed)))
        self._pos = 0
        self.jobs += 1

    def getrandbits(self, k: int) -> int:
        while len(self._pool) - self._pos < k:
            self._refill()
        chunk = self._pool[self._pos:self._pos + k]
        self._pos += k
        return int(chunk, 2) if k else 0

    def random(self) -> float:
        return self.getrandbits(53) / (1 << 53)

    @property
    def bits_used(self) -> int:
        return self.jobs * self._qubits * self._shots - (len(self._pool) - self._pos)


def new_rng(seed: int | None = None) -> QuantumRandom:
    """The project's one random source."""
    return QuantumRandom(seed)


# ── randomness tests (Module 6). p < 0.01 means "not random" ──────────────────────────────
def _binary_sample(bits) -> list[int]:
    """A nonempty list of 0/1 bits, or ValueError."""
    try:
        sample = [operator.index(bit) for bit in bits]
    except TypeError as exc:
        raise ValueError("expected an iterable of integer bits") from exc
    if not sample or any(bit not in (0, 1) for bit in sample):
        raise ValueError("expected a nonempty sequence of 0/1 bits")
    return sample


def monobit_test(bits) -> float:
    """NIST SP 800-22 frequency test."""
    sample = _binary_sample(bits)
    signed_sum = 2 * sum(sample) - len(sample)
    return math.erfc(abs(signed_sum) / math.sqrt(2 * len(sample)))


def runs_test(bits) -> float:
    """NIST SP 800-22 runs test: does it switch between 0 and 1 as often as a fair coin?"""
    sample = _binary_sample(bits)
    n = len(sample)
    pi = sum(sample) / n
    if pi in (0, 1) or abs(pi - 0.5) >= 2 / math.sqrt(n):
        return 0.0
    runs = 1 + sum(a != b for a, b in zip(sample, sample[1:]))
    return math.erfc(abs(runs - 2 * n * pi * (1 - pi)) / (2 * math.sqrt(2 * n) * pi * (1 - pi)))


def byte_chi2_test(data: bytes) -> float:
    """Are all 256 byte values equally common?"""
    sample = bytes(data)
    if not sample:
        raise ValueError("expected at least one byte")
    counts = np.bincount(np.frombuffer(sample, dtype=np.uint8), minlength=256)
    expected = len(sample) / 256
    return float(chi2.sf(((counts - expected) ** 2 / expected).sum(), 255))

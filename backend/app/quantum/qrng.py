import random

from qiskit import QuantumCircuit
from qiskit_aer import AerSimulator


def qrng_circuit(n_qubits: int) -> QuantumCircuit:
    qc = QuantumCircuit(n_qubits)
    qc.h(range(n_qubits))
    qc.measure_all()
    return qc


def qrng_bits(n_qubits: int = 16, shots: int = 4096, seed: int | None = None) -> list[int]:
    mem = AerSimulator(seed_simulator=seed).run(qrng_circuit(n_qubits), shots=shots, memory=True).result().get_memory()
    return [int(c) for s in mem for c in s]


MAX_SHOTS = 4096
"""The largest job: 16 qubits x 4,096 shots = 65,536 bits."""


class QuantumRandom(random.Random):

    def __init__(self, seed: int | None = None, qubits: int = 16, shots: int | None = 4096):
        self._seed, self._qubits, self._shots = seed, qubits, shots
        self._pool, self._pos, self.jobs = "", 0, 0
        self._last = 0
        self._made = 0
        super().__init__()

    def seed(self, *args, **kwargs):
        pass

    def _job_shots(self, need: int) -> int:
        if self._shots is not None:
            return self._shots
        want = max(need, 2 * self._last)
        return max(1, min(MAX_SHOTS, -(-want // self._qubits)))

    def _refill(self, need: int) -> None:
        # a new Aer seed per job, spread out so seeds 1, 2, 3 … give unrelated streams
        seed = None if self._seed is None else (self._seed * 1_000_003 + self.jobs) % 2**31
        shots = self._job_shots(need)
        self._pool = self._pool[self._pos:] + "".join(map(str, qrng_bits(self._qubits, shots, seed)))
        self._pos = 0
        self.jobs += 1
        self._last = shots * self._qubits
        self._made += self._last

    def getrandbits(self, k: int) -> int:
        while len(self._pool) - self._pos < k:
            self._refill(k - (len(self._pool) - self._pos))
        chunk = self._pool[self._pos:self._pos + k]
        self._pos += k
        return int(chunk, 2) if k else 0

    def random(self) -> float:
        return self.getrandbits(53) / (1 << 53)

    @property
    def bits_used(self) -> int:
        return self._made - (len(self._pool) - self._pos)

    @property
    def bits_made(self) -> int:
        return self._made


def new_rng(seed: int | None = None) -> QuantumRandom:
    return QuantumRandom(seed, shots=None)

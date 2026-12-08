# AI-assisted (ChatGPT): Qiskit syntax for using a single U gate for Y-basis suppression.
import math
import random

from qiskit import QuantumCircuit


def random_bases(n_qubits: int, rng: random.Random) -> list[str]:
    return ["XY"[rng.getrandbits(1)] for _ in range(n_qubits)]


def apply_measurement_bases(qc: QuantumCircuit, bases: list[str], suppress: bool = False) -> QuantumCircuit:
    if len(bases) != qc.num_qubits:
        raise ValueError(f"{len(bases)} bases for a {qc.num_qubits}-qubit circuit")
    for q, b in enumerate(bases):
        if b == "X":
            qc.h(q)
        elif b == "Y" and suppress:
            qc.u(math.pi / 2, 0, math.pi / 2, q)
        elif b == "Y":
            qc.sdg(q)
            qc.h(q)
        else:
            raise ValueError(f"basis must be 'X' or 'Y', got {b!r}")
    qc.measure_all()
    return qc


def expected_parity(bases: list[str]) -> int | None:
    m = list(bases).count("Y")
    if m % 2:
        return None
    return (m // 2) % 2              # m = 0, 4 → 0 · m = 2 → 1   (not m % 2)

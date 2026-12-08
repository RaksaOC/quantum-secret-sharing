from qiskit import QuantumCircuit


def build_ghz(n_qubits: int) -> QuantumCircuit:
    assert n_qubits >= 2, "GHZ needs at least 2 qubits"
    qc = QuantumCircuit(n_qubits)
    qc.h(0)
    for i in range(n_qubits - 1):
        qc.cx(i, i + 1)
    return qc


def bits_from_string(s: str, n: int) -> list[int]:
    return [int(s[-1 - q]) for q in range(n)]


def holder_part(s: str, n: int) -> str:
    return next(p for p in s.split() if len(p) == n)

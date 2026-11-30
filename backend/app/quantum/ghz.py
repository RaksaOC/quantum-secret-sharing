"""GHZ state preparation and the shared result conventions (Module 1).

    |GHZ_n> = (|00...0> + |11...1>) / sqrt(2)

One H on qubit 0, then a chain of CNOTs: CNOT(0,1), CNOT(1,2), ..., CNOT(n-2, n-1).
In HBB the dealer (the vault) keeps qubit 0 and holder i gets qubit i, so n = N + 1.
"""

from qiskit import QuantumCircuit


def build_ghz(n_qubits: int) -> QuantumCircuit:
    """n-qubit GHZ state, no measurements (callers add their own)."""
    assert n_qubits >= 2, "GHZ needs at least 2 qubits"
    qc = QuantumCircuit(n_qubits)
    qc.h(0)                          # qubit 0: equal mix of 0 and 1
    for i in range(n_qubits - 1):
        qc.cx(i, i + 1)              # copy "the same value" one step down the chain
    return qc


def build_teaching_circuit(n_qubits: int, secret_bit: int) -> QuantumCircuit:
    """Teaching mode: hide one bit s in the GHZ phase, read it back as a parity.

        GHZ -> Z on qubit 0 if s == 1 -> H on every qubit -> measure all

    Only bitstrings whose XOR equals s can appear: each result alone is a fair coin.
    """
    assert secret_bit in (0, 1)
    qc = build_ghz(n_qubits)
    if secret_bit == 1:
        qc.z(0)                      # (|0…0> − |1…1>)/√2: the secret is the sign
    for q in range(n_qubits):
        qc.h(q)                      # the H layer turns the sign into a parity
    qc.measure_all()
    return qc


def bits_from_string(s: str, n: int) -> list[int]:
    """'0001' -> [1, 0, 0, 0]. Qiskit writes qubit 0 on the right; our lists are dealer first."""
    return [int(s[-1 - q]) for q in range(n)]


def holder_part(s: str, n: int) -> str:
    """With an extra register (Eve's) the result looks like '0100 1'; keep the n-character part."""
    return next(p for p in s.split() if len(p) == n)

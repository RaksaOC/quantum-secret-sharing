# AI-assisted (ChatGPT): Qiskit syntax for the Y-basis suppression tests.
from qiskit import QuantumCircuit
from qiskit.quantum_info import Operator

from app.quantum.bases import apply_measurement_bases


def rotation(bases, suppress):
    qc = apply_measurement_bases(QuantumCircuit(len(bases)), bases, suppress)
    qc.remove_final_measurements()
    return qc


def test_suppressed_y_basis_is_the_same_rotation():
    bases = ["X", "Y", "Y", "X"]
    assert Operator(rotation(bases, True)).equiv(Operator(rotation(bases, False)))


def test_suppression_uses_fewer_noisy_gates():
    bases = ["Y", "Y", "X", "Y"]
    assert rotation(bases, False).size() == 7 and rotation(bases, True).size() == 4

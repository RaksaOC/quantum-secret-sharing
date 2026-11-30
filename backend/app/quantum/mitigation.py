"""Readout calibration, statistical mitigation, and a bit-flip code demo."""

import numpy as np
from numpy.typing import ArrayLike
from qiskit import QuantumCircuit
from qiskit_aer import AerSimulator
from qiskit_aer.noise import NoiseModel, pauli_error


def calibrate_readout(
    noise_model: NoiseModel | None, n_qubits: int = 4, shots: int = 4000, seed: int | None = None
) -> float:
    """Estimate the average flip rate by measuring all-zero and all-one states."""
    if n_qubits < 1 or shots < 1:
        raise ValueError("calibration requires at least one qubit and one shot")

    zeros = QuantumCircuit(n_qubits)
    ones = QuantumCircuit(n_qubits)
    ones.x(range(n_qubits))
    zeros.measure_all()
    ones.measure_all()

    simulator = AerSimulator(noise_model=noise_model, seed_simulator=seed)
    counts = simulator.run([zeros, ones], shots=shots).result().get_counts()
    wrong = sum(count * bits.count("1") for bits, count in counts[0].items())
    wrong += sum(count * bits.count("0") for bits, count in counts[1].items())
    return wrong / (2 * shots * n_qubits)


def _readout_attenuation(r: float, n: int) -> float:
    if not 0 <= r <= 1 or r == 0.5:
        raise ValueError("readout inversion needs r in [0, 1] with r != 0.5")
    return (1 - 2 * r) ** n


def mitigate_readout(e_raw: float, r: float, n: int) -> float:
    """Estimate the parity error before independent symmetric readout flips."""
    correlation = (1 - 2 * e_raw) / _readout_attenuation(r, n)
    return (1 - correlation) / 2


def mitigate_mermin(S_raw: float, r: float, n: int) -> float:
    """Correct the attenuation shared by the n-qubit Mermin correlations."""
    return S_raw / _readout_attenuation(r, n)


def zne_extrapolate(scales: ArrayLike, values: ArrayLike, degree: int = 1) -> float:
    """Fit the measurements at different noise scales and evaluate the fit at zero."""
    x = np.asarray(scales, dtype=float)
    y = np.asarray(values, dtype=float)
    if x.ndim != 1 or y.shape != x.shape or not np.isfinite(x).all() or not np.isfinite(y).all():
        raise ValueError("scales and values must be equal-length finite vectors")
    if not isinstance(degree, (int, np.integer)) or degree < 0 or len(np.unique(x)) <= degree:
        raise ValueError("the fit needs more distinct scales than the polynomial degree")
    return float(np.polyfit(x, y, degree)[-1])


def bit_flip_trial(p: float, encode: bool, shots: int = 20_000, seed: int = 7) -> float:
    """Measure how often a logical one fails under independent bit flips."""
    if not 0 <= p <= 1 or shots < 1:
        raise ValueError("the trial requires p in [0, 1] and at least one shot")

    circuit = QuantumCircuit(5 if encode else 1, 1)
    circuit.x(0)
    if encode:
        circuit.cx(0, 1)
        circuit.cx(0, 2)

    # Apply the noisy channel once to each data qubit.
    circuit.id(range(3 if encode else 1))
    if encode:
        # Store adjacent parity bits on ancillas 3 and 4.
        circuit.cx(0, 3)
        circuit.cx(1, 3)
        circuit.cx(1, 4)
        circuit.cx(2, 4)
        # Syndromes 11, 10, and 01 identify qubits 1, 0, and 2.
        circuit.ccx(3, 4, 1)
        circuit.x(4)
        circuit.ccx(3, 4, 0)
        circuit.x(4)
        circuit.x(3)
        circuit.ccx(3, 4, 2)
        circuit.x(3)
        circuit.cx(0, 2)
        circuit.cx(0, 1)
    circuit.measure(0, 0)

    model = NoiseModel()
    model.add_all_qubit_quantum_error(pauli_error([("X", p), ("I", 1 - p)]), ["id"])
    simulator = AerSimulator(noise_model=model, seed_simulator=seed)
    counts = simulator.run(circuit, shots=shots).result().get_counts()
    return counts.get("0", 0) / shots

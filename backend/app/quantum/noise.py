"""Aer noise models (Module 4)."""

from qiskit_aer.noise import NoiseModel, ReadoutError, depolarizing_error

# The vault's channel settings: (gate error p, readout error r).
NOISE_LEVELS: dict[str, tuple[float, float]] = {
    "none": (0.0, 0.0),
    "high": (0.06, 0.03),
}


def build_noise_model(p: float = 0.0, r: float = 0.0) -> NoiseModel | None:
    """Depolarising error p on every gate, readout error r on every measurement. None = ideal."""
    if not (0 <= p <= 1 and 0 <= r <= 1):
        raise ValueError("Gate and readout error probabilities must be between 0 and 1")
    if p == r == 0:
        return None

    model = NoiseModel()
    if p:
        model.add_all_qubit_quantum_error(depolarizing_error(p, 1), ["h", "s", "sdg", "z"])
        model.add_all_qubit_quantum_error(depolarizing_error(p, 2), ["cx"])
    if r:
        model.add_all_qubit_readout_error(ReadoutError([[1 - r, r], [r, 1 - r]]))
    return model

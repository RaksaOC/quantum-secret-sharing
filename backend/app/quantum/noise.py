"""Aer noise models (Module 4)."""

from qiskit_aer.noise import NoiseModel, ReadoutError, depolarizing_error, pauli_error

from app.schemas.common import NoiseConfig

# The vault's channel settings: (gate error p, readout error r).
NOISE_LEVELS: dict[str, tuple[float, float]] = {
    "none": (0.0, 0.0),
    "low": (0.005, 0.005),
    "high": (0.06, 0.03),
}


def build_noise_model(
    p: float = 0.0, r: float = 0.0, kind: str = "depolarizing"
) -> NoiseModel | None:
    """Gate error p of the given kind on every gate, readout error r on every measurement. None = ideal."""
    paulis = {"bit_flip": "X", "phase_flip": "Z"}
    if kind != "depolarizing" and kind not in paulis:
        raise ValueError(f"Unknown gate noise {kind!r}")
    if not (0 <= p <= 1 and 0 <= r <= 1):
        raise ValueError("Gate and readout error probabilities must be between 0 and 1")
    if p == r == 0:
        return None

    model = NoiseModel()
    if p:
        if kind == "depolarizing":
            one = depolarizing_error(p, 1)
            two = depolarizing_error(p, 2)
        else:
            one = pauli_error([(paulis[kind], p), ("I", 1 - p)])
            two = one.tensor(one)
        model.add_all_qubit_quantum_error(one, ["h", "s", "sdg", "z"])
        model.add_all_qubit_quantum_error(two, ["cx"])
    if r:
        model.add_all_qubit_readout_error(ReadoutError([[1 - r, r], [r, 1 - r]]))
    return model


def from_config(cfg: NoiseConfig | None) -> NoiseModel | None:
    return build_noise_model(cfg.depolarizing, cfg.readout) if cfg else None

"""Gate and readout noise for the Aer simulator."""

from typing import Literal

from qiskit_aer.noise import NoiseModel, ReadoutError, depolarizing_error, pauli_error

from app.schemas.common import NoiseConfig

NoiseLevel = Literal["none", "low", "high"]
NOISE_LEVELS: dict[NoiseLevel, tuple[float, float]] = {
    "none": (0, 0),
    "low": (0.005, 0.005),
    "high": (0.06, 0.03),
}
_PAULI_ERRORS = {"bit_flip": "X", "phase_flip": "Z"}


def build_noise_model(
    p: float = 0.0, r: float = 0.0, kind: str = "depolarizing"
) -> NoiseModel | None:
    """Build a model with gate error p and symmetric readout flip probability r."""
    if not (0 <= p <= 1 and 0 <= r <= 1):
        raise ValueError("p and r must be between 0 and 1")
    if p == 0 and r == 0:
        return None

    model = NoiseModel()
    if p > 0:
        if kind == "depolarizing":
            one = depolarizing_error(p, 1)
            two = depolarizing_error(p, 2)
        else:
            pauli = _PAULI_ERRORS.get(kind)
            if pauli is None:
                raise ValueError(f"unknown gate noise: {kind}")
            one = pauli_error([(pauli, p), ("I", 1 - p)])
            two = one.tensor(one)
        model.add_all_qubit_quantum_error(one, ["h", "s", "sdg", "z"])
        model.add_all_qubit_quantum_error(two, ["cx"])
    if r > 0:
        model.add_all_qubit_readout_error(ReadoutError([[1 - r, r], [r, 1 - r]]))
    return model


def from_config(cfg: NoiseConfig | NoiseLevel | None) -> NoiseModel | None:
    """Convert the API's explicit probabilities or a vault preset to an Aer model."""
    if cfg is None:
        return None
    if isinstance(cfg, NoiseConfig):
        return build_noise_model(cfg.depolarizing, cfg.readout)
    return build_noise_model(*NOISE_LEVELS[cfg])

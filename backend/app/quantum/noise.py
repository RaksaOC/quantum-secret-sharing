"""Aer noise models (Module 4)."""

from qiskit_aer.noise import NoiseModel, ReadoutError, depolarizing_error, pauli_error

from app.schemas.common import NoiseConfig

# The vault's channel settings: (gate error p, readout error r).
NOISE_LEVELS: dict[str, tuple[float, float]] = {"none": (0.0, 0.0), "low": (0.005, 0.005), "high": (0.06, 0.03)}


def build_noise_model(p: float = 0.0, r: float = 0.0, kind: str = "depolarizing") -> NoiseModel | None:
    """Gate error p of the given kind on every gate, readout error r on every measurement. None = ideal."""
    raise NotImplementedError("quantum.noise.build_noise_model")


def from_config(cfg: NoiseConfig | None) -> NoiseModel | None:
    raise NotImplementedError("quantum.noise.from_config")

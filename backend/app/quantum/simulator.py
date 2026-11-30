"""Simulator factory (Module 1). Everything runs on Qiskit Aer; nothing here talks to real hardware."""

from qiskit_aer import AerSimulator
from qiskit_aer.noise import NoiseModel


def get_simulator(noise_model: NoiseModel | None = None, seed: int | None = None) -> AerSimulator:
    """An AerSimulator, optionally noisy, optionally seeded so a run repeats exactly."""
    return AerSimulator(noise_model=noise_model, seed_simulator=seed)

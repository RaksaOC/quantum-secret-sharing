from qiskit_aer import AerSimulator
from qiskit_aer.noise import NoiseModel


def get_simulator(noise_model: NoiseModel | None = None, seed: int | None = None) -> AerSimulator:
    return AerSimulator(noise_model=noise_model, seed_simulator=seed)

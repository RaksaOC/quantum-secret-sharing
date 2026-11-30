"""Error mitigation and the bit-flip code (Module 4).

Mitigated numbers are reported next to the raw ones, never instead: the abort decision
always uses the raw e and S, so mitigation can't hide a spy.
"""


def calibrate_readout(
    noise_model, n_qubits: int = 4, shots: int = 4000, seed: int | None = None
) -> float:
    """Estimate the readout flip rate r by preparing all-0 and all-1 and counting wrong bits."""
    raise NotImplementedError("quantum.mitigation.calibrate_readout")


def mitigate_readout(e_raw: float, r: float, n: int) -> float:
    """Undo readout error r (per qubit, n qubits): E = 1 − 2e shrank by (1 − 2r)^n."""
    return (1 - (1 - 2 * e_raw) / _readout_attenuation(r, n)) / 2


def mitigate_mermin(S_raw: float, r: float, n: int) -> float:
    return S_raw / _readout_attenuation(r, n)


def _readout_attenuation(r: float, n: int) -> float:
    if not 0 <= r <= 1 or r == 0.5:
        raise ValueError("Readout inversion needs r in [0, 1] with r different from 0.5")
    return (1 - 2 * r) ** n


def zne_extrapolate(scales, values, degree: int = 1) -> float:
    """Zero-noise extrapolation: fit values against noise scale, read the fit at 0."""
    raise NotImplementedError("quantum.mitigation.zne_extrapolate")


def bit_flip_trial(p: float, encode: bool, shots: int = 20_000, seed: int = 7) -> float:
    """Logical |1> through a channel that flips each qubit with probability p. Failure rate.
    Encoded with the 3-qubit bit-flip code it fails at 3p² − 2p³ instead of p."""
    raise NotImplementedError("quantum.mitigation.bit_flip_trial")

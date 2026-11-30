"""Entanglement verification and the accept/abort rule (Module 3).

Mermin value from the check rounds: for each basis combination with an even number of Y's,

    term = (-1)^(m/2) · E,     E = 1 − 2 · P(XOR of results = 1)

S = 2^(n−1) × the average term (= the plain sum once every combination was seen).
Quantum maximum 2^(n−1); any classical (local hidden-variable) model is at most 2^⌊n/2⌋.

Mermin S says the correlations are quantum; it does NOT by itself prove security. The
abort decision uses both e and S, always on the raw (unmitigated) numbers.
"""

from collections import defaultdict

from app.core.config import get_settings


def mermin_bounds(n: int) -> tuple[int, int]:
    """(quantum maximum, classical maximum) of S for n qubits."""
    raise NotImplementedError("quantum.mermin.mermin_bounds")


def mermin_value(rounds) -> float:
    raise NotImplementedError("quantum.mermin.mermin_value")


def channel_ok(e: float, S: float, n: int, threshold: float | None = None) -> bool:
    """Both tests must pass: few broken rules, and correlations above the classical bound."""
    raise NotImplementedError("quantum.mermin.channel_ok")


def verdict(res, threshold: float | None = None) -> dict:
    """e, S and accept/abort for one HbbResult."""
    raise NotImplementedError("quantum.mermin.verdict")

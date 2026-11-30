"""Mermin test on the check rounds, and the accept/abort rule."""

from collections import defaultdict
from collections.abc import Sequence
from typing import TYPE_CHECKING, TypedDict

from app.core.config import get_settings

if TYPE_CHECKING:
    from app.quantum.hbb import HbbResult, RawRound


class Verdict(TypedDict):
    e: float
    S: float
    accept: bool


def mermin_bounds(n: int) -> tuple[int, int]:
    """(quantum maximum, classical maximum) of S for n qubits."""
    return 2 ** (n - 1), 2 ** (n // 2)


def mermin_value(rounds: "Sequence[RawRound]") -> float:
    """S from kept rounds, averaged over the basis sets seen. 0.0 for no rounds."""
    if not rounds:
        return 0.0
    by_bases = defaultdict(list)
    for r in rounds:
        by_bases[tuple(r.bases)].append(sum(r.results) % 2)
    terms = []
    for bases, xors in by_bases.items():
        correlation = 1 - 2 * sum(xors) / len(xors)
        terms.append((-1) ** (bases.count("Y") // 2) * correlation)
    return 2 ** (len(rounds[0].bases) - 1) * sum(terms) / len(terms)


def channel_ok(e: float, S: float, n: int, threshold: float | None = None) -> bool:
    """Accept only if e is within the threshold and S beats the classical maximum (n = 2: e only)."""
    if threshold is None:
        threshold = get_settings().abort_threshold
    if e > threshold:
        return False
    quantum_max, classical_max = mermin_bounds(n)
    return quantum_max == classical_max or S > classical_max


def verdict(res: "HbbResult", threshold: float | None = None) -> Verdict:
    S = mermin_value(res.check)
    return {"e": res.error_rate, "S": S, "accept": channel_ok(res.error_rate, S, res.n_qubits, threshold)}

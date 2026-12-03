"""Classical post-processing after the bases are announced (Module 2)."""

from __future__ import annotations

import random
from typing import TYPE_CHECKING

from app.quantum.bases import expected_parity

if TYPE_CHECKING:
    from app.quantum.hbb import RawRound


def sift(rounds: list[RawRound]) -> list[RawRound]:
    """Keep only rounds with an even number of Y bases (about half of them)."""
    return [r for r in rounds if expected_parity(r.bases) is not None]


def split_check_rounds(kept: list[RawRound], fraction: float, rng: random.Random) -> tuple[list[RawRound], list[RawRound]]:
    """Sacrifice a random `fraction` of the kept rounds as public check rounds.

    Returns (check_rounds, key_rounds). The choice is made AFTER everyone has measured,
    so Eve can't know in advance which rounds will be checked.
    """
    bits, hits = coin(fraction)
    check: list[RawRound] = []
    key: list[RawRound] = []
    for r in kept:
        (check if rng.getrandbits(bits) < hits else key).append(r)   # one coin per kept round, in round order
    return check, key


def coin(fraction: float, max_bits: int = 16) -> tuple[int, int]:
    """The fewest random bits b, and the count h, with h / 2^b == fraction: a draw below h is a hit.
    0.25 needs 2 bits (a hit on 00) where random() would spend 53. Fractions that are not a multiple of
    1/2^16 are rounded to the nearest one."""
    if not 0 <= fraction <= 1:
        raise ValueError("fraction must be between 0 and 1")
    for bits in range(max_bits + 1):
        hits = fraction * (1 << bits)
        if hits == int(hits):
            return bits, int(hits)
    return max_bits, round(fraction * (1 << max_bits))


def error_rate(check_rounds: list[RawRound]) -> float:
    """e = share of check rounds whose revealed XOR breaks the rule. Ideal ≈ 0, Eve ≈ 0.25."""
    if not check_rounds:
        return 0.0
    broken = sum(sum(r.results) % 2 != expected_parity(r.bases) for r in check_rounds)
    return broken / len(check_rounds)

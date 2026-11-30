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
    check: list[RawRound] = []
    key: list[RawRound] = []
    for r in kept:
        (check if rng.random() < fraction else key).append(r)   # one coin per kept round, in round order
    return check, key


def error_rate(check_rounds: list[RawRound]) -> float:
    """e = share of check rounds whose revealed XOR breaks the rule. Ideal ≈ 0, Eve ≈ 0.25."""
    if not check_rounds:
        return 0.0
    broken = sum(sum(r.results) % 2 != expected_parity(r.bases) for r in check_rounds)
    return broken / len(check_rounds)

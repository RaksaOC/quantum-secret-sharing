"""Classical post-processing after the bases are announced (Module 2)."""

from __future__ import annotations

import random
from typing import TYPE_CHECKING

from app.quantum.bases import expected_parity

if TYPE_CHECKING:
    from app.quantum.hbb import RawRound


def sift(rounds: list[RawRound]) -> list[RawRound]:
    """Keep only rounds with an even number of Y bases (about half of them)."""
    raise NotImplementedError("quantum.sifting.sift")


def split_check_rounds(kept: list[RawRound], fraction: float, rng: random.Random) -> tuple[list[RawRound], list[RawRound]]:
    """Sacrifice a random `fraction` of the kept rounds as public check rounds.

    Returns (check_rounds, key_rounds). The choice is made AFTER everyone has measured,
    so Eve can't know in advance which rounds will be checked.
    """
    raise NotImplementedError("quantum.sifting.split_check_rounds")


def error_rate(check_rounds: list[RawRound]) -> float:
    """e = share of check rounds whose revealed XOR breaks the rule. Ideal ≈ 0, Eve ≈ 0.25."""
    raise NotImplementedError("quantum.sifting.error_rate")

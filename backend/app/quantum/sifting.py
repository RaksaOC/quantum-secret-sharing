# AI-assisted (ChatGPT): debugging.

from __future__ import annotations

import random
from typing import TYPE_CHECKING

from app.quantum.bases import expected_parity

if TYPE_CHECKING:
    from app.quantum.hbb import RawRound


def sift(rounds: list[RawRound]) -> list[RawRound]:
    return [r for r in rounds if expected_parity(r.bases) is not None]


def split_check_rounds(kept: list[RawRound], fraction: float, rng: random.Random) -> tuple[list[RawRound], list[RawRound]]:
    bits, hits = coin(fraction)
    check: list[RawRound] = []
    key: list[RawRound] = []
    for r in kept:
        (check if rng.getrandbits(bits) < hits else key).append(r)
    return check, key


def coin(fraction: float, max_bits: int = 16) -> tuple[int, int]:
    if not 0 <= fraction <= 1:
        raise ValueError("fraction must be between 0 and 1")
    for bits in range(max_bits + 1):
        hits = fraction * (1 << bits)
        if hits == int(hits):
            return bits, int(hits)
    return max_bits, round(fraction * (1 << max_bits))


def error_rate(check_rounds: list[RawRound]) -> float:
    if not check_rounds:
        return 0.0
    broken = sum(sum(r.results) % 2 != expected_parity(r.bases) for r in check_rounds)
    return broken / len(check_rounds)

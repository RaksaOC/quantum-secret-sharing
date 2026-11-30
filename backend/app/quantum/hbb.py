"""Hillery–Bužek–Berthiaume (HBB) secret sharing, generalised to N participants.

One round:
  1. Prepare |GHZ_{N+1}>; dealer keeps qubit 0, participant i gets qubit i.
  2. (Optional) Eve intercepts the participants' qubits in transit (see eve.py).
  3. Everyone picks X or Y at random and measures (bases.py).
  4. Bases are announced publicly; results stay private.

Protocol loop:
  - Repeat rounds until enough rounds survive sifting to fill key_bits + check rounds.
  - Sifting, check rounds and the error rate live in sifting.py.
  - Result: dealer bits form K, participant i's bits form share k_i, with
    K == k_1 XOR ... XOR k_N (after flipping by the known parity of each round).
"""

import random
from dataclasses import dataclass, field
from typing import TYPE_CHECKING

from qiskit_aer.noise import NoiseModel

if TYPE_CHECKING:
    from app.quantum.eve import InterceptResend


@dataclass
class RawRound:
    index: int
    bases: list[str]
    results: list[int]
    """Dealer first, then participants. 0/1 measurement outcomes."""


@dataclass
class HbbResult:
    rounds: list[RawRound]
    key: bytes
    mask: bytes
    shares: list[bytes]
    kept: int
    check_rounds: int
    key_rounds: int
    error_rate: float
    check: list[RawRound] = field(default_factory=list, repr=False)
    key_round_list: list[RawRound] = field(default_factory=list, repr=False)

    @property
    def n_qubits(self) -> int:
        return len(self.rounds[0].bases)


def run_rounds(
    n_rounds: int,
    n_participants: int,
    rng: random.Random,
    noise_model: NoiseModel | None = None,
    attack: "InterceptResend | None" = None,
) -> list[RawRound]:
    raise NotImplementedError("quantum.hbb.run_rounds")


def key_and_shares(
    key_rounds: list[RawRound], n_participants: int, key: bytes
) -> tuple[bytes, list[bytes]]:
    raise NotImplementedError("quantum.hbb.key_and_shares")


def run_protocol(
    n_participants: int,
    *,
    key: bytes | None = None,
    key_bits: int = 256,
    check_fraction: float = 0.25,
    attack: "InterceptResend | None" = None,
    noise_model: NoiseModel | None = None,
    rng: random.Random | None = None,
    seed: int | None = None,
    n_rounds: int = 1024,
    max_rounds: int = 50_000,
) -> HbbResult:
    """Run rounds until the key is full, then sift and estimate the error rate."""
    raise NotImplementedError("quantum.hbb.run_protocol")

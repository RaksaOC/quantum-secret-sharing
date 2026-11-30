"""Hillery–Bužek–Berthiaume (HBB) secret sharing for N holders (Module 2).

One round: make |GHZ_{N+1}>, the vault keeps qubit 0, holder i gets qubit i, everyone
measures in a random X/Y basis, bases are announced, results stay private.

The protocol: run rounds, sift (even number of Y), spend a random quarter of the kept
rounds as public check rounds (error rate e), and turn the rest into key material:

    R  = the vault's bits, each XOR-ed with its round's known parity   (R = r_1 ⊕ … ⊕ r_N)
    M  = K ⊕ R                                                         (public mask)
    share_1 = M ⊕ r_1,   share_i = r_i  (i > 1)                        →  ⊕ shares = K

So the rounds lock a key K that already exists (the one that encrypted the file), and K
itself never travels.
"""

import random
from collections import defaultdict
from dataclasses import dataclass, field

from qiskit_aer.noise import NoiseModel

from app.crypto.keys import bits_to_bytes
from app.crypto.xor_split import xor_bytes
from app.quantum.bases import apply_measurement_bases, expected_parity, random_bases
from app.quantum.ghz import bits_from_string, build_ghz, holder_part
from app.quantum.qrng import new_rng
from app.quantum.sifting import error_rate, sift, split_check_rounds
from app.quantum.simulator import get_simulator


@dataclass
class RawRound:
    index: int
    bases: list[str]
    results: list[int]
    """Dealer first, then each holder. 0/1 measurement outcomes."""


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


def run_rounds(n_rounds: int, n_participants: int, rng: random.Random, noise_model: NoiseModel | None = None, attack=None) -> list[RawRound]:
    """Many rounds in few Aer jobs: one circuit per (basis combination, Eve's choice),
    shots = how often that combination was drawn. Same statistics as one job per round,
    about 10× faster."""
    raise NotImplementedError("quantum.hbb.run_rounds")


def key_and_shares(key_rounds: list[RawRound], n_participants: int, key: bytes) -> tuple[bytes, list[bytes]]:
    """Mask M and the holders' shares; the shares XOR to `key`."""
    raise NotImplementedError("quantum.hbb.key_and_shares")


def run_protocol(
    n_participants: int,
    *,
    key: bytes | None = None,
    key_bits: int = 256,
    check_fraction: float = 0.25,
    attack=None,
    noise_model: NoiseModel | None = None,
    rng: random.Random | None = None,
    seed: int | None = None,
    n_rounds: int = 1024,
    max_rounds: int = 50_000,
) -> HbbResult:
    """Run rounds until there are enough key rounds for K, then sift, check and make shares."""
    raise NotImplementedError("quantum.hbb.run_protocol")

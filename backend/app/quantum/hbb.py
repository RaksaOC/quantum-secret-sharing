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


def run_rounds(
    n_rounds: int,
    n_participants: int,
    rng: random.Random,
    noise_model: NoiseModel | None = None,
    attack=None,
    suppress: bool = False,
) -> list[RawRound]:
    """Many rounds in few Aer jobs: one circuit per (basis combination, Eve's choice),
    shots = how often that combination was drawn. Same statistics as one job per round,
    about 10× faster."""
    n = n_participants + 1
    # Draw every round's bases first, then Eve's choice per round: this order is what makes a seed repeat a run.
    all_bases = [random_bases(n, rng) for _ in range(n_rounds)]
    choices = [attack.choose(rng) if attack is not None else None for _ in range(n_rounds)]
    groups: dict[tuple, list[int]] = defaultdict(list)          # (bases, choice) → round indices, in order
    for i in range(n_rounds):
        groups[(tuple(all_bases[i]), choices[i])].append(i)

    sim = get_simulator(noise_model)
    results: list[list[int]] = [[] for _ in range(n_rounds)]
    for (combo, choice), idxs in groups.items():
        qc = build_ghz(n)
        if attack is not None:
            attack.apply(qc, choice)                             # Eve acts before the holders measure
        apply_measurement_bases(qc, list(combo), suppress)
        job = sim.run(qc, shots=len(idxs), memory=True, seed_simulator=rng.randrange(2**31))
        for idx, s in zip(idxs, job.result().get_memory()):     # shot k belongs to round idxs[k]: keep the order
            results[idx] = bits_from_string(holder_part(s, n), n)
    return [RawRound(i, all_bases[i], results[i]) for i in range(n_rounds)]


def key_and_shares(key_rounds: list[RawRound], n_participants: int, key: bytes) -> tuple[bytes, list[bytes]]:
    """Mask M and the holders' shares; the shares XOR to `key`."""
    if len(key_rounds) != len(key) * 8:
        raise ValueError(f"a {len(key)}-byte key needs {len(key) * 8} key rounds, got {len(key_rounds)}")
    R = bits_to_bytes([r.results[0] ^ expected_parity(r.bases) for r in key_rounds])   # R_j = d_j ⊕ p_j
    rs = [bits_to_bytes([r.results[i] for r in key_rounds]) for i in range(1, n_participants + 1)]
    mask = xor_bytes(key, R)                                                           # M = K ⊕ R, public
    return mask, [xor_bytes(mask, rs[0]), *rs[1:]]                                     # share_1 = M ⊕ r_1, share_i = r_i


def run_protocol(
    n_participants: int,
    *,
    key: bytes | None = None,
    key_bits: int = 256,
    check_fraction: float = 0.25,
    attack=None,
    noise_model: NoiseModel | None = None,
    suppress: bool = False,
    rng: random.Random | None = None,
    seed: int | None = None,
    n_rounds: int = 1024,
    max_rounds: int = 50_000,
) -> HbbResult:
    """Run rounds until there are enough key rounds for K, then sift, check and make shares.

    One random source for everything, drawn in a fixed order: K (unless given), then each batch's
    bases, Eve's choices, the simulator seeds and the check coins. So `seed` repeats a run exactly.
    `check` holds the check rounds (Mermin S needs them) and `key_round_list` every key round
    (the vault marks disturbed key rounds); only the first `key_bits` of them make R.
    """
    if n_participants < 1:
        raise ValueError("HBB needs at least one holder")
    rng = rng if rng is not None else new_rng(seed)
    key = key if key is not None else rng.randbytes(key_bits // 8)
    key_bits = len(key) * 8

    n = min(n_rounds, max_rounds)
    while True:
        rounds = run_rounds(n, n_participants, rng, noise_model=noise_model, attack=attack, suppress=suppress)
        kept = sift(rounds)
        check, key_rounds = split_check_rounds(kept, check_fraction, rng)   # chosen only now, after measuring
        if len(key_rounds) >= key_bits or n >= max_rounds:
            break
        n = min(n * 2, max_rounds)                                          # too few: run more, never shorten K
    if len(key_rounds) < key_bits:
        raise ValueError(f"{n} rounds gave {len(key_rounds)} key rounds, fewer than the {key_bits} "
                         f"a {len(key)}-byte key needs: raise max_rounds")

    mask, shares = key_and_shares(key_rounds[:key_bits], n_participants, key)
    return HbbResult(
        rounds=rounds,
        key=key,
        mask=mask,
        shares=shares,
        kept=len(kept),
        check_rounds=len(check),
        key_rounds=len(key_rounds),
        error_rate=error_rate(check),
        check=check,
        key_round_list=key_rounds,
    )

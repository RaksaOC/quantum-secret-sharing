"""ML-KEM key pairs from a QRNG seed: the seed is the only input, the maths is ML-KEM's own."""

from app.crypto.pqc import SEED_BYTES, generate_keypair, open_share, seal_share
from app.quantum.qrng import new_rng


def ek(dk) -> bytes:
    return dk.public_key().public_bytes_raw()


def test_same_qrng_seed_gives_the_same_key_pair():
    assert ek(generate_keypair(new_rng(5))) == ek(generate_keypair(new_rng(5)))
    assert ek(generate_keypair(new_rng(5))) != ek(generate_keypair(new_rng(6)))


def test_a_seeded_key_pair_seals_and_opens_a_share():
    rng = new_rng(9)
    dk = generate_keypair(rng)
    assert len(ek(dk)) == 1184 and SEED_BYTES == 64
    env = seal_share(1, b"share bytes", dk.public_key(), "vault-1")
    assert open_share(env, dk, "vault-1") == b"share bytes"
    assert open_share(env, generate_keypair(rng), "vault-1") is None  # someone else's key

import random
from dataclasses import dataclass

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric.mlkem import MLKEM768PrivateKey, MLKEM768PublicKey
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

from app.crypto import aes


@dataclass(frozen=True)
class Envelope:

    x: int
    """Which holder (also the Shamir x)."""
    ct: bytes
    """The ML-KEM-768 ciphertext, 1,088 bytes."""
    sealed: aes.Sealed
    """The share under AES-GCM with the derived key L."""


SEED_BYTES = 64
"""FIPS 203 key generation is a fixed calculation from a 64-byte seed (d ‖ z): the seed is its only randomness."""


def generate_keypair(rng: random.Random | None = None) -> MLKEM768PrivateKey:
    if rng is None:
        return MLKEM768PrivateKey.generate()
    return MLKEM768PrivateKey.from_seed_bytes(rng.randbytes(SEED_BYTES))


def context(vault_id: str, x: int, ct: bytes = b"") -> bytes:
    return b"qss|" + str(vault_id).encode() + b"|" + str(x).encode() + b"|" + ct


def hybrid_key(ss: bytes, q: bytes, info: bytes) -> bytes:
    return HKDF(algorithm=hashes.SHA256(), length=32, salt=None, info=info).derive(ss + q)


def seal_share(
    x: int, y: bytes, recipient_ek: MLKEM768PublicKey, vault_id: str, q: bytes = b""
) -> Envelope:
    ss, ct = recipient_ek.encapsulate()
    key = hybrid_key(ss, q, context(vault_id, x, ct))
    return Envelope(x, ct, aes.encrypt(key, y, context(vault_id, x)))


def open_share(
    env: Envelope, dk: MLKEM768PrivateKey, vault_id: str, q: bytes = b""
) -> bytes | None:
    ss = dk.decapsulate(env.ct)
    key = hybrid_key(ss, q, context(vault_id, env.x, env.ct))
    try:
        return aes.decrypt(key, env.sealed, context(vault_id, env.x))
    except InvalidTag:
        return None

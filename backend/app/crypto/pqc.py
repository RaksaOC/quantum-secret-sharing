"""ML-KEM-768 (NIST FIPS 203) share delivery, with an optional quantum link key mixed in.

The sender encapsulates to the recipient's public key, derives L = HKDF-SHA256(ss || q, info)
and seals the share under AES-GCM with L. Only the ML-KEM ciphertext ct travels; ss never does.
ML-KEM never reports a wrong ct or key (implicit rejection), so a mismatch shows up one step
later, as an AES-GCM tag failure.
"""

import random
from dataclasses import dataclass

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric.mlkem import MLKEM768PrivateKey, MLKEM768PublicKey
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

from app.crypto import aes


@dataclass(frozen=True)
class Envelope:
    """A share sealed for one recipient. Safe to send or store."""

    x: int
    """Which holder (also the Shamir x)."""
    ct: bytes
    """The ML-KEM-768 ciphertext, 1,088 bytes."""
    sealed: aes.Sealed
    """The share under AES-GCM with the derived key L."""


SEED_BYTES = 64
"""FIPS 203 key generation is a fixed calculation from a 64-byte seed (d ‖ z): the seed is its only randomness."""


def generate_keypair(rng: random.Random | None = None) -> MLKEM768PrivateKey:
    """A fresh ML-KEM-768 key pair; .public_key() is the 1,184-byte encapsulation key.

    With rng (the project's QRNG) the 64-byte seed comes from it and ML-KEM's own KeyGen turns it into
    the key pair, the same lattice maths as generate(). Without rng, the OS random generator picks the seed.
    Encapsulation still draws its randomness from the OS: the library offers no way to pass it in.
    """
    if rng is None:
        return MLKEM768PrivateKey.generate()
    return MLKEM768PrivateKey.from_seed_bytes(rng.randbytes(SEED_BYTES))


def context(vault_id: str, x: int, ct: bytes = b"") -> bytes:
    """Binds a key or ciphertext to this vault, this holder and this ML-KEM exchange."""
    return b"qss|" + str(vault_id).encode() + b"|" + str(x).encode() + b"|" + ct


def hybrid_key(ss: bytes, q: bytes, info: bytes) -> bytes:
    """32-byte key from the ML-KEM secret ss and an optional quantum link key q (b"" for ML-KEM only)."""
    return HKDF(algorithm=hashes.SHA256(), length=32, salt=None, info=info).derive(ss + q)


def seal_share(
    x: int, y: bytes, recipient_ek: MLKEM768PublicKey, vault_id: str, q: bytes = b""
) -> Envelope:
    """Sender: encapsulate to the recipient, derive L, seal the share. Fresh ss for every envelope."""
    ss, ct = recipient_ek.encapsulate()
    key = hybrid_key(ss, q, context(vault_id, x, ct))
    return Envelope(x, ct, aes.encrypt(key, y, context(vault_id, x)))


def open_share(
    env: Envelope, dk: MLKEM768PrivateKey, vault_id: str, q: bytes = b""
) -> bytes | None:
    """Recipient: decapsulate, rebuild L, open. None on a wrong person, vault or link key."""
    ss = dk.decapsulate(env.ct)
    key = hybrid_key(ss, q, context(vault_id, env.x, env.ct))
    try:
        return aes.decrypt(key, env.sealed, context(vault_id, env.x))
    except InvalidTag:
        return None

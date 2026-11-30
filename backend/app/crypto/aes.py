"""AES-256-GCM via the `cryptography` package.

GCM is authenticated: decrypting with a wrong key raises InvalidTag instead of returning
garbage. The Unlock page uses exactly that as the "someone is missing" signal.
"""

import os
from dataclasses import dataclass

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

NONCE_BYTES = 12


@dataclass(frozen=True)
class Sealed:
    nonce: bytes
    ciphertext: bytes
    """Ciphertext with the 16-byte GCM tag appended."""


def encrypt(key: bytes, plaintext: bytes, associated_data: bytes | None = None) -> Sealed:
    """Fresh 12-byte nonce every call; never reuse a nonce with the same key."""
    nonce = os.urandom(NONCE_BYTES)
    return Sealed(nonce, AESGCM(key).encrypt(nonce, plaintext, associated_data))


def decrypt(key: bytes, sealed: Sealed, associated_data: bytes | None = None) -> bytes:
    """Raises cryptography.exceptions.InvalidTag on a wrong key or changed associated data."""
    return AESGCM(key).decrypt(sealed.nonce, sealed.ciphertext, associated_data)

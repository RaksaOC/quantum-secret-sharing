"""AES-256-GCM via the `cryptography` package.

GCM is authenticated: decrypting with a wrong key (or a changed byte, or a changed filename
passed as associated data) raises InvalidTag instead of returning garbage. The vault uses
exactly that as its "not enough shares" signal.
"""

import os
from dataclasses import dataclass

from cryptography.hazmat.primitives.ciphers.aead import AESGCM


@dataclass(frozen=True)
class Sealed:
    nonce: bytes
    ciphertext: bytes
    """Ciphertext with the 16-byte GCM tag appended."""


def encrypt(key: bytes, plaintext: bytes, associated_data: bytes | None = None) -> Sealed:
    raise NotImplementedError("crypto.aes.encrypt")


def decrypt(key: bytes, sealed: Sealed, associated_data: bytes | None = None) -> bytes:
    """Raises cryptography.exceptions.InvalidTag on a wrong key or tampered data."""
    raise NotImplementedError("crypto.aes.decrypt")

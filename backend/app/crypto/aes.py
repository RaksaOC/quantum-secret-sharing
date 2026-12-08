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
    nonce = os.urandom(NONCE_BYTES)
    return Sealed(nonce, AESGCM(key).encrypt(nonce, plaintext, associated_data))


def decrypt(key: bytes, sealed: Sealed, associated_data: bytes | None = None) -> bytes:
    return AESGCM(key).decrypt(sealed.nonce, sealed.ciphertext, associated_data)

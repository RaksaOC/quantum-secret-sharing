"""Post-quantum share delivery: ML-KEM-768 (NIST FIPS 203) + HKDF + AES-256-GCM (Module 5).

The sender encapsulates to the recipient's public key and gets a 32-byte shared secret ss
plus a 1,088-byte ciphertext ct. Both sides derive

    L = HKDF-SHA256(ss ‖ Q, info = vault | holder | ct)

where Q is an optional quantum link key (from a 2-party HBB run). The share is sealed with
AES-GCM under L, so reading it needs BOTH ML-KEM and the quantum link to be broken.
"""

from dataclasses import dataclass

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric.mlkem import MLKEM768PrivateKey, MLKEM768PublicKey
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

from app.crypto import aes


@dataclass
class Envelope:
    """A share sealed for one recipient. Safe to send or store."""

    x: int
    ct: bytes
    sealed: aes.Sealed

    @property
    def size(self) -> int:
        return len(self.ct) + len(self.sealed.nonce) + len(self.sealed.ciphertext)


def generate_keypair() -> MLKEM768PrivateKey:
    raise NotImplementedError("crypto.pqc.generate_keypair")


def context(vault_id: str, x: int, ct: bytes = b"") -> bytes:
    """Binds a key or ciphertext to this vault, this holder and this ML-KEM exchange."""
    raise NotImplementedError("crypto.pqc.context")


def hybrid_key(ss: bytes, q: bytes, info: bytes) -> bytes:
    """32-byte key from the ML-KEM secret ss and an optional quantum link key q (b"" for ML-KEM only)."""
    raise NotImplementedError("crypto.pqc.hybrid_key")


def seal_share(x: int, y: bytes, recipient_ek: MLKEM768PublicKey, vault_id: str, q: bytes = b"") -> Envelope:
    raise NotImplementedError("crypto.pqc.seal_share")


def open_share(env: Envelope, dk: MLKEM768PrivateKey, vault_id: str, q: bytes = b"") -> bytes | None:
    """The share, or None if refused (wrong recipient, wrong vault, wrong link key)."""
    raise NotImplementedError("crypto.pqc.open_share")

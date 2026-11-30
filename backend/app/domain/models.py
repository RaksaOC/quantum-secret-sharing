"""Plain domain objects between the quantum/crypto layers and the API schemas.

They hold secrets (K, each holder's share, ML-KEM private keys), so they never go to the
client as-is; the services decide what is safe to return.
"""

from dataclasses import dataclass, field
from datetime import UTC, datetime
from threading import Lock

from cryptography.hazmat.primitives.asymmetric.mlkem import MLKEM768PrivateKey

from app.crypto.aes import Sealed
from app.crypto.pqc import generate_keypair


@dataclass
class SimHolder:
    """One participant, simulated server-side for the demo. In a real deployment `dk` and
    `share` live only on the holder's device."""

    id: str
    name: str
    x: int
    dk: MLKEM768PrivateKey = field(default_factory=generate_keypair, repr=False)
    share: bytes | None = field(default=None, repr=False)

    @property
    def ek(self):
        return self.dk.public_key()


@dataclass
class VaultSession:
    """One vault: the sealed file, its policy, the holders and the audit log."""

    id: str
    filename: str
    sealed: Sealed | None
    key: bytes | None = field(default=None, repr=False)
    """K. A real server would forget it once the shares exist; the demo keeps it so step 3 can be re-run."""
    key_fingerprint: str = ""
    mode: str | None = None
    """'all' (N-of-N over GHZ/HBB) or 'threshold' (Shamir K-of-N over hybrid links)."""
    k: int | None = None
    holders: list[SimHolder] = field(default_factory=list)
    mask: bytes | None = field(default=None, repr=False)
    candidate: bytes | None = field(default=None, repr=False)
    """The key the last accepted reconstruction produced."""
    audit: list[dict] = field(default_factory=list)
    created_at: datetime = field(default_factory=lambda: datetime.now(UTC))
    lock: Lock = field(default_factory=Lock, repr=False, compare=False)

    def log(self, event: str, **details) -> None:
        self.audit.append(
            {"time": datetime.now(UTC).strftime("%H:%M:%S"), "event": event, **details}
        )

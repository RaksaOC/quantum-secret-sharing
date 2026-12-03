"""Plain domain objects between the quantum/crypto layers and the API schemas.

They hold secrets (K, each holder's share, ML-KEM private keys), so they never go to the
client as-is; the services decide what is safe to return.
"""

from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any

from cryptography.hazmat.primitives.asymmetric.mlkem import MLKEM768PrivateKey

from app.crypto.aes import Sealed


@dataclass
class SimHolder:
    """One participant, simulated server-side for the demo. In a real deployment `dk` and
    `share` live only on the holder's device."""

    id: str
    name: str
    x: int
    dk: MLKEM768PrivateKey | None = field(default=None, repr=False)
    """Made by keygen (step 5), after the shares exist."""
    share: bytes | None = field(default=None, repr=False)
    q: bytes = field(default=b"", repr=False)
    """Any-k mode: the holder's end of their quantum link key."""

    @property
    def ek(self):
        return self.dk.public_key() if self.dk else None


@dataclass
class VaultSession:
    """One vault: the sealed file, its policy, the holders and the audit log."""

    id: str
    filename: str
    sealed: Sealed | None
    key: bytes | None = field(default=None, repr=False)
    """K. A real server would forget it once the shares exist; the demo keeps it so step 3 can be re-run."""
    mode: str | None = None
    """'all' (N-of-N over GHZ/HBB) or 'threshold' (Shamir K-of-N over hybrid links)."""
    k: int | None = None
    holders: list[SimHolder] = field(default_factory=list)
    mask: bytes | None = field(default=None, repr=False)
    vault_dk: MLKEM768PrivateKey | None = field(default=None, repr=False)
    """The vault's own ML-KEM key pair, made by keygen; holders seal their shares back to its public key."""
    pending: dict[int, tuple[bytes, bytes]] = field(default_factory=dict, repr=False)
    """Any-k mode, until sealed: holder x → (the Shamir share y, the vault's end of the link key q)."""
    candidate: bytes | None = field(default=None, repr=False)
    """The key the last accepted reconstruction produced."""
    audit: list[dict] = field(default_factory=list)
    results: dict[str, Any] = field(default_factory=dict, repr=False)
    """What each step answered (create, distribute, keygen, seal, reconstruct), as JSON, so a reloaded page can
    show every step again without re-running it. Holds K, the shares and the link keys: stored encrypted."""
    created_at: datetime = field(default_factory=lambda: datetime.now(UTC))

    def log(self, event: str, **details) -> None:
        self.audit.append(
            {"time": datetime.now(UTC).strftime("%H:%M:%S"), "event": event, **details}
        )

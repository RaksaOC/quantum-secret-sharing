from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.common import Basis


class CreateOut(BaseModel):
    session_id: str
    sealed_size: int
    nonce_hex: str
    cipher_head_hex: str
    tag_hex: str
    key_hex: str
    """Shown for the demo so each step can be followed; a real vault would never return K."""


class HolderIn(BaseModel):
    id: str
    name: str


class DistributeRequest(BaseModel):
    holders: list[HolderIn] = Field(min_length=2, max_length=6)
    rule: Literal["all", "threshold"] = "all"
    k: int = 2
    eve: list[str] = Field([], description="ids of the holders whose lines Eve taps (none, one or several)")
    noise: Literal["none", "high"] = "none"
    p: float = Field(0.06, ge=0, le=0.15, description="Noisy channel: depolarising error on every gate")
    r: float = Field(0.03, ge=0, le=0.10, description="Noisy channel: readout error on every result")
    suppress: bool = Field(False, description="Error suppression: the Y basis as one gate instead of two")
    seed: int | None = Field(None, description="Seed the QRNG stream to repeat a run exactly")


class RoundOut(BaseModel):
    index: int
    parties: list[int]
    """Who took part, as holder numbers (0 = the vault). All of them for a GHZ round, [0, i] for a link round."""
    bases: list[Basis]
    bits: list[int]
    kept: bool
    check: bool
    parity: int | None
    broken: bool
    """Kept round whose XOR breaks the rule (the simulator can see this for key rounds too)."""
    error: bool | None
    """Only on check rounds: did the revealed results break the rule?"""


class LinkOut(BaseModel):
    q_hex: str
    """The vault's copy of the link key q: d ⊕ p over this link's key rounds (the holder's copy is their
    own results r). Shown for the demo, like K; a real vault would never return it."""
    accepted: bool
    delivered: bool
    """Both ends hold the same link key q, so the share sealed with it (step 5) will open."""


class MerminOut(BaseModel):
    S: float
    quantum: int
    classical: int


class ShareOut(BaseModel):
    holder_id: str
    x: int
    hex: str


class KemKeyOut(BaseModel):
    owner: str
    """A holder id, or "vault" for the vault's own key pair."""
    ek_bytes: int
    """Public (encapsulation) key size: 1,184 bytes for ML-KEM-768. The private key never leaves its owner."""
    ek_head_hex: str


class EnvelopeOut(BaseModel):

    holder_id: str
    ct_bytes: int
    """ML-KEM ciphertext, 1,088 bytes; the receiver turns it back into ss with their private key."""
    sealed_bytes: int
    """The share under AES-GCM with L = HKDF(ss): nonce + ciphertext + tag."""
    opened: bool


class KeygenOut(BaseModel):

    vault: KemKeyOut
    holders: list[KemKeyOut]


class SealOut(BaseModel):

    deliveries: list[EnvelopeOut]


class DistributeOut(BaseModel):
    rounds: list[RoundOut]
    aborted: bool
    reason: Literal["ok", "spy", "noise"]
    undelivered: bool = False
    """The test passed, but noise left wrong key bits, so the shares would not give back the key."""
    mermin: MerminOut | None
    links: list[LinkOut] | None
    shares: list[ShareOut] | None


class ReconstructRequest(BaseModel):
    present: list[str]


class SessionOut(BaseModel):

    session_id: str
    filename: str
    create: CreateOut
    distribute: "DistributeOut | None" = None
    keygen: KeygenOut | None = None
    seal: SealOut | None = None
    reconstruct: "ReconstructOut | None" = None


class ReconstructOut(BaseModel):
    ok: bool
    have: int
    need: int
    combined_hex: str
    envelopes: list[EnvelopeOut] = []
    """Each present holder's share, sealed to the vault's public key."""


SessionOut.model_rebuild()

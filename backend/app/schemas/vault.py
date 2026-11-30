from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.common import Basis


class EncryptResponse(BaseModel):
    session_id: str
    filename: str
    nonce_hex: str
    ciphertext_b64: str
    key_fingerprint: str
    """Short SHA-256 of K, so the UI can show the key without revealing it."""


class UnlockRequest(BaseModel):
    session_id: str
    present: list[str]
    """Names of the participants who showed up with their share."""


class UnlockResponse(BaseModel):
    success: bool
    combined_key_fingerprint: str
    plaintext_b64: str | None = None
    reason: str | None = None
    """e.g. 'authentication failed' when AES-GCM rejects a wrong key."""


class QrngInfo(BaseModel):
    jobs: int
    bits_used: int
    ms: float


class CreateResponse(BaseModel):
    session_id: str
    filename: str
    key_hex: str
    key_fingerprint: str
    nonce_hex: str
    cipher_head_hex: str
    tag_hex: str
    sealed_size: int
    qrng: QrngInfo


class HolderIn(BaseModel):
    id: str
    name: str = Field(min_length=1)


class DistributeRequest(BaseModel):
    holders: list[HolderIn] = Field(min_length=2, max_length=10)
    rule: Literal["all", "threshold"] = "all"
    k: int = 2
    eve: str | None = None
    noise: Literal["none", "low", "high"] = "none"


class RoundOut(BaseModel):
    index: int
    parties: list[int]
    """Who measured: 0 = dealer, i = holder i. A link round has two."""
    bases: list[Basis]
    bits: list[int]
    kept: bool
    check: bool
    parity: int
    broken: bool
    """Kept round whose results break the parity rule (check or key round)."""
    error: bool | None


class LinkOut(BaseModel):
    holder_id: str
    error_rate: float
    check_rounds: int
    accepted: bool
    delivered: bool
    """Both ends of the link measured the same key."""


class MerminOut(BaseModel):
    S: float
    quantum: int
    classical: int


class Mitigated(BaseModel):
    error_rate: float
    S: float


class ShareOut(BaseModel):
    holder_id: str
    x: int
    share_hex: str


class DistributeResponse(BaseModel):
    session_id: str
    n_qubits: int
    rounds: list[RoundOut]
    error_rate: float
    """All-N: e of the run. Any-k: e of the worst link."""
    threshold: float
    aborted: bool
    reason: Literal["ok", "spy", "noise"]
    mermin: MerminOut | None
    mitigated: Mitigated | None
    links: list[LinkOut]
    mask_hex: str | None
    shares: list[ShareOut] | None
    ms: float


class ReconstructRequest(BaseModel):
    present: list[str]


class ReconstructResponse(BaseModel):
    ok: bool
    combined_hex: str
    have: int
    need: int
    envelope_bytes: int

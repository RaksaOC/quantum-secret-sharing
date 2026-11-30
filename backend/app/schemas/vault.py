"""The vault flow the web app's six steps use: create → distribute → reconstruct → unlock."""

from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.common import Basis


class QrngInfo(BaseModel):
    jobs: int
    """Aer jobs run (16 qubits × 4,096 shots each)."""
    bits_used: int
    ms: float


class CreateResponse(BaseModel):
    session_id: str
    filename: str
    size: int
    sealed_size: int
    nonce_hex: str
    cipher_head_hex: str
    tag_hex: str
    key_hex: str
    """Shown for the demo so each step can be followed; a real vault would never return K."""
    key_fingerprint: str
    qrng: QrngInfo


class HolderIn(BaseModel):
    id: str
    name: str


class DistributeRequest(BaseModel):
    holders: list[HolderIn] = Field(min_length=2, max_length=6)
    rule: Literal["all", "threshold"] = "all"
    k: int = Field(2, ge=2)
    eve: str | None = Field(None, description="id of the holder whose line Eve taps")
    noise: Literal["none", "low", "high"] = "none"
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
    flipped: int | None
    """Holder number Eve was attacking when a broken round is hers; None for noise or no error."""
    error: bool | None
    """Only on check rounds: did the revealed results break the rule?"""


class LinkOut(BaseModel):
    holder_id: str
    error_rate: float
    check_rounds: int
    accepted: bool
    delivered: bool
    """The sealed share opened on the holder's side (needs identical link keys on both ends)."""


class MerminOut(BaseModel):
    S: float
    quantum: int
    classical: int


class Mitigated(BaseModel):
    e: float
    S: float | None


class ShareOut(BaseModel):
    holder_id: str
    x: int
    hex: str


class DistributeResponse(BaseModel):
    n_qubits: int
    rounds: list[RoundOut]
    kept: int
    checks: int
    errors: int
    error_rate: float
    threshold: float
    aborted: bool
    reason: Literal["ok", "spy", "noise"]
    mermin: MerminOut | None
    mitigated: Mitigated | None
    """Readout-mitigated e and S, for the record only: the decision uses the raw numbers."""
    links: list[LinkOut] | None
    shares: list[ShareOut] | None
    mask_hex: str | None
    noise: dict[str, float]
    qrng_jobs: int
    ms: float


class ReconstructRequest(BaseModel):
    present: list[str]


class ReconstructResponse(BaseModel):
    ok: bool
    have: int
    need: int
    combined_hex: str
    combined_fingerprint: str
    key_fingerprint: str
    envelope_bytes: int
    """Size of one share sealed to the vault with ML-KEM-768 + AES-GCM."""

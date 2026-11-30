"""The vault, end to end. This is Module 5's create_vault / request_access, split into the
web app's steps and wired to the quantum layer:

    create        QRNG → K (256 bits) → AES-256-GCM(PDF, aad = filename)
    distribute    all-N:  GHZ/HBB over N+1 qubits locks K into N shares (mask M = K ⊕ R)
                  any-k:  Shamir(K) → per holder: 2-qubit HBB link key Q + ML-KEM-768 → HKDF → sealed share
                  both:   check rounds → e and Mermin S → accept / abort (raw numbers decide)
    reconstruct   each present holder seals their share to the vault (ML-KEM) → XOR or Lagrange → candidate
    unlock        AES-GCM decrypt with the candidate: right key → the PDF, wrong key → InvalidTag
"""

import time
from functools import lru_cache

from cryptography.exceptions import InvalidTag

from app.core.config import get_settings
from app.core.errors import VaultStateError
from app.crypto import aes, shamir
from app.crypto.keys import fingerprint
from app.crypto.pqc import generate_keypair, open_share, seal_share
from app.crypto.xor_split import xor_bytes
from app.domain.models import SimHolder, VaultSession
from app.quantum.bases import expected_parity
from app.quantum.eve import InterceptResend
from app.quantum.hbb import HbbResult, run_protocol
from app.quantum.mermin import mermin_bounds, verdict
from app.quantum.mitigation import mitigate_mermin, mitigate_readout
from app.quantum.noise import NOISE_LEVELS, build_noise_model
from app.quantum.qrng import new_rng
from app.repositories.session_store import SessionStore
from app.schemas.vault import (
    CreateResponse,
    DistributeRequest,
    DistributeResponse,
    LinkOut,
    MerminOut,
    Mitigated,
    QrngInfo,
    ReconstructRequest,
    ReconstructResponse,
    RoundOut,
    ShareOut,
)


@lru_cache
def _server_dk():
    """The vault server's own ML-KEM-768 key pair, for shares sent back at access time."""
    raise NotImplementedError("services.vault_service._server_dk")


# ── step 2: create ────────────────────────────────────────────────────────────────────────
def create(store: SessionStore, filename: str, data: bytes) -> CreateResponse:
    raise NotImplementedError("services.vault_service.create")


# ── step 3: distribute ────────────────────────────────────────────────────────────────────
def _rounds_out(res: HbbResult, parties: list[int], eve_at: int) -> list[RoundOut]:
    """The protocol's rounds in the shape the round explorer shows."""
    raise NotImplementedError("services.vault_service._rounds_out")


def distribute(store: SessionStore, session_id: str, req: DistributeRequest) -> DistributeResponse:
    raise NotImplementedError("services.vault_service.distribute")


# ── step 5: reconstruct ───────────────────────────────────────────────────────────────────
def reconstruct(store: SessionStore, session_id: str, req: ReconstructRequest) -> ReconstructResponse:
    raise NotImplementedError("services.vault_service.reconstruct")


# ── step 6: unlock ────────────────────────────────────────────────────────────────────────
def unlock(store: SessionStore, session_id: str) -> tuple[str, bytes]:
    raise NotImplementedError("services.vault_service.unlock")


def audit(store: SessionStore, session_id: str) -> list[dict]:
    raise NotImplementedError("services.vault_service.audit")

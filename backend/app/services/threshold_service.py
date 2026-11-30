from app.crypto import shamir
from app.crypto.keys import fingerprint
from app.domain.models import SimHolder, VaultSession
from app.quantum.hbb import run_protocol
from app.quantum.qrng import new_rng
from app.repositories.session_store import SessionStore
from app.schemas.threshold import (
    ThresholdRecoverRequest,
    ThresholdRecoverResponse,
    ThresholdShare,
    ThresholdSplitRequest,
    ThresholdSplitResponse,
)


def split(req: ThresholdSplitRequest, store: SessionStore) -> ThresholdSplitResponse:
    """Shamir K-of-N (Module 5); each share's quantum link is a 2-party HBB run (Module 2) with its own error rate."""
    raise NotImplementedError("services.threshold_service.split")


def recover(req: ThresholdRecoverRequest, store: SessionStore) -> ThresholdRecoverResponse:
    raise NotImplementedError("services.threshold_service.recover")

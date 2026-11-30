from qiskit import qasm3

from app.core.config import get_settings
from app.quantum.eve import InterceptResend
from app.quantum.ghz import build_teaching_circuit
from app.quantum.hbb import run_protocol
from app.quantum.mermin import verdict
from app.quantum.noise import from_config
from app.quantum.simulator import get_simulator
from app.repositories.session_store import SessionStore
from app.schemas.distribution import (
    DistributionRequest,
    DistributionResponse,
    RoundRecord,
    TeachingRequest,
    TeachingResponse,
)


def run_teaching_mode(req: TeachingRequest) -> TeachingResponse:
    """One secret bit in the GHZ phase (Module 1): every shot's XOR should equal s."""
    raise NotImplementedError("services.distribution_service.run_teaching_mode")


def run_distribution(req: DistributionRequest, store: SessionStore) -> DistributionResponse:
    """A full HBB run (Module 2) with optional Eve (3) and noise (4). Stateless: the vault flow lives in vault_service."""
    raise NotImplementedError("services.distribution_service.run_distribution")

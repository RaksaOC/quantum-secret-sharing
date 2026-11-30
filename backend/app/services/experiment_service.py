import time

from app.core.config import get_settings
from app.quantum.eve import InterceptResend
from app.quantum.ghz import build_ghz
from app.quantum.hbb import run_rounds
from app.quantum.noise import build_noise_model
from app.quantum.qrng import new_rng
from app.quantum.sifting import error_rate, sift, split_check_rounds
from app.schemas.experiments import (
    ExperimentResponse,
    NoiseSweepRequest,
    ScalingRequest,
    SeriesPoint,
)


def _check_e(n_rounds: int, n: int, p: float, eve: bool, seed: int) -> float:
    raise NotImplementedError("services.experiment_service._check_e")


def noise_sweep(req: NoiseSweepRequest) -> ExperimentResponse:
    """Module 4: error rate for each depolarising level; the threshold line shows where it aborts."""
    raise NotImplementedError("services.experiment_service.noise_sweep")


def scaling(req: ScalingRequest) -> ExperimentResponse:
    """Module 6: qubits, depth, error rate and time per round as N grows."""
    raise NotImplementedError("services.experiment_service.scaling")

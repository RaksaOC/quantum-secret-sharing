"""The QRNG on its own (Modules 1 and 6): one Aer job of random bits and the three randomness tests."""

from fastapi import APIRouter

from app.quantum.qrng import byte_chi2_test, monobit_test, qrng_bits, runs_test

router = APIRouter()


@router.get("/sample")
def sample(seed: int | None = None) -> dict:
    raise NotImplementedError("api.routes.qrng.sample")

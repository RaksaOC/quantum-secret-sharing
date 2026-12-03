"""Is the API up, and which quantum and crypto libraries is it running?"""

from importlib.metadata import PackageNotFoundError, version

from fastapi import APIRouter, Request

from app.schemas.common import HealthOut
from app.schemas.envelope import ApiResponse, success

router = APIRouter()


def _version(package: str) -> str | None:
    try:
        return version(package)
    except PackageNotFoundError:
        return None


@router.get("/health", response_model=ApiResponse[HealthOut])
def health(request: Request) -> ApiResponse[HealthOut]:
    data = HealthOut(qiskit=_version("qiskit"), qiskit_aer=_version("qiskit-aer"), cryptography=_version("cryptography"))
    return success(request.url.path, data)

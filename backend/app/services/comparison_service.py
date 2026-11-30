from app.quantum.eve import InterceptResend
from app.quantum.hbb import run_protocol
from app.quantum.mermin import verdict
from app.schemas.comparison import ComparisonRequest, ComparisonResponse, SchemeOutcome


def compare(req: ComparisonRequest) -> ComparisonResponse:
    """Module 6: the same hand-out three ways with Eve on the line.

    xor / shamir: Eve copies the share bytes in transit; nothing changes, so nobody notices.
    quantum:      measuring the qubits disturbs them; e ≈ 25% → abort, Eve gets nothing.
    """
    raise NotImplementedError("services.comparison_service.compare")

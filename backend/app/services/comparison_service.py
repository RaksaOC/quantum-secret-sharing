from app.quantum.eve import InterceptResend
from app.quantum.hbb import run_protocol
from app.quantum.mermin import verdict
from app.schemas.comparison import ComparisonRequest, ComparisonResponse, SchemeOutcome


def compare(req: ComparisonRequest) -> ComparisonResponse:
    """The same split three ways: copying classical shares leaves no trace, measuring qubits does."""
    outcomes = [
        SchemeOutcome(scheme=scheme, eve_got_share=req.eve, detected=False)
        for scheme in ("xor", "shamir")
    ]
    res = run_protocol(
        req.n_participants,
        attack=InterceptResend() if req.eve else None,
        n_rounds=req.rounds,
        seed=7,
    )
    detected = not verdict(res)["accept"]
    outcomes.append(
        SchemeOutcome(
            scheme="quantum",
            eve_got_share=req.eve and not detected,
            detected=detected,
            error_rate=res.error_rate,
        )
    )
    return ComparisonResponse(outcomes=outcomes)

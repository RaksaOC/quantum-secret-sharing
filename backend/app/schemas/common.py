from enum import StrEnum

from pydantic import BaseModel


class Basis(StrEnum):
    """Measurement basis each person picks at random per round (HBB)."""

    X = "X"
    Y = "Y"


class HealthOut(BaseModel):
    """Library versions; the envelope's status says the API is up."""

    qiskit: str | None
    qiskit_aer: str | None
    cryptography: str | None

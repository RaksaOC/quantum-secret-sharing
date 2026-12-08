from enum import StrEnum

from pydantic import BaseModel


class Basis(StrEnum):

    X = "X"
    Y = "Y"


class HealthOut(BaseModel):

    qiskit: str | None
    qiskit_aer: str | None
    cryptography: str | None

"""The envelope every JSON response comes in: what happened, where, and the payload.

    {"status": 200, "code": "ok", "path": "/api/vault/create", "data": {...}, "message": null}
    {"status": 409, "code": "conflict", "path": "/api/vault/ab12/unlock", "data": null,
     "message": "Reconstruct the key successfully before unlocking"}
"""

from typing import Literal

from pydantic import BaseModel

Code = Literal["ok", "invalid", "not_found", "conflict", "server"]
"""What kind of outcome, for the client to branch on (the frontend maps these to its error kinds)."""


class ApiResponse[T](BaseModel):
    status: int
    """The HTTP status code, repeated in the body."""
    code: Code
    path: str
    """The request path that produced this response."""
    data: T | None = None
    """The payload on success; null on an error."""
    message: str | None = None
    """Why it failed; null on success."""


def success[T](path: str, data: T) -> ApiResponse[T]:
    return ApiResponse[T](status=200, code="ok", path=path, data=data)

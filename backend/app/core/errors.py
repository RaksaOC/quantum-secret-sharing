"""Shared error handling: every error becomes the same envelope as a success (see schemas/envelope.py)."""

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from app.schemas.envelope import ApiResponse, Code


class VaultStateError(Exception):
    """The request doesn't fit the vault's current state (e.g. unlock before reconstruct)."""


class SessionNotFound(Exception):
    def __init__(self, session_id: str) -> None:
        super().__init__(f"no vault session with id {session_id!r}")
        self.session_id = session_id


_CODES: dict[int, Code] = {404: "not_found", 405: "invalid", 409: "conflict", 413: "invalid", 422: "invalid"}


def error_response(request: Request, status: int, message: str) -> JSONResponse:
    code = _CODES.get(status, "server" if status >= 500 else "invalid")
    body = ApiResponse[None](status=status, code=code, path=request.url.path, message=message)
    return JSONResponse(status_code=status, content=body.model_dump())


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(VaultStateError)
    async def state(request: Request, exc: VaultStateError) -> JSONResponse:
        return error_response(request, 409, str(exc))

    @app.exception_handler(SessionNotFound)
    async def missing(request: Request, exc: SessionNotFound) -> JSONResponse:
        return error_response(request, 404, str(exc))

    @app.exception_handler(RequestValidationError)
    async def invalid(request: Request, exc: RequestValidationError) -> JSONResponse:
        fields = (
            f"{'.'.join(str(p) for p in e['loc'] if p != 'body')}: {e['msg']}" for e in exc.errors()
        )
        return error_response(request, 422, "; ".join(fields))

    @app.exception_handler(HTTPException)
    async def http(request: Request, exc: HTTPException) -> JSONResponse:
        return error_response(request, exc.status_code, str(exc.detail))

    @app.exception_handler(Exception)
    async def crash(request: Request, exc: Exception) -> JSONResponse:
        return error_response(request, 500, "The vault hit an unexpected error")

"""The vault's steps: create (QRNG + AES), distribute (quantum), keygen + seal (ML-KEM), reconstruct (XOR/Shamir), unlock (AES).
The session: read it back after a reload, or delete it to start over.

Each JSON route answers with the envelope in schemas/envelope.py; unlock answers with the PDF itself.
"""

from typing import Annotated
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile
from fastapi.responses import Response

from app.api.deps import get_session_store
from app.core.config import get_settings
from app.repositories.session_store import SessionStore
from app.schemas.envelope import ApiResponse, success
from app.schemas.vault import (
    CreateOut,
    DistributeOut,
    DistributeRequest,
    KeygenOut,
    ReconstructOut,
    ReconstructRequest,
    SealOut,
    SessionOut,
)
from app.services import vault_service

router = APIRouter()
Store = Annotated[SessionStore, Depends(get_session_store)]


@router.post("/create", response_model=ApiResponse[CreateOut])
def create(request: Request, store: Store, file: Annotated[UploadFile, File()]) -> ApiResponse[CreateOut]:
    """Step 2: K from the QRNG, then AES-256-GCM over the uploaded file. Starts the session."""
    limit = get_settings().max_upload_mb * 1024 * 1024
    data = file.file.read(limit + 1)
    if len(data) > limit:
        raise HTTPException(413, f"The file is over {get_settings().max_upload_mb} MB")
    return success(request.url.path, vault_service.create(store, file.filename or "upload.pdf", data))


@router.get("/{session_id}", response_model=ApiResponse[SessionOut])
def session(request: Request, session_id: str, store: Store) -> ApiResponse[SessionOut]:
    """The session so far: what each step answered, for a page that reloads mid-way."""
    return success(request.url.path, vault_service.snapshot(store, session_id))


@router.delete("/{session_id}", response_model=ApiResponse[None])
def delete(request: Request, session_id: str, store: Store) -> ApiResponse[None]:
    """Start over: delete the vault, its holders and its log."""
    vault_service.delete(store, session_id)
    return success(request.url.path, None)


@router.post("/{session_id}/distribute", response_model=ApiResponse[DistributeOut])
def distribute(request: Request, session_id: str, body: DistributeRequest, store: Store) -> ApiResponse[DistributeOut]:
    """Step 3: GHZ/HBB (all N) or Shamir over hybrid ML-KEM + quantum links (any k), with check rounds."""
    return success(request.url.path, vault_service.distribute(store, session_id, body))


@router.post("/{session_id}/keygen", response_model=ApiResponse[KeygenOut])
def keygen(request: Request, session_id: str, store: Store) -> ApiResponse[KeygenOut]:
    """Step 5.1: fresh ML-KEM-768 key pairs for the vault and each holder."""
    return success(request.url.path, vault_service.keygen(store, session_id))


@router.post("/{session_id}/seal", response_model=ApiResponse[SealOut])
def seal(request: Request, session_id: str, store: Store) -> ApiResponse[SealOut]:
    """Step 5.3 (any-k): seal each Shamir share to its holder with ML-KEM + the quantum link key."""
    return success(request.url.path, vault_service.seal(store, session_id))


@router.post("/{session_id}/reconstruct", response_model=ApiResponse[ReconstructOut])
def reconstruct(request: Request, session_id: str, body: ReconstructRequest, store: Store) -> ApiResponse[ReconstructOut]:
    """Step 5: the present holders send their shares back sealed with ML-KEM; XOR or Shamir rebuilds a key."""
    return success(request.url.path, vault_service.reconstruct(store, session_id, body))


@router.post("/{session_id}/unlock")
def unlock(session_id: str, store: Store) -> Response:
    """Step 6: AES-GCM decrypt with the rebuilt key. Returns the original file bytes (errors still come in the envelope)."""
    filename, data = vault_service.unlock(store, session_id)
    return Response(
        data,
        media_type="application/pdf",
        headers={"Content-Disposition": f"inline; filename*=UTF-8''{quote(filename, safe='')}"},
    )


@router.get("/{session_id}/audit", response_model=ApiResponse[list[dict]])
def audit(request: Request, session_id: str, store: Store) -> ApiResponse[list[dict]]:
    """Every creation, distribution, refusal and opening, in order. Never the key."""
    return success(request.url.path, vault_service.audit(store, session_id))

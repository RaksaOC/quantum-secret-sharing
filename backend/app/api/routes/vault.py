"""The vault's six steps: create (QRNG + AES), distribute (quantum), reconstruct (ML-KEM + XOR/Shamir), unlock (AES)."""

from typing import Annotated
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, UploadFile
from fastapi.responses import Response

from app.api.deps import get_session_store
from app.repositories.session_store import SessionStore
from app.schemas.vault import (
    CreateResponse,
    DistributeRequest,
    DistributeResponse,
    ReconstructRequest,
    ReconstructResponse,
)
from app.services import vault_service

router = APIRouter()
Store = Annotated[SessionStore, Depends(get_session_store)]


@router.post("/create", response_model=CreateResponse)
def create(store: Store, file: Annotated[UploadFile, File()]) -> CreateResponse:
    """Step 2: K from the QRNG, then AES-256-GCM over the uploaded file."""
    return vault_service.create(store, file.filename or "upload.pdf", file.file.read())


@router.post("/{session_id}/distribute", response_model=DistributeResponse)
def distribute(session_id: str, body: DistributeRequest, store: Store) -> DistributeResponse:
    """Step 3: GHZ/HBB (all N) or Shamir over hybrid ML-KEM + quantum links (any k), with check rounds."""
    return vault_service.distribute(store, session_id, body)


@router.post("/{session_id}/reconstruct", response_model=ReconstructResponse)
def reconstruct(session_id: str, body: ReconstructRequest, store: Store) -> ReconstructResponse:
    """Step 5: the present holders send their shares back sealed with ML-KEM; XOR or Shamir rebuilds a key."""
    return vault_service.reconstruct(store, session_id, body)


@router.post("/{session_id}/unlock")
def unlock(session_id: str, store: Store) -> Response:
    """Step 6: AES-GCM decrypt with the rebuilt key. Returns the original file bytes."""
    filename, data = vault_service.unlock(store, session_id)
    return Response(
        data,
        media_type="application/pdf",
        headers={"Content-Disposition": f"inline; filename*=UTF-8''{quote(filename, safe='')}"},
    )


@router.get("/{session_id}/audit")
def audit(session_id: str, store: Store) -> list[dict]:
    return vault_service.audit(store, session_id)

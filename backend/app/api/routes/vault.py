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
    limit = get_settings().max_upload_mb * 1024 * 1024
    data = file.file.read(limit + 1)
    if len(data) > limit:
        raise HTTPException(413, f"The file is over {get_settings().max_upload_mb} MB")
    return success(request.url.path, vault_service.create(store, file.filename or "upload.pdf", data))


@router.get("/{session_id}", response_model=ApiResponse[SessionOut])
def session(request: Request, session_id: str, store: Store) -> ApiResponse[SessionOut]:
    return success(request.url.path, vault_service.snapshot(store, session_id))


@router.delete("/{session_id}", response_model=ApiResponse[None])
def delete(request: Request, session_id: str, store: Store) -> ApiResponse[None]:
    vault_service.delete(store, session_id)
    return success(request.url.path, None)


@router.post("/{session_id}/distribute", response_model=ApiResponse[DistributeOut])
def distribute(request: Request, session_id: str, body: DistributeRequest, store: Store) -> ApiResponse[DistributeOut]:
    return success(request.url.path, vault_service.distribute(store, session_id, body))


@router.post("/{session_id}/keygen", response_model=ApiResponse[KeygenOut])
def keygen(request: Request, session_id: str, store: Store) -> ApiResponse[KeygenOut]:
    return success(request.url.path, vault_service.keygen(store, session_id))


@router.post("/{session_id}/seal", response_model=ApiResponse[SealOut])
def seal(request: Request, session_id: str, store: Store) -> ApiResponse[SealOut]:
    return success(request.url.path, vault_service.seal(store, session_id))


@router.post("/{session_id}/reconstruct", response_model=ApiResponse[ReconstructOut])
def reconstruct(request: Request, session_id: str, body: ReconstructRequest, store: Store) -> ApiResponse[ReconstructOut]:
    return success(request.url.path, vault_service.reconstruct(store, session_id, body))


@router.post("/{session_id}/unlock")
def unlock(session_id: str, store: Store) -> Response:
    filename, data = vault_service.unlock(store, session_id)
    return Response(
        data,
        media_type="application/pdf",
        headers={"Content-Disposition": f"inline; filename*=UTF-8''{quote(filename, safe='')}"},
    )


@router.get("/{session_id}/audit", response_model=ApiResponse[list[dict]])
def audit(request: Request, session_id: str, store: Store) -> ApiResponse[list[dict]]:
    return success(request.url.path, vault_service.audit(store, session_id))

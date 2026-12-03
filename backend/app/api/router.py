"""Collects every route module under one /api router.

health   status of the API and its library versions
vault    the vault steps: create, distribute, keygen, seal, reconstruct, unlock, audit
"""

from fastapi import APIRouter

from app.api.routes import health, vault

api_router = APIRouter()
api_router.include_router(health.router, tags=["health"])
api_router.include_router(vault.router, prefix="/vault", tags=["vault"])

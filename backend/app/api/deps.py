"""FastAPI dependencies shared by the route modules."""

from functools import lru_cache

from app.core.config import get_settings
from app.repositories.session_store import InMemorySessionStore, SessionStore


@lru_cache
def get_session_store() -> SessionStore:
    """Postgres when QSS_DATABASE_URL is set (sessions survive restarts), otherwise memory."""
    settings = get_settings()
    if not settings.database_url:
        return InMemorySessionStore()
    if not settings.data_key:
        raise RuntimeError("QSS_DATABASE_URL is set but QSS_DATA_KEY is not: the database's secrets need a key")
    from app.repositories.postgres import PostgresSessionStore

    return PostgresSessionStore(settings.database_url, settings.data_key)

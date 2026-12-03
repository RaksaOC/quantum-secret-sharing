"""The Postgres adapter for the session store: tables, at-rest encryption, and the store itself."""

from app.repositories.postgres.store import PostgresSessionStore

__all__ = ["PostgresSessionStore"]

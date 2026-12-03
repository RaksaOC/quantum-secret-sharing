"""Where vault sessions live between requests: the port, and the in-memory adapter.

The Postgres adapter is in repositories/postgres. Services use only this interface:

    add(session)              store a new session
    get(id)                   read it (no lock)
    with edit(id) as session  read it locked; the changes are saved when the block ends without an error
    delete(id)                forget it (no error if it is already gone)
"""

import threading
from collections.abc import Iterator
from contextlib import AbstractContextManager, contextmanager
from typing import Protocol

from app.core.errors import SessionNotFound
from app.domain.models import VaultSession


class SessionStore(Protocol):
    def add(self, session: VaultSession) -> None: ...
    def get(self, session_id: str) -> VaultSession: ...
    def edit(self, session_id: str) -> AbstractContextManager[VaultSession]: ...
    def delete(self, session_id: str) -> None: ...


class InMemorySessionStore:
    """For tests and quick demos without a database. Lost on restart."""

    def __init__(self) -> None:
        self._items: dict[str, VaultSession] = {}
        self._locks: dict[str, threading.Lock] = {}
        self._lock = threading.Lock()

    def add(self, session: VaultSession) -> None:
        with self._lock:
            if session.id in self._items:
                raise ValueError(f"session {session.id!r} already exists")
            self._items[session.id] = session
            self._locks[session.id] = threading.Lock()

    def get(self, session_id: str) -> VaultSession:
        with self._lock:
            try:
                return self._items[session_id]
            except KeyError:
                raise SessionNotFound(session_id) from None

    @contextmanager
    def edit(self, session_id: str) -> Iterator[VaultSession]:
        session = self.get(session_id)
        with self._locks[session_id]:
            yield session

    def delete(self, session_id: str) -> None:
        with self._lock:
            self._items.pop(session_id, None)
            self._locks.pop(session_id, None)

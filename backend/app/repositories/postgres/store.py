"""Sessions in Postgres. `edit` locks the vault's row (SELECT … FOR UPDATE) for the whole request, so two
requests on one vault run one after the other, as the in-memory lock did; an error rolls everything back."""

from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, datetime

from sqlalchemy import create_engine, delete, select
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session

from app.core.errors import SessionNotFound
from app.crypto import aes
from app.domain.models import VaultSession
from app.repositories.postgres import codec
from app.repositories.postgres.tables import AuditRow, HolderRow, VaultRow


class PostgresSessionStore:
    def __init__(self, database_url: str | Engine, data_key: str) -> None:
        self.engine = create_engine(database_url, pool_pre_ping=True) if isinstance(database_url, str) else database_url
        self._at_rest = codec.AtRest(data_key)

    # ── reading ──────────────────────────────────────────────────────────────────────────
    def _load(self, db: Session, row: VaultRow) -> VaultSession:
        sealed = None
        if row.sealed_nonce is not None and row.sealed_ciphertext is not None:
            sealed = aes.Sealed(row.sealed_nonce, row.sealed_ciphertext)
        session = VaultSession(row.id, row.filename, sealed, mode=row.mode, k=row.k, created_at=row.created_at)
        codec.apply_vault_secrets(session, self._at_rest.open(row.secrets, codec.vault_ad(row.id)))
        holders = db.scalars(select(HolderRow).where(HolderRow.vault_id == row.id).order_by(HolderRow.x))
        session.holders = [
            codec.holder_from(h.holder_id, h.name, h.x, self._at_rest.open(h.secrets, codec.holder_ad(row.id, h.x)))
            for h in holders
        ]
        events = db.scalars(select(AuditRow.entry).where(AuditRow.vault_id == row.id).order_by(AuditRow.id))
        session.audit = list(events)
        return session

    def get(self, session_id: str) -> VaultSession:
        with Session(self.engine) as db:
            row = db.get(VaultRow, session_id)
            if row is None:
                raise SessionNotFound(session_id)
            return self._load(db, row)

    # ── writing ──────────────────────────────────────────────────────────────────────────
    def _write(self, db: Session, row: VaultRow, session: VaultSession, logged: int) -> None:
        row.filename = session.filename
        row.mode, row.k = session.mode, session.k
        row.sealed_nonce = session.sealed.nonce if session.sealed else None
        row.sealed_ciphertext = session.sealed.ciphertext if session.sealed else None
        row.secrets = self._at_rest.seal(codec.vault_secrets(session), codec.vault_ad(session.id))
        row.updated_at = datetime.now(UTC)
        db.execute(delete(HolderRow).where(HolderRow.vault_id == session.id))
        db.add_all(
            HolderRow(
                vault_id=session.id,
                x=h.x,
                holder_id=h.id,
                name=h.name,
                secrets=self._at_rest.seal(codec.holder_secrets(h), codec.holder_ad(session.id, h.x)),
            )
            for h in session.holders
        )
        now = datetime.now(UTC)
        db.add_all(AuditRow(vault_id=session.id, at=now, entry=entry) for entry in session.audit[logged:])

    def add(self, session: VaultSession) -> None:
        with Session(self.engine) as db, db.begin():
            row = VaultRow(id=session.id, created_at=session.created_at)
            db.add(row)
            self._write(db, row, session, 0)

    @contextmanager
    def edit(self, session_id: str) -> Iterator[VaultSession]:
        with Session(self.engine) as db, db.begin():
            row = db.get(VaultRow, session_id, with_for_update=True)
            if row is None:
                raise SessionNotFound(session_id)
            session = self._load(db, row)
            logged = len(session.audit)
            yield session
            self._write(db, row, session, logged)

    def delete(self, session_id: str) -> None:
        with Session(self.engine) as db, db.begin():
            db.execute(delete(VaultRow).where(VaultRow.id == session_id))

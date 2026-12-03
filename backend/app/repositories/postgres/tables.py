"""The database tables. Secrets never sit in a plain column: each `secrets` column is AES-256-GCM
under the server's data key (see codec.py). The encrypted PDF is stored as AES-GCM already gave it.

    vaults         one row per session: file, rule, the sealed PDF, and the vault's secrets
    holders        one row per participant: name, x, and their secrets (key seed, share, link key)
    audit_events   what happened, in order; never a key or a share
"""

from datetime import datetime
from typing import Any

from sqlalchemy import (
    BigInteger,
    DateTime,
    ForeignKey,
    Identity,
    Integer,
    LargeBinary,
    String,
    Text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class VaultRow(Base):
    __tablename__ = "vaults"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    filename: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    mode: Mapped[str | None] = mapped_column(String(16))
    """'all' or 'threshold', once a distribution was accepted."""
    k: Mapped[int | None] = mapped_column(Integer)
    sealed_nonce: Mapped[bytes | None] = mapped_column(LargeBinary)
    sealed_ciphertext: Mapped[bytes | None] = mapped_column(LargeBinary)
    """The PDF under AES-256-GCM with K (ciphertext ‖ tag)."""
    secrets: Mapped[bytes] = mapped_column(LargeBinary)
    """Encrypted: K, the mask M, the vault's ML-KEM seed, pending shares and link keys, the rebuilt key, step results."""


class HolderRow(Base):
    __tablename__ = "holders"

    vault_id: Mapped[str] = mapped_column(ForeignKey("vaults.id", ondelete="CASCADE"), primary_key=True)
    x: Mapped[int] = mapped_column(Integer, primary_key=True)
    """The holder's number, 1 to n (also the Shamir x)."""
    holder_id: Mapped[str] = mapped_column(String(64))
    name: Mapped[str] = mapped_column(Text)
    secrets: Mapped[bytes] = mapped_column(LargeBinary)
    """Encrypted: the holder's ML-KEM seed, share and link key. Simulated here; on a real device in practice."""


class AuditRow(Base):
    __tablename__ = "audit_events"

    id: Mapped[int] = mapped_column(BigInteger, Identity(), primary_key=True)
    vault_id: Mapped[str] = mapped_column(ForeignKey("vaults.id", ondelete="CASCADE"), index=True)
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    entry: Mapped[dict[str, Any]] = mapped_column(JSONB)

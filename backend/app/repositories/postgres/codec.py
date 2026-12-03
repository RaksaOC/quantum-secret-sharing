"""Domain objects ↔ rows. Every secret goes through `AtRest`, AES-256-GCM under the server's data key, with the
row it belongs to as associated data, so an encrypted value copied into another row will not open."""

import base64
import binascii
import json
from typing import Any

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.asymmetric.mlkem import MLKEM768PrivateKey

from app.crypto import aes
from app.domain.models import SimHolder, VaultSession

NONCE = 12


class AtRest:
    """Seals and opens the bytes the database keeps."""

    def __init__(self, data_key: str) -> None:
        try:
            key = base64.b64decode(data_key, validate=True)
        except binascii.Error as exc:
            raise ValueError("QSS_DATA_KEY must be base64") from exc
        if len(key) != 32:
            raise ValueError(f"QSS_DATA_KEY must be 32 bytes, got {len(key)}")
        self._key = key

    def seal(self, value: dict[str, Any], where: str) -> bytes:
        sealed = aes.encrypt(self._key, json.dumps(value, separators=(",", ":")).encode(), where.encode())
        return sealed.nonce + sealed.ciphertext

    def open(self, blob: bytes, where: str) -> dict[str, Any]:
        try:
            plain = aes.decrypt(self._key, aes.Sealed(blob[:NONCE], blob[NONCE:]), where.encode())
        except InvalidTag as exc:
            raise ValueError(f"stored secrets for {where} did not open: wrong QSS_DATA_KEY?") from exc
        return json.loads(plain)


def vault_ad(vault_id: str) -> str:
    return f"vault:{vault_id}"


def holder_ad(vault_id: str, x: int) -> str:
    return f"holder:{vault_id}:{x}"


def _hex(b: bytes | None) -> str | None:
    return None if b is None else b.hex()


def _bytes(h: str | None) -> bytes | None:
    return None if h is None else bytes.fromhex(h)


def _seed(dk: MLKEM768PrivateKey | None) -> str | None:
    """An ML-KEM private key is kept as its 64-byte seed; from_seed_bytes rebuilds the same key pair."""
    return None if dk is None else dk.private_bytes_raw().hex()


def _key(seed: str | None) -> MLKEM768PrivateKey | None:
    return None if seed is None else MLKEM768PrivateKey.from_seed_bytes(bytes.fromhex(seed))


def vault_secrets(session: VaultSession) -> dict[str, Any]:
    return {
        "key": _hex(session.key),
        "mask": _hex(session.mask),
        "vault_dk": _seed(session.vault_dk),
        "candidate": _hex(session.candidate),
        "pending": {str(x): [y.hex(), q.hex()] for x, (y, q) in session.pending.items()},
        "results": session.results,
    }


def holder_secrets(holder: SimHolder) -> dict[str, Any]:
    return {"dk": _seed(holder.dk), "share": _hex(holder.share), "q": holder.q.hex()}


def apply_vault_secrets(session: VaultSession, s: dict[str, Any]) -> None:
    session.key = _bytes(s["key"])
    session.mask = _bytes(s["mask"])
    session.vault_dk = _key(s["vault_dk"])
    session.candidate = _bytes(s["candidate"])
    session.pending = {int(x): (bytes.fromhex(y), bytes.fromhex(q)) for x, (y, q) in s["pending"].items()}
    session.results = s["results"]


def holder_from(holder_id: str, name: str, x: int, s: dict[str, Any]) -> SimHolder:
    return SimHolder(holder_id, name, x, dk=_key(s["dk"]), share=_bytes(s["share"]), q=bytes.fromhex(s["q"]))

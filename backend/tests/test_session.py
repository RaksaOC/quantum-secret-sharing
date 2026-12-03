"""The session: read back after a reload, deleted to start over, and stored without plain secrets."""

import base64

import pytest
from sqlalchemy import select, update

from app.api.deps import get_session_store
from app.api.routes import vault as vault_routes
from app.core.config import Settings
from app.repositories.postgres import PostgresSessionStore
from app.repositories.postgres.tables import AuditRow, HolderRow, VaultRow
from tests.conftest import DATA_KEY, data

PDF = b"%PDF-1.7\nsession test"
HOLDERS = [{"id": f"h{i}", "name": f"Holder {i}"} for i in range(1, 4)]


@pytest.fixture
def vault(client, store):
    client.app.dependency_overrides[get_session_store] = lambda: store
    created = data(client.post("/api/vault/create", files={"file": ("plan.pdf", PDF)}))
    return store, created, f"/api/vault/{created['session_id']}"


def test_ids_are_128_bits(vault):
    _, created, _ = vault
    assert len(created["session_id"]) == 32 and int(created["session_id"], 16) >= 0


def test_snapshot_gives_back_every_step_and_drops_undone_ones(client, vault):
    _, created, url = vault
    snap = data(client.get(url))
    assert snap["session_id"] == created["session_id"] and snap["filename"] == "plan.pdf"
    assert snap["create"] == created and snap["distribute"] is None

    dist = data(client.post(f"{url}/distribute", json={"holders": HOLDERS, "rule": "threshold", "k": 2}))
    keys = data(client.post(f"{url}/keygen"))
    sealed = data(client.post(f"{url}/seal"))
    rebuilt = data(client.post(f"{url}/reconstruct", json={"present": ["h1", "h3"]}))
    snap = data(client.get(url))
    assert (snap["distribute"], snap["keygen"], snap["seal"], snap["reconstruct"]) == (dist, keys, sealed, rebuilt)

    # new key pairs undo the sealing and the reconstruction that used the old ones
    data(client.post(f"{url}/keygen"))
    snap = data(client.get(url))
    assert snap["keygen"] is not None and snap["seal"] is None and snap["reconstruct"] is None

    # a new distribution undoes everything after it
    data(client.post(f"{url}/distribute", json={"holders": HOLDERS, "rule": "all", "k": 3}))
    snap = data(client.get(url))
    assert snap["distribute"] is not None and snap["keygen"] is None


def test_start_over_deletes_the_vault(client, vault):
    _, _, url = vault
    assert data(client.delete(url)) is None
    gone = client.get(url)
    assert gone.status_code == 404 and gone.json()["code"] == "not_found"
    assert client.delete(url).status_code == 200  # already gone: still fine


def test_upload_cap(client, store, monkeypatch):
    client.app.dependency_overrides[get_session_store] = lambda: store
    monkeypatch.setattr(vault_routes, "get_settings", lambda: Settings(max_upload_mb=0))
    response = client.post("/api/vault/create", files={"file": ("big.pdf", PDF)})
    assert response.status_code == 413 and response.json()["code"] == "invalid"


# ── Postgres only ─────────────────────────────────────────────────────────────────────────
@pytest.fixture
def pg_vault(client, pg_engine):
    store = PostgresSessionStore(pg_engine, DATA_KEY)
    client.app.dependency_overrides[get_session_store] = lambda: store
    created = data(client.post("/api/vault/create", files={"file": ("plan.pdf", PDF)}))
    url = f"/api/vault/{created['session_id']}"
    dist = data(client.post(f"{url}/distribute", json={"holders": HOLDERS, "rule": "threshold", "k": 2}))
    data(client.post(f"{url}/keygen"))
    data(client.post(f"{url}/seal"))
    data(client.post(f"{url}/reconstruct", json={"present": ["h1", "h2"]}))
    return store, created, dist, url


def test_no_secret_is_stored_in_the_clear(pg_vault):
    store, created, dist, _ = pg_vault
    secrets = [bytes.fromhex(created["key_hex"])]
    secrets += [bytes.fromhex(s["hex"]) for s in dist["shares"]]
    secrets += [bytes.fromhex(link["q_hex"]) for link in dist["links"]]
    session = store.get(created["session_id"])
    secrets += [session.vault_dk.private_bytes_raw()] + [h.dk.private_bytes_raw() for h in session.holders]
    with store.engine.connect() as db:
        stored = [bytes(v) for v in db.scalars(select(VaultRow.secrets))]
        stored += [bytes(v) for v in db.scalars(select(HolderRow.secrets))]
        stored += [str(v).encode() for v in db.scalars(select(AuditRow.entry))]
    for secret in secrets:
        for blob in stored:
            assert secret not in blob and secret.hex().encode() not in blob


def test_keys_and_shares_survive_a_round_trip(client, pg_vault):
    store, created, _, url = pg_vault
    session = store.get(created["session_id"])
    keys = data(client.get(url))["keygen"]
    assert session.vault_dk.public_key().public_bytes_raw()[:16].hex() == keys["vault"]["ek_head_hex"]
    assert client.post(f"{url}/unlock").content == PDF


def test_secrets_are_bound_to_their_row(client, pg_vault, pg_engine):
    store, created, _, _ = pg_vault
    other = data(client.post("/api/vault/create", files={"file": ("other.pdf", PDF)}))["session_id"]
    with pg_engine.begin() as db:
        moved = db.scalar(select(VaultRow.secrets).where(VaultRow.id == created["session_id"]))
        db.execute(update(VaultRow).where(VaultRow.id == other).values(secrets=moved))
    with pytest.raises(ValueError, match="did not open"):
        store.get(other)


def test_a_wrong_data_key_opens_nothing(pg_vault, pg_engine):
    _, created, _, _ = pg_vault
    wrong = PostgresSessionStore(pg_engine, base64.b64encode(bytes(32)).decode())
    with pytest.raises(ValueError, match="wrong QSS_DATA_KEY"):
        wrong.get(created["session_id"])

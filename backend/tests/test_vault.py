from itertools import combinations

import pytest

from app.api.deps import get_session_store
from app.repositories.session_store import InMemorySessionStore
from app.services import vault_service

PDF = b"%PDF-1.7\n\x00\xff"
HOLDERS = [{"id": f"h{i}", "name": f"Holder {i}"} for i in range(1, 6)]


@pytest.fixture
def vault(client):
    store = InMemorySessionStore()
    client.app.dependency_overrides[get_session_store] = lambda: store
    response = client.post("/api/vault/create", files={"file": ("résumé.pdf", PDF)})
    assert response.status_code == 200
    created = response.json()
    return store, created, f"/api/vault/{created['session_id']}"


def test_all_holders_reconstruct_and_unlock(client, vault):
    store, created, url = vault
    assert created["qrng"]["bits_used"] == 288
    assert created["sealed_size"] == len(PDF) + 28
    assert client.post(f"{url}/unlock").status_code == 409

    distribution = client.post(
        f"{url}/distribute", json={"holders": HOLDERS[:3], "seed": 42}
    ).json()
    assert not distribution["aborted"]
    assert distribution["mermin"] == {"S": 8, "quantum": 8, "classical": 4}
    assert distribution["mask_hex"] == store.get(created["session_id"]).mask.hex()

    refused = client.post(
        f"{url}/reconstruct", json={"present": ["h1", "h1", "h2", "unknown"]}
    ).json()
    assert refused["have"] == 2 and not refused["ok"]
    present = {"present": ["h1", "h2", "h3"]}
    recovered = client.post(f"{url}/reconstruct", json=present).json()
    assert recovered["ok"] and recovered["combined_hex"] == created["key_hex"]
    assert recovered["envelope_bytes"] == 1148
    response = client.post(f"{url}/unlock")
    assert response.content == PDF
    assert response.headers["content-type"] == "application/pdf"
    assert (
        response.headers["content-disposition"] == "inline; filename*=UTF-8''r%C3%A9sum%C3%A9.pdf"
    )

    session = store.get(created["session_id"])
    session.filename = "tampered.pdf"
    tampered = client.post(f"{url}/reconstruct", json=present).json()
    assert not tampered["ok"] and tampered["have"] == tampered["need"]
    session.filename = created["filename"]
    assert client.post(f"{url}/unlock").status_code == 409
    events = client.get(f"{url}/audit").json()
    assert [event["event"] for event in events] == [
        "created",
        "distributed",
        "refused",
        "reconstructed",
        "opened",
        "refused",
    ]


def test_threshold_interleaves_rounds_and_accepts_any_two(client, vault):
    _, _, url = vault
    response = client.post(
        f"{url}/distribute", json={"holders": HOLDERS[:3], "rule": "threshold", "k": 2, "seed": 42}
    )
    distribution = response.json()
    assert not distribution["aborted"] and distribution["n_qubits"] == 2
    assert all(link["accepted"] and link["delivered"] for link in distribution["links"])
    assert [r["parties"] for r in distribution["rounds"][:6]] == [[0, 1], [0, 2], [0, 3]] * 2
    assert [r["index"] for r in distribution["rounds"]] == list(range(len(distribution["rounds"])))
    for pair in combinations(["h1", "h2", "h3"], 2):
        assert client.post(f"{url}/reconstruct", json={"present": pair}).json()["ok"]
        assert client.post(f"{url}/unlock").content == PDF


@pytest.mark.parametrize("k", [1, 4])
def test_invalid_threshold_is_conflict(client, vault, k):
    _, _, url = vault
    response = client.post(
        f"{url}/distribute", json={"holders": HOLDERS[:3], "rule": "threshold", "k": k}
    )
    assert response.status_code == 409


@pytest.mark.parametrize(
    ("options", "reason"), [({"eve": "h2"}, "spy"), ({"noise": "high"}, "noise")]
)
def test_aborted_vault_issues_no_shares(client, vault, options, reason):
    store, created, url = vault
    distribution = client.post(
        f"{url}/distribute", json={"holders": HOLDERS[:3], "seed": 42, **options}
    ).json()
    assert distribution["aborted"] and distribution["reason"] == reason
    assert distribution["shares"] is None and distribution["mask_hex"] is None
    assert store.get(created["session_id"]).holders == []
    if reason == "noise":
        assert distribution["mitigated"]["e"] < distribution["error_rate"]
    assert client.get(f"{url}/audit").json()[-1]["event"] == "aborted"


def test_measured_link_key_mismatch_aborts(client, vault, monkeypatch):
    store, created, url = vault
    run_protocol = vault_service.run_protocol

    def alter_measured_key(n, **options):
        result = run_protocol(n, **options)
        measured = result.shares[0]
        result.shares[0] = bytes([measured[0] ^ 1]) + measured[1:]
        return result

    monkeypatch.setattr(vault_service, "run_protocol", alter_measured_key)
    distribution = client.post(
        f"{url}/distribute", json={"holders": HOLDERS[:3], "rule": "threshold", "seed": 42}
    ).json()
    assert distribution["aborted"] and distribution["reason"] == "noise"
    assert all(link["accepted"] and not link["delivered"] for link in distribution["links"])
    assert distribution["shares"] is None and store.get(created["session_id"]).holders == []

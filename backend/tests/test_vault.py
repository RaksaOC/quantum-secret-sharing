from itertools import combinations

import pytest

from app.api.deps import get_session_store
from app.services import vault_service
from tests.conftest import data

PDF = b"%PDF-1.7\n\x00\xff"
HOLDERS = [{"id": f"h{i}", "name": f"Holder {i}"} for i in range(1, 6)]


@pytest.fixture
def vault(client, store):
    client.app.dependency_overrides[get_session_store] = lambda: store
    response = client.post("/api/vault/create", files={"file": ("résumé.pdf", PDF)})
    created = data(response)
    return store, created, f"/api/vault/{created['session_id']}"


def test_all_holders_reconstruct_and_unlock(client, vault):
    store, created, url = vault
    assert created["sealed_size"] == len(PDF) + 28
    assert client.post(f"{url}/unlock").status_code == 409

    distribution = data(client.post(f"{url}/distribute", json={"holders": HOLDERS[:3], "seed": 42}))
    assert not distribution["aborted"]
    assert distribution["mermin"] == {"S": 8, "quantum": 8, "classical": 4}
    assert store.get(created["session_id"]).mask is not None
    assert client.post(f"{url}/reconstruct", json={"present": ["h1"]}).status_code == 409
    assert client.post(f"{url}/seal").status_code == 409
    assert client.post(f"{url}/keygen").status_code == 200

    refused = data(
        client.post(f"{url}/reconstruct", json={"present": ["h1", "h1", "h2", "unknown"]})
    )
    assert refused["have"] == 2 and not refused["ok"]
    present = {"present": ["h1", "h2", "h3"]}
    recovered = data(client.post(f"{url}/reconstruct", json=present))
    assert recovered["ok"] and recovered["combined_hex"] == created["key_hex"]
    response = client.post(f"{url}/unlock")
    assert response.content == PDF
    assert response.headers["content-type"] == "application/pdf"
    assert (
        response.headers["content-disposition"] == "inline; filename*=UTF-8''r%C3%A9sum%C3%A9.pdf"
    )

    with store.edit(created["session_id"]) as session:
        session.filename = "tampered.pdf"
    tampered = data(client.post(f"{url}/reconstruct", json=present))
    assert not tampered["ok"] and tampered["have"] == tampered["need"]
    session.filename = "résumé.pdf"
    assert client.post(f"{url}/unlock").status_code == 409
    events = data(client.get(f"{url}/audit"))
    assert [event["event"] for event in events] == [
        "created",
        "distributed",
        "keygen",
        "refused",
        "reconstructed",
        "opened",
        "refused",
    ]
    assert events[3]["came"] == [h["name"] for h in HOLDERS[:2]]
    assert events[4]["came"] == [h["name"] for h in HOLDERS[:3]]


def test_threshold_interleaves_rounds_and_accepts_any_two(client, vault):
    store, created, url = vault
    response = client.post(
        f"{url}/distribute", json={"holders": HOLDERS[:3], "rule": "threshold", "k": 2, "seed": 42}
    )
    distribution = data(response)
    assert not distribution["aborted"]
    assert all(link["accepted"] and link["delivered"] for link in distribution["links"])
    held = [h.q.hex() for h in store.get(created["session_id"]).holders]
    assert [link["q_hex"] for link in distribution["links"]] == held and len(held[0]) == 64
    assert [r["parties"] for r in distribution["rounds"][:6]] == [[0, 1], [0, 2], [0, 3]] * 2
    assert [r["index"] for r in distribution["rounds"]] == list(range(len(distribution["rounds"])))
    assert client.post(f"{url}/seal").status_code == 409
    client.post(f"{url}/keygen")
    assert not data(client.post(f"{url}/reconstruct", json={"present": ["h1", "h2"]}))["ok"]
    sealed = data(client.post(f"{url}/seal"))
    assert all(d["opened"] for d in sealed["deliveries"])
    for pair in combinations(["h1", "h2", "h3"], 2):
        assert data(client.post(f"{url}/reconstruct", json={"present": pair}))["ok"]
        assert client.post(f"{url}/unlock").content == PDF


@pytest.mark.parametrize("k", [1, 4])
def test_invalid_threshold_is_conflict(client, vault, k):
    _, _, url = vault
    response = client.post(
        f"{url}/distribute", json={"holders": HOLDERS[:3], "rule": "threshold", "k": k}
    )
    assert response.status_code == 409


@pytest.mark.parametrize(
    ("options", "reason"), [({"eve": ["h2"]}, "spy"), ({"eve": ["h1", "h3"]}, "spy"), ({"noise": "high"}, "noise")]
)
def test_aborted_vault_issues_no_shares(client, vault, options, reason):
    store, created, url = vault
    distribution = data(
        client.post(f"{url}/distribute", json={"holders": HOLDERS[:3], "seed": 42, **options})
    )
    assert distribution["aborted"] and distribution["reason"] == reason
    assert distribution["shares"] is None
    session = store.get(created["session_id"])
    assert session.holders == [] and session.mask is None
    assert data(client.get(f"{url}/audit"))[-1]["event"] == "aborted"


def test_measured_link_key_mismatch_aborts(client, vault, monkeypatch):
    store, created, url = vault
    run_protocol = vault_service.run_protocol

    def alter_measured_key(n, **options):
        result = run_protocol(n, **options)
        result.key_round_list[0].results[1] ^= 1
        return result

    monkeypatch.setattr(vault_service, "run_protocol", alter_measured_key)
    distribution = data(
        client.post(f"{url}/distribute", json={"holders": HOLDERS[:3], "rule": "threshold", "seed": 42})
    )
    assert distribution["aborted"] and distribution["reason"] == "noise"
    assert all(link["accepted"] and not link["delivered"] for link in distribution["links"])
    assert distribution["shares"] is None and store.get(created["session_id"]).holders == []


def test_keygen_and_seal_report_public_keys_and_envelopes(client, vault):
    _, _, url = vault
    for rule in ("all", "threshold"):
        d = data(
            client.post(
                f"{url}/distribute", json={"holders": HOLDERS[:3], "rule": rule, "k": 2, "seed": 7}
            )
        )
        assert not d["aborted"]
        kem = data(client.post(f"{url}/keygen"))
        assert kem["vault"]["owner"] == "vault" and kem["vault"]["ek_bytes"] == 1184
        owners = ["h1", "h2", "h3"] if rule == "threshold" else []
        assert [k["owner"] for k in kem["holders"]] == owners
        assert all(len(k["ek_head_hex"]) == 32 for k in kem["holders"])
        if rule == "threshold":
            sealed = data(client.post(f"{url}/seal"))["deliveries"]
            assert [e["ct_bytes"] for e in sealed] == [1088] * 3
            assert all(e["opened"] and e["sealed_bytes"] == 60 for e in sealed)
        back = data(client.post(f"{url}/reconstruct", json={"present": ["h1", "h2", "h3"]}))
        assert back["ok"] and [e["holder_id"] for e in back["envelopes"]] == ["h1", "h2", "h3"]
        assert all(e["ct_bytes"] + e["sealed_bytes"] == 1148 for e in back["envelopes"])


def test_errors_come_in_the_same_envelope(client, vault):
    _, _, url = vault
    unlock = client.post(f"{url}/unlock").json()
    assert unlock["status"] == 409 and unlock["code"] == "conflict" and unlock["data"] is None
    assert unlock["path"] == f"{url}/unlock" and "Reconstruct" in unlock["message"]
    missing = client.post("/api/vault/nope/keygen")
    assert missing.status_code == 404 and missing.json()["code"] == "not_found"
    invalid = client.post(f"{url}/distribute", json={"holders": HOLDERS[:1]})
    body = invalid.json()
    assert invalid.status_code == 422 and body["code"] == "invalid" and "holders" in body["message"]


@pytest.mark.parametrize("bad", [{"p": 0.2}, {"r": -0.01}, {"r": 0.11}])
def test_noise_settings_are_validated(client, vault, bad):
    _, _, url = vault
    response = client.post(f"{url}/distribute", json={"holders": HOLDERS[:3], "noise": "high", **bad})
    assert response.status_code == 422


def test_light_noise_passes_the_test_but_gives_no_shares(client, vault):
    _, _, url = vault
    options = {"noise": "high", "p": 0.01, "r": 0.01, "suppress": True}
    distribution = data(client.post(f"{url}/distribute", json={"holders": HOLDERS[:3], "seed": 42, **options}))
    checks = [r for r in distribution["rounds"] if r["check"]]
    assert sum(r["error"] for r in checks) / len(checks) <= 0.11
    assert distribution["aborted"] and distribution["reason"] == "noise" and distribution["undelivered"]
    assert distribution["shares"] is None


def test_threshold_way_back_needs_the_link_key(client, vault):
    store, created, url = vault
    client.post(f"{url}/distribute", json={"holders": HOLDERS[:3], "rule": "threshold", "k": 2, "seed": 7})
    client.post(f"{url}/keygen")
    client.post(f"{url}/seal")
    assert data(client.post(f"{url}/reconstruct", json={"present": ["h1", "h2"]}))["ok"]
    with store.edit(created["session_id"]) as session:
        y, q = session.pending[1]
        session.pending[1] = (y, bytes(len(q)))
    back = data(client.post(f"{url}/reconstruct", json={"present": ["h1", "h2"]}))
    assert not back["ok"]
    assert [e["opened"] for e in back["envelopes"]] == [False, True]

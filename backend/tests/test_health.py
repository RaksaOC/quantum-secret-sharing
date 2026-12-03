from tests.conftest import data


def test_health_reports_versions(client):
    body = data(client.get("/api/health"))
    assert body["qiskit"] and body["cryptography"]

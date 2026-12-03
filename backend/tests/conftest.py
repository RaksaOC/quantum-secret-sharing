import pytest
from fastapi.testclient import TestClient

from app.main import create_app


@pytest.fixture
def client() -> TestClient:
    return TestClient(create_app())


def data(response):
    """The payload of a successful response, after checking its envelope."""
    body = response.json()
    assert response.status_code == body["status"] == 200, body
    assert body["code"] == "ok" and body["message"] is None
    assert body["path"] == response.request.url.path
    return body["data"]

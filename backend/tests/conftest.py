import base64
import os

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text

from app.main import create_app
from app.repositories.session_store import InMemorySessionStore

TEST_DATABASE_URL = os.environ.get("QSS_TEST_DATABASE_URL")
"""e.g. postgresql+psycopg://user@localhost:5432/qss_test, migrated with alembic. Unset: Postgres tests are skipped."""
DATA_KEY = base64.b64encode(bytes(range(32))).decode()


@pytest.fixture
def client() -> TestClient:
    return TestClient(create_app())


@pytest.fixture(scope="session")
def pg_engine():
    if not TEST_DATABASE_URL:
        pytest.skip("set QSS_TEST_DATABASE_URL to run the Postgres tests")
    engine = create_engine(TEST_DATABASE_URL)
    yield engine
    engine.dispose()


@pytest.fixture(params=["memory", "postgres"])
def store(request):
    """Every vault test runs on both stores."""
    if request.param == "memory":
        return InMemorySessionStore()
    from app.repositories.postgres import PostgresSessionStore

    engine = request.getfixturevalue("pg_engine")
    with engine.begin() as db:
        db.execute(text("TRUNCATE vaults CASCADE"))
    return PostgresSessionStore(engine, DATA_KEY)


def data(response):
    """The payload of a successful response, after checking its envelope."""
    body = response.json()
    assert response.status_code == body["status"] == 200, body
    assert body["code"] == "ok" and body["message"] is None
    assert body["path"] == response.request.url.path
    return body["data"]

from contextlib import asynccontextmanager

from fastapi.testclient import TestClient

from app.main import app


def test_root_health_includes_request_id() -> None:
    with TestClient(app) as client:
        response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "service": "dealmind-api"}
    assert response.headers["x-request-id"]


def test_versioned_health() -> None:
    with TestClient(app) as client:
        response = client.get("/api/v1/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "service": "dealmind-api", "version": "v1"}


def test_database_health_reports_missing_configuration() -> None:
    with TestClient(app) as client:
        response = client.get("/api/v1/health/database")
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "database_not_configured"
    assert response.json()["error"]["request_id"] == response.headers["x-request-id"]


def test_database_health_runs_select_one_when_configured() -> None:
    class Connection:
        async def execute(self, statement):
            assert str(statement) == "SELECT 1"

    class Engine:
        @asynccontextmanager
        async def connect(self):
            yield Connection()

        async def dispose(self):
            pass

    with TestClient(app) as client:
        app.state.db_engine = Engine()
        response = client.get("/api/v1/health/database")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "ok"}

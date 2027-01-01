from app import create_app


def test_database_unavailable(monkeypatch):
    monkeypatch.setenv("APP_ENV", "testing")
    monkeypatch.setenv("TEST_DATABASE_URL", "postgresql+psycopg://127.0.0.1:1/taskflow_test")
    response = create_app().test_client().get("/api/health")
    assert response.status_code == 503
    assert response.json == {"error": {"message": "数据库不可用"}}


def test_database_ready(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json == {"status": "ok"}

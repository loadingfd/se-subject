import pytest

from app import create_app


@pytest.mark.parametrize(
    "url",
    [
        None,
        "",
        "sqlite://",
        "postgresql+psycopg://localhost/taskflow",
        "postgresql+psycopg://localhost/taskflow_test?dbname=taskflow",
    ],
)
def test_reject_unsafe_test_database(monkeypatch, url):
    monkeypatch.setenv("APP_ENV", "testing")
    monkeypatch.setenv("DATABASE_URL", "postgresql+psycopg://localhost/taskflow")
    if url is None:
        monkeypatch.delenv("TEST_DATABASE_URL", raising=False)
    else:
        monkeypatch.setenv("TEST_DATABASE_URL", url)
    with pytest.raises(RuntimeError, match="TEST_DATABASE_URL"):
        create_app()


def test_test_database_cannot_reuse_development_database(monkeypatch):
    monkeypatch.setenv("APP_ENV", "testing")
    monkeypatch.setenv("DATABASE_URL", "postgresql+psycopg://owner@localhost:5432/taskflow_test")
    monkeypatch.setenv("TEST_DATABASE_URL", "postgresql+psycopg://tester@localhost/taskflow_test")
    with pytest.raises(RuntimeError, match="TEST_DATABASE_URL"):
        create_app()

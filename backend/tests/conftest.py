import os

import pytest
from sqlalchemy import text

from app import create_app, db


@pytest.fixture(scope="session")
def app():
    if os.getenv("APP_ENV") != "testing":
        pytest.fail("Set APP_ENV=testing and TEST_DATABASE_URL to use the isolated database")
    return create_app()


@pytest.fixture
def client(app):
    with app.app_context():
        if db.session.scalar(text("SELECT current_database()")) != "taskflow_test":
            pytest.fail("Refusing to write outside taskflow_test")
        for table in reversed(db.metadata.sorted_tables):
            db.session.execute(table.delete())
        db.session.commit()
    return app.test_client()


@pytest.fixture
def assignment_data(classroom):
    return {"title": " 实验一 ", "class_id": classroom["id"], "due_at": "2099-09-10T08:00:00+08:00"}


@pytest.fixture
def assignment(teacher, assignment_data):
    return teacher.post("/api/assignments", json=assignment_data).json


@pytest.fixture
def register(app, client):
    def create(username, role="student"):
        browser = app.test_client()
        response = browser.post(
            "/api/auth/register",
            json={
                "username": username,
                "name": username,
                "password": "test-password",
                "role": role,
            },
        )
        assert response.status_code == 201
        return browser

    return create


@pytest.fixture
def teacher(register):
    return register("林老师", "teacher")


@pytest.fixture
def student(register):
    return register("小陈")


@pytest.fixture
def classroom(teacher):
    return teacher.post("/api/classes", json={"name": "软件工程一班"}).json


@pytest.fixture
def member(student, classroom):
    response = student.post("/api/classes/join", json={"code": classroom["code"]})
    assert response.status_code == 201
    return student

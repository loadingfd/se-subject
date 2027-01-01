import pytest

NEW = {"name": "林老师", "username": "lin", "password": "one-class-2027", "role": "teacher"}


def test_register_and_restore_session(client):
    response = client.post(
        "/api/auth/register",
        json={
            "name": "  林老师 ",
            "username": "lin",
            "password": "one-class-2027",
            "role": "teacher",
        },
    )
    assert response.status_code == 201
    assert response.json == {
        "id": response.json["id"],
        "name": "林老师",
        "username": "lin",
        "role": "teacher",
    }
    assert client.get("/api/auth/session").json == response.json


@pytest.mark.parametrize(
    "change",
    [
        {"username": " "},
        {"username": "a b"},
        {"username": 3},
        {"username": "x" * 41},
        {"name": ""},
        {"name": None},
        {"name": "a\x00"},
        {"name": "x" * 41},
        {"password": "short"},
        {"password": " " * 8},
        {"password": None},
        {"role": "admin"},
        {"id": 1},
    ],
)
def test_invalid_registration_not_logged_in(client, change):
    response = client.post("/api/auth/register", json={**NEW, **change})
    assert response.status_code == 400
    assert client.get("/api/auth/session").json is None


def test_duplicate_account_cannot_change_role(client, app):
    original = client.post("/api/auth/register", json=NEW).json
    other = app.test_client()
    duplicate = other.post(
        "/api/auth/register", json={**NEW, "username": " LIN ", "role": "student"}
    )
    assert duplicate.status_code == 409
    assert duplicate.json["error"]["message"] == "账号已存在"
    assert other.get("/api/auth/session").json is None
    assert client.get("/api/auth/session").json == original


def test_logout_revokes_cookie_and_login_uses_stored_role(client, app):
    registered = client.post("/api/auth/register", json=NEW)
    assert "HttpOnly" in registered.headers["Set-Cookie"]
    previous = client.get_cookie("taskflow").value
    assert client.post("/api/auth/logout").status_code == 204
    assert client.get("/api/auth/session").json is None
    recycled = app.test_client()
    recycled.set_cookie("taskflow", previous)
    assert recycled.get("/api/auth/session").json is None
    credentials = {"username": "LIN", "password": NEW["password"]}
    assert (
        client.post("/api/auth/login", json={**credentials, "role": "student"}).status_code == 400
    )
    invalid = client.post("/api/auth/login", json={**credentials, "password": "wrong-password"})
    assert invalid.status_code == 401
    assert client.get("/api/auth/session").json is None
    logged_in = client.post("/api/auth/login", json=credentials)
    assert logged_in.status_code == 200
    assert logged_in.json == registered.json == client.get("/api/auth/session").json
    assert client.get_cookie("taskflow").value != previous


@pytest.mark.parametrize("path", ["/api/assignments", "/api/statistics"])
def test_guest_requires_login(client, path):
    assert client.get(path).status_code == 401
    assert client.get("/api/health").status_code == 200


def test_cross_site_write_rejected(teacher):
    response = teacher.post(
        "/api/classes", json={"name": "违规"}, headers={"Sec-Fetch-Site": "cross-site"}
    )
    assert response.status_code == 403
    assert teacher.get("/api/classes").json == []

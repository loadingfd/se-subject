from datetime import UTC, datetime, timedelta

import pytest


def test_create_assignment(teacher, assignment_data):
    response = teacher.post("/api/assignments", json=assignment_data)
    assert response.status_code == 201
    assert response.json["id"] > 0
    assert response.json["title"] == "实验一"
    assert response.json["class_id"] == assignment_data["class_id"]
    assert response.json["due_at"] == "2099-09-10T00:00:00+00:00"
    assert response.json["description"] == ""
    assert response.json["priority"] == "medium"
    assert response.json["status"] == "in_progress"
    assert "completed" not in response.json and "completed_at" not in response.json


def test_read_assignment(teacher, assignment):
    assert teacher.get("/api/assignments").json == [assignment]
    response = teacher.get(f"/api/assignments/{assignment['id']}")
    assert response.status_code == 200
    assert response.json == assignment
    missing = teacher.get("/api/assignments/0")
    assert missing.status_code == 404
    assert missing.json == {"error": {"message": "作业不存在"}}


@pytest.mark.parametrize(
    "change",
    [
        {"title": ""},
        {"title": "  "},
        {"title": None},
        {"class_id": "1"},
        {"class_id": True},
        {"class_id": 0},
        {"class_id": 10**20},
        {"due_at": None},
        {"due_at": "not a date"},
        {"due_at": "2026-01-01T23:59:00"},
        {"due_at": "2026-02-30T00:00:00Z"},
        {"description": []},
        {"priority": "Medium"},
        {"priority": None},
        {"completed": True},
        {"completed_at": "2026-01-01T00:00:00Z"},
        {"status": "overdue"},
        {"description": "a\x00b"},
    ],
)
def test_invalid_assignment_does_not_create(teacher, assignment_data, change):
    response = teacher.post("/api/assignments", json={**assignment_data, **change})
    assert response.status_code == 400
    assert response.json["error"]["message"]
    assert teacher.get("/api/assignments").json == []


@pytest.mark.parametrize("field", ["title", "class_id", "due_at"])
def test_required_assignment_fields(teacher, assignment_data, field):
    del assignment_data[field]
    assert teacher.post("/api/assignments", json=assignment_data).status_code == 400
    assert teacher.get("/api/assignments").json == []


def test_missing_class_does_not_create(teacher, assignment_data):
    data = {**assignment_data, "class_id": 2147483647}
    assert teacher.post("/api/assignments", json=data).status_code == 404
    assert teacher.get("/api/assignments").json == []


def test_edit_assignment(teacher, assignment):
    path = f"/api/assignments/{assignment['id']}"
    change = {
        "title": " 习题二 ",
        "description": "第 2 章",
        "priority": "high",
        "due_at": "2099-01-01T12:30:00Z",
    }
    response = teacher.patch(path, json=change)
    assert response.status_code == 200
    expected = {**assignment, **change, "title": "习题二", "due_at": "2099-01-01T12:30:00+00:00"}
    assert response.json == expected
    assert teacher.patch(path, json={"priority": "low"}).json == {**expected, "priority": "low"}
    assert teacher.get(path).json == {**expected, "priority": "low"}
    assert teacher.patch("/api/assignments/0", json={"priority": "low"}).status_code == 404


@pytest.mark.parametrize(
    ("change", "code"),
    [
        ({}, 400),
        ({"priority": "wrong", "title": "B"}, 400),
        ({"title": " "}, 400),
        ({"class_id": 2147483647, "title": "C"}, 400),
        ({"due_at": "2026-09-09"}, 400),
        ({"completed_at": None}, 400),
        ({"class_id": False}, 400),
        ({"id": 7}, 400),
    ],
)
def test_invalid_edit_is_atomic(teacher, assignment, change, code):
    path = f"/api/assignments/{assignment['id']}"
    assert teacher.patch(path, json=change).status_code == code
    assert teacher.get(path).json == assignment


def test_delete_assignment(teacher, assignment):
    path = f"/api/assignments/{assignment['id']}"
    response = teacher.delete(path)
    assert response.status_code == 204
    assert response.data == b""
    assert teacher.get(path).status_code == 404
    assert teacher.delete(path).status_code == 404
    assert teacher.get("/api/assignments").json == []


@pytest.mark.parametrize("value", [True, False, "true", 1, 0, None, []])
def test_teacher_cannot_set_completion(teacher, assignment, value):
    path = f"/api/assignments/{assignment['id']}"
    response = teacher.patch(path, json={"title": "不可写入", "completed": value})
    assert response.status_code == 400
    assert teacher.get(path).json == assignment


def test_dynamic_assignment_status(teacher, assignment):
    assert assignment["status"] == "in_progress"
    path = f"/api/assignments/{assignment['id']}"
    now = datetime.now(UTC)
    soon = (now + timedelta(hours=12)).isoformat()
    past = (now - timedelta(hours=1)).isoformat()
    assert teacher.patch(path, json={"due_at": soon}).json["status"] == "due_soon"
    assert teacher.patch(path, json={"due_at": past}).json["status"] == "overdue"


def test_due_at_requires_iso_separator(teacher, assignment_data):
    data = {**assignment_data, "due_at": "2026-10-01X00:00:00Z"}
    assert teacher.post("/api/assignments", json=data).status_code == 400
    assert teacher.get("/api/assignments").json == []


def test_publish_is_restricted_to_own_teacher(member, teacher, register, assignment_data):
    assert member.post("/api/assignments", json=assignment_data).status_code == 403
    other = register("陈老师", "teacher")
    assert other.post("/api/assignments", json=assignment_data).status_code == 404
    assert teacher.get("/api/assignments").json == []


def test_list_and_detail_are_limited_to_owned_or_joined_classes(
    teacher, student, classroom, assignment, register
):
    path = f"/api/assignments/{assignment['id']}"
    for outside in [student, register("其他老师", "teacher")]:
        assert outside.get("/api/assignments").json == []
        assert outside.get(path).status_code == 404
        assert outside.get(f"/api/assignments?class_id={classroom['id']}").json == []
    student.post("/api/classes/join", json={"code": classroom["code"]})
    item = student.get(path).json
    assert item["title"] == assignment["title"]
    assert student.get("/api/assignments").json == [item]
    assert len(teacher.get("/api/assignments").json) == 1


def test_student_and_other_teacher_cannot_change_assignment(member, teacher, register, assignment):
    path = f"/api/assignments/{assignment['id']}"
    for actor, status in [(member, 403), (register("外班老师", "teacher"), 404)]:
        for change in [{"title": "改名"}, {"completed": True}, {"due_at": "2099-01-01T12:00Z"}]:
            assert actor.patch(path, json=change).status_code == status
        assert actor.delete(path).status_code == status
    assert teacher.get(path).json == assignment

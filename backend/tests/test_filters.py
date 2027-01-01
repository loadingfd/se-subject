from io import BytesIO

import pytest

from app.services import Problem, assignments


def test_due_then_id_order(teacher, assignment_data):
    for title, date in [("A", "2099-02-01"), ("B", "2099-01-01"), ("C", "2099-01-01")]:
        data = {**assignment_data, "title": title, "due_at": f"{date}T00:00:00Z"}
        assert teacher.post("/api/assignments", json=data).status_code == 201
    assert [row["title"] for row in teacher.get("/api/assignments").json] == ["B", "C", "A"]


@pytest.mark.parametrize(
    "query",
    [
        {"class_id": "x"},
        {"class_id": "0"},
        {"class_id": "-1"},
        {"class_id": "9999999999"},
        {"priority": "HIGH"},
        {"status": "foo"},
        {"debug": "1"},
    ],
)
def test_invalid_filters(teacher, query):
    with pytest.raises(Problem):
        assignments.filters(query)
    response = teacher.get("/api/assignments", query_string=query)
    assert response.status_code == 400
    assert response.json["error"]["message"]


def test_filter_intersection(teacher, member, assignment_data):
    other = teacher.post("/api/classes", json={"name": "英语"}).json
    base = {**assignment_data, "title": "SQL%_作业", "priority": "high"}
    differences = [
        {},
        {"title": "SQL01作业"},
        {"priority": "low"},
        {"class_id": other["id"]},
        {"due_at": "2001-01-01T00:00:00Z"},
        {"title": "SQL%_已交"},
    ]
    items = [teacher.post("/api/assignments", json={**base, **d}).json for d in differences]
    done_id = items[-1]["id"]
    response = member.post(
        f"/api/assignments/{done_id}/submissions", data={"file": (BytesIO(b"answer"), "answer.txt")}
    )
    assert response.status_code == 201
    done = teacher.get(f"/api/assignments/{done_id}").json
    query = {
        "q": " ql%_ ",
        "priority": "high",
        "status": "in_progress",
        "class_id": str(base["class_id"]),
    }
    assert teacher.get("/api/assignments", query_string=query).json == [items[0]]
    query["status"] = "pending"
    assert teacher.get("/api/assignments", query_string=query).json == [items[4], items[0]]
    query["status"] = "submitted"
    assert teacher.get("/api/assignments", query_string=query).json == [done]
    assert [row["id"] for row in member.get("/api/assignments", query_string=query).json] == [
        done_id
    ]
    query["q"] = "未命中"
    assert teacher.get("/api/assignments", query_string=query).json == []


def test_invalid_search_text(teacher, assignment):
    response = teacher.get("/api/assignments", query_string={"q": "A\x00B"})
    assert response.status_code == 400
    assert teacher.get("/api/assignments").json == [assignment]

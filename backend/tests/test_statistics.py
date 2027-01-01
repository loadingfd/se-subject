from datetime import UTC, datetime, timedelta
from io import BytesIO

from app.services import statistics


def test_empty_rate():
    assert statistics.submission_rate(0, 0) == 0


def test_rate_rounding():
    assert statistics.submission_rate(1, 3) == 33.3
    assert statistics.submission_rate(2, 3) == 66.7


def test_empty_statistics(teacher, student):
    for viewer in (teacher, student):
        response = viewer.get("/api/statistics")
        assert response.status_code == 200
        assert response.json == {
            "total": 0,
            "pending": 0,
            "submitted": 0,
            "submission_rate": 0,
            "by_status": {"in_progress": 0, "due_soon": 0, "overdue": 0, "submitted": 0},
            "by_priority": {"low": 0, "medium": 0, "high": 0},
            "classes": [],
        }


def test_student_and_teacher_progress_are_scoped(teacher, member, classroom, register):
    other_room = teacher.post("/api/classes", json={"name": "选修课"}).json
    teacher.post(
        "/api/assignments",
        json={
            "class_id": other_room["id"],
            "title": "其他班作业",
            "due_at": "2099-01-01T00:00:00Z",
        },
    )
    now = datetime.now(UTC)
    tasks = []
    for hours, priority in [(48, "low"), (12, "medium"), (-1, "high"), (-2, "high")]:
        data = {
            "class_id": classroom["id"],
            "title": str(hours),
            "priority": priority,
            "due_at": (now + timedelta(hours=hours)).isoformat(),
        }
        tasks.append(teacher.post("/api/assignments", json=data).json)

    def hand_in(task):
        result = member.post(
            f"/api/assignments/{task['id']}/submissions",
            data={"file": (BytesIO(b"content"), "file.pdf")},
        )
        assert result.status_code == 201

    hand_in(tasks[3])
    student_class = member.get("/api/classes").json[0]
    initial = member.get("/api/statistics").json
    assert initial == {
        "total": 4,
        "pending": 3,
        "submitted": 1,
        "submission_rate": 25,
        "by_status": {"in_progress": 1, "due_soon": 1, "overdue": 1, "submitted": 1},
        "by_priority": {"low": 1, "medium": 1, "high": 2},
        "classes": [{**student_class, "total": 4, "submitted": 1, "submission_rate": 25}],
    }
    hand_in(tasks[2])
    updated = member.get("/api/statistics").json
    assert updated["by_status"]["overdue"] == 0
    assert updated["submission_rate"] == updated["classes"][0]["submission_rate"] == 50
    progress = teacher.get("/api/statistics").json
    assert progress["total"] == 5
    assert progress["submission_rate"] == 40
    assert progress["classes"][1]["submitted"] == 0
    peer = register("同学")
    peer.post("/api/classes/join", json={"code": classroom["code"]})
    assert peer.get("/api/statistics").json["submitted"] == 0
    assert teacher.get("/api/statistics").json["submitted"] == 0
    assert member.get("/api/statistics").json["submitted"] == 2
    assert register("陌生老师", "teacher").get("/api/statistics").json["total"] == 0

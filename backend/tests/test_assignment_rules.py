from datetime import UTC, datetime

import pytest

from app.services import Problem, assignments


def test_normalize_assignment():
    data = {"title": " 实验一\n", "class_id": 2, "due_at": "2026-09-10T08:00:00+08:00"}
    assert assignments.assignment_values(data) == {
        "title": "实验一",
        "class_id": 2,
        "due_at": datetime(2026, 9, 10, tzinfo=UTC),
    }


@pytest.mark.parametrize(
    "change",
    [
        {"title": " \t "},
        {"title": 123},
        {"description": None},
        {"priority": "urgent"},
        {"class_id": False},
        {"class_id": 0},
        {"due_at": "2026-09-10T08:00:00"},
        {"due_at": "2026-09-31T00:00:00Z"},
        {"completed": True},
        {"status": "overdue"},
    ],
)
def test_invalid_assignment(change):
    data = {"title": "A", "class_id": 1, "due_at": "2026-09-10T08:00:00Z"}
    with pytest.raises(Problem):
        assignments.assignment_values({**data, **change})


def test_priority_only_edit():
    assert assignments.assignment_values({"priority": "high"}, partial=True) == {"priority": "high"}


@pytest.mark.parametrize(
    ("due_at", "submitted", "expected"),
    [
        ("2026-09-10T11:59:59Z", False, "overdue"),
        ("2026-09-10T12:00:00Z", False, "due_soon"),
        ("2026-09-11T12:00:00Z", False, "due_soon"),
        ("2026-09-11T12:00:01Z", False, "in_progress"),
        ("2026-09-10T11:59:59Z", True, "submitted"),
    ],
    ids=["minus_one", "zero", "exact_24h", "over_24h", "submitted_overdue"],
)
def test_status_boundaries(due_at, submitted, expected):
    now = datetime(2026, 9, 10, 12, tzinfo=UTC)
    assert assignments.status_for(datetime.fromisoformat(due_at), submitted, now) == expected

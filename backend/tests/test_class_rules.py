import pytest

from app.services import Problem, classrooms


def test_class_name_trimmed():
    assert classrooms.class_values({"name": "\t 数据库  "}) == {"name": "数据库"}


@pytest.mark.parametrize(
    "data",
    [
        None,
        [],
        {},
        {"name": 1},
        {"name": "  "},
        {"name": "A", "color": "#fff"},
        {"name": "A", "id": 1},
    ],
)
def test_invalid_class(data):
    with pytest.raises(Problem):
        classrooms.class_values(data)


def test_class_color():
    assert classrooms.class_values({"name": " A ", "color": "#ab123C"}) == {
        "name": "A",
        "color": "#ab123C",
    }


def test_color_only_edit():
    assert classrooms.class_values({"color": "#125abc"}, partial=True) == {"color": "#125abc"}


def test_prevent_related_class_deletion():
    with pytest.raises(Problem, match="教学班仍有作业") as error:
        classrooms.check_deletion(has_assignments=True)
    assert error.value.status == 409

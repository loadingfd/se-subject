import pytest


@pytest.mark.parametrize("resource", ["classes", "assignments"])
def test_invalid_resource_path(teacher, resource):
    response = teacher.get(f"/api/{resource}/abc")
    assert response.status_code == 404
    assert response.json["error"]["message"]


@pytest.mark.parametrize("resource", ["classes", "assignments"])
def test_malformed_json(teacher, resource):
    path = f"/api/{resource}"
    response = teacher.post(path, data="{", content_type="application/json")
    assert response.status_code == 400
    assert response.json["error"]["message"]
    assert teacher.get(path).json == []

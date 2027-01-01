def test_teacher_creates_class_with_code(teacher):
    response = teacher.post("/api/classes", json={"name": "  软件工程一班 "})
    assert response.status_code == 201
    classroom = response.json
    assert classroom["name"] == "软件工程一班"
    assert classroom["teacher_name"] == "林老师"
    assert classroom["color"] == "#6658D3"
    assert classroom["student_count"] == 0
    assert len(classroom["code"]) == 8
    assert teacher.get("/api/classes").json == [classroom]


def test_only_teacher_can_create_class(student, classroom):
    assert student.post("/api/classes", json={"name": "学生自建"}).status_code == 403
    assert student.get("/api/classes").json == []


def test_join_by_code_only_shares_own_classes(teacher, student, classroom, register):
    teacher.post("/api/classes", json={"name": "另一个班"})
    other = register("另一位老师", "teacher")
    assert other.get("/api/classes").json == []
    assert student.get("/api/classes").json == []
    code = classroom["code"]
    joined = student.post("/api/classes/join", json={"code": f"  {code.lower()} "})
    assert joined.status_code == 201
    assert "code" not in joined.json
    assert "students" not in joined.json
    assert joined.json["id"] == classroom["id"]
    assert student.get("/api/classes").json == [joined.json]
    assert teacher.get("/api/classes").json[0] == {**classroom, "student_count": 1}


def test_join_rejects_wrong_identity_invalid_code_and_duplicates(teacher, student, classroom):
    path = "/api/classes/join"
    code = {"code": classroom["code"]}
    assert teacher.post(path, json=code).status_code == 403
    for data in [None, {}, {"code": ""}, {"code": 123}, {**code, "student_id": 4}]:
        assert student.post(path, json=data).status_code == 400
    assert student.post(path, json={"code": "00000000"}).status_code == 404
    assert student.get("/api/classes").json == []
    assert student.post(path, json=code).status_code == 201
    duplicate = student.post(path, json=code)
    assert duplicate.status_code == 409
    assert duplicate.json["error"]["message"] == "已加入该教学班"
    assert teacher.get("/api/classes").json[0]["student_count"] == 1


def test_validate_class_fields_and_scope_names(teacher, register):
    for data in [
        None,
        {},
        [],
        {"name": " "},
        {"name": "A", "color": "red"},
        {"name": "A", "teacher_id": 1},
        {"name": "a" * 81},
        {"name": "a\x00"},
    ]:
        assert teacher.post("/api/classes", json=data).status_code == 400
    assert teacher.get("/api/classes").json == []
    valid = {"name": "A", "color": "#123456"}
    created = teacher.post("/api/classes", json=valid).json
    assert created["color"] == "#123456"
    assert teacher.post("/api/classes", json={"name": " A "}).status_code == 409
    other = register("张老师", "teacher").post("/api/classes", json=valid)
    assert other.status_code == 201
    assert other.json["code"] != created["code"]


def test_class_details_only_owner_sees_roster(teacher, student, classroom, register):
    path = f"/api/classes/{classroom['id']}"
    assert student.get(path).status_code == 404
    assert register("周老师", "teacher").get(path).status_code == 404
    student.post("/api/classes/join", json={"code": classroom["code"]})
    member = student.get(path)
    assert member.status_code == 200
    assert "code" not in member.json and "students" not in member.json
    roster = teacher.get(path).json["students"]
    assert roster == [
        {"id": student.get("/api/auth/session").json["id"], "name": "小陈", "username": "小陈"}
    ]


def test_only_owner_edits_class(teacher, student, classroom, register):
    path = f"/api/classes/{classroom['id']}"
    other = register("王老师", "teacher")
    student.post("/api/classes/join", json={"code": classroom["code"]})
    changes = {"name": " 新班名 ", "color": "#ee0011"}
    assert student.patch(path, json=changes).status_code == 403
    assert other.patch(path, json=changes).status_code == 404
    assert teacher.patch(path, json={"name": "错误", "code": "changed"}).status_code == 400
    assert teacher.get(path).json["name"] == classroom["name"]
    changed = teacher.patch(path, json=changes)
    assert changed.status_code == 200
    assert changed.json["code"] == classroom["code"]
    assert student.get(path).json["name"] == "新班名"


def test_only_owner_deletes_empty_class(teacher, student, classroom, register):
    path = f"/api/classes/{classroom['id']}"
    assert student.delete(path).status_code == 403
    assert register("王老师", "teacher").delete(path).status_code == 404
    student.post("/api/classes/join", json={"code": classroom["code"]})
    assert teacher.delete(path).status_code == 409
    assert len(teacher.get(path).json["students"]) == 1
    empty = teacher.post("/api/classes", json={"name": "空班"}).json
    assert teacher.delete(f"/api/classes/{empty['id']}").status_code == 204
    assert teacher.get(f"/api/classes/{empty['id']}").status_code == 404


def test_no_standalone_course_management(student, teacher):
    for actor in [student, teacher]:
        assert actor.get("/api/courses").status_code == 404
        assert actor.post("/api/courses", json={"name": "旧课程"}).status_code == 404
        assert actor.patch("/api/courses/1", json={"name": "旧课程"}).status_code == 404
        assert actor.delete("/api/courses/1").status_code == 404


def test_class_with_assignment_cannot_be_deleted(teacher, classroom, assignment):
    path = f"/api/classes/{classroom['id']}"
    conflict = teacher.delete(path)
    assert conflict.status_code == 409
    assert conflict.json == {"error": {"message": "教学班仍有作业，不能删除"}}
    assert teacher.get("/api/assignments").json == [assignment]
    assert teacher.delete(f"/api/assignments/{assignment['id']}").status_code == 204
    assert teacher.delete(path).status_code == 204

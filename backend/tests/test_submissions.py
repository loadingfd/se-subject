from io import BytesIO


def upload(actor, item, content=b"project report", name="实验报告.pdf"):
    return actor.post(
        f"/api/assignments/{item['id']}/submissions",
        data={"file": (BytesIO(content), name)},
    )


def test_member_uploads_a_file(member, assignment):
    receipt = upload(member, assignment)
    assert receipt.status_code == 201
    assert receipt.json == {
        "id": receipt.json["id"],
        "filename": "实验报告.pdf",
        "size": 14,
        "submitted_at": receipt.json["submitted_at"],
        "late": False,
    }
    assert receipt.json["submitted_at"].endswith("+00:00")


def test_only_member_can_upload(client, teacher, student, assignment):
    assert upload(client, assignment).status_code == 401
    assert upload(teacher, assignment).status_code == 403
    assert upload(student, assignment).status_code == 404
    assert upload(student, {"id": 0}).status_code == 404


def test_require_one_nonempty_file_without_extra_fields(member, assignment):
    path = f"/api/assignments/{assignment['id']}/submissions"
    assert member.post(path, json={"answer": "文本"}).status_code == 400
    assert upload(member, assignment, b"").status_code == 400
    for data in [
        {"file": (BytesIO(b"a"), "a.txt"), "student_id": "12"},
        {"file": (BytesIO(b"a"), "a.txt"), "answer": "附言"},
        {"other": (BytesIO(b"a"), "a.txt")},
        {"file": [(BytesIO(b"a"), "a.txt"), (BytesIO(b"b"), "b.txt")]},
        {"file": (BytesIO(b"a"), "a.txt"), "other": (BytesIO(b"b"), "b.txt")},
    ]:
        assert member.post(path, data=data).status_code == 400
    assert upload(member, assignment, name="  ").status_code == 400
    assert upload(member, assignment, name="a" * 256).status_code == 400
    valid = upload(member, assignment, name="../答题.pdf")
    assert valid.status_code == 201
    assert valid.json["filename"] == "答题.pdf"


def test_upload_size_limit_and_atomic_failure(member, assignment):
    limit = 20 * 1024 * 1024
    for size in [limit + 1, limit * 2]:
        response = upload(member, assignment, b"x" * size)
        assert response.status_code == 413
        assert "20 MiB" in response.json["error"]["message"]
    allowed = upload(member, assignment, b"x" * limit)
    assert allowed.status_code == 201
    assert allowed.json["size"] == limit


def test_owner_and_teacher_download_exact_file_only(
    teacher, member, register, classroom, assignment
):
    other = register("同班同学")
    other.post("/api/classes/join", json={"code": classroom["code"]})
    data = b"\x00\x01\xffHomework\n"
    receipt = upload(member, assignment, data)
    url = f"/api/submissions/{receipt.json['id']}/file"
    for viewer in [teacher, member]:
        response = viewer.get(url)
        assert response.status_code == 200
        assert response.data == data
        assert response.mimetype == "application/octet-stream"
        assert response.headers["Content-Disposition"].startswith("attachment;")
        assert response.headers["X-Content-Type-Options"] == "nosniff"
    for outsider in [other, register("外班"), register("外班老师", "teacher")]:
        assert outsider.get(url).status_code == 404


def test_repeat_upload_cannot_replace_original(member, assignment):
    first = upload(member, assignment)
    assert first.status_code == 201
    repeat = upload(member, assignment, b"different")
    assert repeat.status_code == 409
    assert repeat.json["error"]["message"] == "该作业已上交"
    assert member.get(f"/api/submissions/{first.json['id']}/file").data == b"project report"


def test_teacher_receives_roster_without_disclosing_submissions_to_peers(
    teacher, member, register, classroom, assignment
):
    pending = register("另一位学生")
    pending.post("/api/classes/join", json={"code": classroom["code"]})
    path = f"/api/assignments/{assignment['id']}/submissions"
    assert member.get(path).status_code == 403
    assert register("其他老师", "teacher").get(path).status_code == 404
    first = upload(member, assignment).json
    inbox = teacher.get(path)
    assert inbox.status_code == 200
    assert [entry["student"]["name"] for entry in inbox.json] == ["小陈", "另一位学生"]
    assert [entry["submission"] for entry in inbox.json] == [first, None]
    second = upload(pending, assignment, b"new", "second.txt").json
    assert [entry["submission"] for entry in teacher.get(path).json] == [first, second]


def test_submission_status_is_per_student_and_rolls_up_to_teacher(
    teacher, member, register, classroom, assignment
):
    path = f"/api/assignments/{assignment['id']}"
    peer = register("同学")
    peer.post("/api/classes/join", json={"code": classroom["code"]})
    first = upload(member, assignment).json
    submitted = member.get(path).json
    assert submitted["status"] == "submitted"
    assert submitted["submission"] == first
    assert member.get("/api/assignments").json == [submitted]
    assert "submitted_count" not in submitted
    unsubmitted = peer.get(path).json
    assert unsubmitted["status"] == "in_progress"
    assert unsubmitted["submission"] is None
    progress = teacher.get(path).json
    assert "submission" not in progress
    assert progress["submitted_count"] == 1
    assert progress["student_count"] == 2
    assert progress["status"] == "in_progress"
    upload(peer, assignment)
    assert teacher.get(path).json["status"] == "submitted"


def test_late_receipt_survives_delete_attempt(teacher, member, assignment):
    path = f"/api/assignments/{assignment['id']}"
    teacher.patch(path, json={"due_at": "2020-09-01T00:00:00Z"})
    assert member.get(path).json["status"] == "overdue"
    receipt = upload(member, assignment).json
    assert receipt["late"] is True
    assert member.get(path).json["status"] == "submitted"
    assert teacher.get(path + "/submissions").json[0]["submission"] == receipt
    denied = teacher.delete(path)
    assert denied.status_code == 409
    assert denied.json["error"]["message"] == "已有学生上交，不能删除作业"
    assert member.get(f"/api/submissions/{receipt['id']}/file").data == b"project report"

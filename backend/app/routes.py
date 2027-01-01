from datetime import UTC, datetime
from io import BytesIO

from flask import Blueprint, current_app, g, jsonify, request, send_file
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError, SQLAlchemyError

from . import db
from .services import Problem, accounts, assignments, classrooms, statistics, submissions

api = Blueprint("api", __name__, url_prefix="/api")


@api.before_request
def load_identity():
    g.now = datetime.now(UTC)
    if request.method not in ("GET", "HEAD", "OPTIONS") and request.headers.get(
        "Sec-Fetch-Site"
    ) in {"same-site", "cross-site"}:
        raise Problem("请在本站提交请求", 403)
    if request.endpoint in {"api.health", "api.register", "api.login", "api.logout"}:
        return
    g.user = accounts.current_user(request.cookies.get("taskflow"), g.now)
    if not g.user and request.endpoint != "api.session_info":
        raise Problem("请先登录", 401)


@api.after_request
def private_response(response):
    response.headers["Cache-Control"] = "no-store"
    return response


@api.get("/health")
def health():
    try:
        db.session.execute(text("SELECT 1"))
    except SQLAlchemyError:
        return {"error": {"message": "数据库不可用"}}, 503
    return {"status": "ok"}


@api.app_errorhandler(404)
def not_found(error):
    return {"error": {"message": "资源不存在"}}, 404


@api.errorhandler(413)
def request_too_large(error):
    return {"error": {"message": "文件不能超过 20 MiB"}}, 413


@api.errorhandler(Problem)
def problem(error):
    return {"error": {"message": str(error)}}, error.status


@api.errorhandler(IntegrityError)
def database_conflict(error):
    db.session.rollback()
    if error.orig.sqlstate == "23505":
        if error.orig.diag.table_name == "submissions":
            return {"error": {"message": "该作业已上交"}}, 409
        if error.orig.diag.table_name == "classrooms":
            return {"error": {"message": "教学班名称已存在"}}, 409
        if error.orig.diag.table_name == "memberships":
            return {"error": {"message": "已加入该教学班"}}, 409
        if error.orig.diag.table_name == "users":
            return {"error": {"message": "账号已存在"}}, 409
        return {"error": {"message": "记录已存在"}}, 409
    if error.orig.sqlstate == "23503":
        if error.orig.diag.table_name == "submissions":
            return {"error": {"message": "已有学生上交，不能删除作业"}}, 409
        return {"error": {"message": "记录仍有关联，不能删除"}}, 409
    raise error


@api.post("/assignments")
def create_assignment():
    return assignments.create(g.user, request.get_json(silent=True), g.now), 201


@api.get("/assignments")
def list_assignments():
    return assignments.list_all(g.user, request.args, g.now)


@api.get("/assignments/<int:assignment_id>")
def get_assignment(assignment_id):
    return assignments.details(g.user, assignment_id, g.now)


@api.patch("/assignments/<int:assignment_id>")
def edit_assignment(assignment_id):
    return assignments.update(g.user, assignment_id, request.get_json(silent=True), g.now)


@api.delete("/assignments/<int:assignment_id>")
def delete_assignment(assignment_id):
    assignments.delete(g.user, assignment_id)
    return "", 204


@api.get("/statistics")
def statistics_summary():
    return statistics.summary(g.user, g.now)


def authenticated(user, token):
    response = jsonify(user)
    response.set_cookie("taskflow", token, httponly=True, samesite="Lax", max_age=604800)
    return response


@api.post("/auth/register")
def register():
    return authenticated(*accounts.register(request.get_json(silent=True), g.now)), 201


@api.post("/auth/login")
def login():
    return authenticated(*accounts.login(request.get_json(silent=True), g.now))


@api.post("/auth/logout")
def logout():
    accounts.logout(request.cookies.get("taskflow"))
    response = current_app.response_class(status=204)
    response.delete_cookie("taskflow")
    return response


@api.get("/auth/session")
def session_info():
    return jsonify(accounts.serialize(g.user) if g.user else None)


@api.get("/classes")
def list_classes():
    return classrooms.list_all(g.user)


@api.post("/classes")
def create_class():
    return classrooms.create(g.user, request.get_json(silent=True)), 201


@api.post("/classes/join")
def join_class():
    return classrooms.join(g.user, request.get_json(silent=True)), 201


@api.get("/classes/<int:class_id>")
def class_details(class_id):
    return classrooms.details(g.user, class_id)


@api.patch("/classes/<int:class_id>")
def edit_class(class_id):
    return classrooms.update(g.user, class_id, request.get_json(silent=True))


@api.delete("/classes/<int:class_id>")
def delete_class(class_id):
    classrooms.delete(g.user, class_id)
    return "", 204


@api.post("/assignments/<int:assignment_id>/submissions")
def submit_file(assignment_id):
    files = request.files.getlist("file")
    if request.form or set(request.files) != {"file"} or len(files) != 1:
        raise Problem("请只上传一个文件")
    item = assignments.find(g.user, assignment_id)
    return submissions.submit(g.user, item, files[0], g.now), 201


@api.get("/submissions/<int:submission_id>/file")
def download_submission(submission_id):
    item = submissions.download(g.user, submission_id)
    response = send_file(
        BytesIO(item.content),
        mimetype="application/octet-stream",
        download_name=item.filename,
        as_attachment=True,
    )
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


@api.get("/assignments/<int:assignment_id>/submissions")
def submission_inbox(assignment_id):
    return submissions.inbox(g.user, assignments.find(g.user, assignment_id))

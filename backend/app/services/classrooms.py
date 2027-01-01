import re
import secrets

from .. import repositories
from ..models import Classroom, Membership
from . import Problem, require_role


def serialize(room, user):
    result = {
        "id": room.id,
        "name": room.name,
        "color": room.color,
        "teacher_name": room.teacher.name,
        "student_count": room.student_count,
    }
    if user.role == "teacher":
        result["code"] = room.code
    return result


def join(user, data):
    require_role(user, "student")
    if not isinstance(data, dict) or data.keys() != {"code"}:
        raise Problem("请填写班级码")
    code = data["code"]
    if not isinstance(code, str) or not re.fullmatch("[A-Za-z0-9]{8}", code.strip()):
        raise Problem("班级码应为 8 位字母或数字")
    room = repositories.class_by_code(code.strip().upper())
    if not room:
        raise Problem("班级码不存在", 404)
    repositories.save(Membership(class_id=room.id, student_id=user.id))
    return serialize(room, user)


def class_values(data, partial=False):
    if not isinstance(data, dict) or not data or data.keys() - {"name", "color"}:
        raise Problem("请提交有效的教学班字段")
    values = data.copy()
    if "name" in data or not partial:
        name = data.get("name")
        if not isinstance(name, str) or not 1 <= len(name.strip()) <= 80 or "\x00" in name:
            raise Problem("请填写 1 至 80 个字符的教学班名称")
        values["name"] = name.strip()
    if "color" in data and (
        not isinstance(data["color"], str) or not re.fullmatch(r"#[0-9a-fA-F]{6}", data["color"])
    ):
        raise Problem("颜色应为六位十六进制色值")
    return values


def create(user, data):
    require_role(user, "teacher")
    code = "".join(secrets.choice("ABCDEFGHJKLMNPQRSTUVWXYZ23456789") for _ in range(8))
    room = Classroom(**class_values(data), code=code, teacher_id=user.id)
    return serialize(repositories.save(room), user)


def list_all(user):
    return [serialize(room, user) for room in repositories.list_classes(user)]


def find(user, class_id):
    room = repositories.get_class(user, class_id)
    if room is None:
        raise Problem("教学班不存在", 404)
    return room


def roster(class_id):
    return [
        {"id": student.id, "name": student.name, "username": student.username}
        for student in repositories.list_students(class_id)
    ]


def details(user, class_id):
    room = find(user, class_id)
    data = serialize(room, user)
    if user.role == "teacher":
        data["students"] = roster(class_id)
    return data


def update(user, class_id, data):
    require_role(user, "teacher")
    room = find(user, class_id)
    for field, value in class_values(data, partial=True).items():
        setattr(room, field, value)
    return serialize(repositories.save(room), user)


def check_deletion(has_assignments):
    if has_assignments:
        raise Problem("教学班仍有作业，不能删除", 409)


def delete(user, class_id):
    require_role(user, "teacher")
    room = find(user, class_id)
    if room.student_count:
        raise Problem("教学班仍有学生，不能删除", 409)
    check_deletion(repositories.has_assignments(class_id))
    repositories.remove(room)

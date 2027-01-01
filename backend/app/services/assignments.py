from datetime import UTC, datetime, timedelta

from .. import repositories
from ..models import Assignment
from . import Problem, classrooms, require_role, submissions

PRIORITIES = ("low", "medium", "high")
STATUSES = ("in_progress", "due_soon", "overdue", "submitted")
REQUIRED = {"title", "class_id", "due_at"}
FIELDS = REQUIRED | {"description", "priority"}


def parse_due_at(value):
    try:
        due_at = datetime.fromisoformat(value)
        if due_at.tzinfo is None or "T" not in value:
            raise ValueError
        return due_at.astimezone(UTC)
    except (TypeError, ValueError, OverflowError) as exc:
        raise Problem("请填写含时区的有效截止时间") from exc


def assignment_values(data, partial=False):
    allowed = FIELDS - {"class_id"} if partial else FIELDS
    if not isinstance(data, dict) or not data or data.keys() - allowed:
        raise Problem("请提交有效的作业字段")
    if not partial and REQUIRED - data.keys():
        raise Problem("请填写标题、教学班和截止时间")
    values = data.copy()
    if "title" in data:
        title = data["title"]
        if not isinstance(title, str) or not title.strip() or "\x00" in title:
            raise Problem("请填写作业标题")
        values["title"] = title.strip()
    if "class_id" in data:
        class_id = data["class_id"]
        if type(class_id) is not int or not 1 <= class_id <= 2147483647:
            raise Problem("教学班 ID 无效")
    if "due_at" in data:
        values["due_at"] = parse_due_at(data["due_at"])
    if "priority" in data and data["priority"] not in PRIORITIES:
        raise Problem("优先级无效")
    description = data.get("description", "")
    if not isinstance(description, str) or "\x00" in description:
        raise Problem("作业描述应为文本")
    return values


def status_for(due_at, submitted, now):
    if submitted:
        return "submitted"
    remaining = due_at - now
    if remaining < timedelta(0):
        return "overdue"
    if remaining <= timedelta(hours=24):
        return "due_soon"
    return "in_progress"


def describe(user, items, now):
    ids = [item.id for item in items]
    if user.role == "teacher":
        counts = repositories.submission_counts(ids)
        return [
            serialize(
                item,
                now,
                student_count=item.classroom.student_count,
                submitted_count=counts.get(item.id, 0),
            )
            for item in items
        ]
    own = repositories.student_submissions(user.id, ids)
    return [serialize(item, now, submission=own.get(item.id)) for item in items]


def serialize(item, now, student_count=None, submitted_count=None, submission=None):
    if student_count is None:
        submitted = submission is not None
        progress = {
            "submission": submissions.receipt(submission, item.due_at) if submitted else None
        }
    else:
        submitted = student_count > 0 and submitted_count == student_count
        progress = {"student_count": student_count, "submitted_count": submitted_count}
    return {
        **progress,
        "id": item.id,
        "class_id": item.class_id,
        "title": item.title,
        "description": item.description,
        "due_at": item.due_at.astimezone(UTC).isoformat(),
        "priority": item.priority,
        "status": status_for(item.due_at, submitted, now),
    }


def create(user, data, now):
    require_role(user, "teacher")
    values = assignment_values(data)
    classrooms.find(user, values["class_id"])
    item = repositories.save(Assignment(**values))
    return describe(user, [item], now)[0]


def find(user, assignment_id):
    item = repositories.get_assignment(user, assignment_id)
    if item is None:
        raise Problem("作业不存在", 404)
    return item


def details(user, assignment_id, now):
    return describe(user, [find(user, assignment_id)], now)[0]


def filters(params):
    if params.keys() - {"q", "class_id", "priority", "status"}:
        raise Problem("筛选参数无效")
    result = dict(params)
    if "class_id" in result:
        value = result["class_id"]
        if not value.isdecimal() or len(value) > 10 or not 1 <= int(value) <= 2147483647:
            raise Problem("教学班 ID 无效")
        result["class_id"] = int(value)
    if "priority" in result and result["priority"] not in PRIORITIES:
        raise Problem("优先级无效")
    if "status" in result and result["status"] not in (*STATUSES, "pending"):
        raise Problem("状态无效")
    if "q" in result:
        if "\x00" in result["q"]:
            raise Problem("搜索词无效")
        result["q"] = result["q"].strip()
    return result


def list_all(user, params, now):
    criteria = filters(params)
    status = criteria.pop("status", None)
    rows = describe(user, repositories.list_assignments(user, **criteria), now)
    if status == "pending":
        return [row for row in rows if row["status"] != "submitted"]
    if status:
        return [row for row in rows if row["status"] == status]
    return rows


def update(user, assignment_id, data, now):
    require_role(user, "teacher")
    item = find(user, assignment_id)
    values = assignment_values(data, partial=True)
    for field, value in values.items():
        setattr(item, field, value)
    return describe(user, [repositories.save(item)], now)[0]


def delete(user, assignment_id):
    require_role(user, "teacher")
    repositories.remove(find(user, assignment_id))

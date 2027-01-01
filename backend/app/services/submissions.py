from datetime import UTC

from .. import repositories
from ..models import Submission
from . import Problem, classrooms, require_role

MAX_FILE_SIZE = 20 * 1024 * 1024


def receipt(submission, due_at):
    return {
        "id": submission.id,
        "filename": submission.filename,
        "size": submission.size,
        "submitted_at": submission.submitted_at.astimezone(UTC).isoformat(),
        "late": submission.submitted_at > due_at,
    }


def submit(user, item, file, now):
    require_role(user, "student")
    name = file.filename.replace("\\", "/").split("/")[-1].strip()
    if not name or name in {".", ".."} or len(name) > 255 or not name.isprintable():
        raise Problem("文件名无效")
    content = file.read(MAX_FILE_SIZE + 1)
    if len(content) > MAX_FILE_SIZE:
        raise Problem("文件不能超过 20 MiB", 413)
    if not content:
        raise Problem("不能上交空文件")
    submission = Submission(
        assignment_id=item.id,
        student_id=user.id,
        submitted_at=now,
        filename=name,
        content=content,
        size=len(content),
    )
    return receipt(repositories.save(submission), item.due_at)


def download(user, submission_id):
    submission = repositories.get_submission(user, submission_id)
    if submission is None:
        raise Problem("上交记录不存在", 404)
    return submission


def inbox(user, item):
    require_role(user, "teacher")
    by_student = {
        row.student_id: receipt(row, item.due_at) for row in repositories.list_submissions(item.id)
    }
    return [
        {"student": student, "submission": by_student.get(student["id"])}
        for student in classrooms.roster(item.class_id)
    ]

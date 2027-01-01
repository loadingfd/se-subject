from . import db
from .models import Assignment, Classroom, Membership, Submission, User, WebSession


def save(item):
    db.session.add(item)
    db.session.commit()
    return item


def remove(item):
    db.session.delete(item)
    db.session.commit()


def visible_assignments(user):
    return db.select(Assignment).join(Classroom).where(visible_classes(user))


def list_assignments(user, q=None, class_id=None, priority=None):
    query = visible_assignments(user).order_by(Assignment.due_at, Assignment.id)
    if q:
        query = query.where(Assignment.title.icontains(q, autoescape=True))
    if class_id:
        query = query.where(Assignment.class_id == class_id)
    if priority:
        query = query.where(Assignment.priority == priority)
    return db.session.scalars(query).all()


def get_assignment(user, assignment_id):
    return db.session.scalar(visible_assignments(user).where(Assignment.id == assignment_id))


def has_assignments(class_id):
    return db.session.scalar(db.select(db.exists().where(Assignment.class_id == class_id)))


def session_user(digest, now):
    return db.session.scalar(
        db.select(User)
        .join(WebSession)
        .where(WebSession.digest == digest, WebSession.expires_at > now)
    )


def start_session(user, digest, expires_at, now):
    db.session.execute(db.delete(WebSession).where(WebSession.expires_at <= now))
    db.session.add(user)
    db.session.flush()
    db.session.add(WebSession(user_id=user.id, digest=digest, expires_at=expires_at))
    db.session.commit()


def user_by_name(username):
    return db.session.scalar(db.select(User).where(User.username == username))


def revoke_session(digest):
    db.session.execute(db.delete(WebSession).where(WebSession.digest == digest))
    db.session.commit()


def visible_classes(user):
    if user.role == "teacher":
        return Classroom.teacher_id == user.id
    return Classroom.id.in_(db.select(Membership.class_id).where(Membership.student_id == user.id))


def class_by_code(code):
    return db.session.scalar(db.select(Classroom).where(Classroom.code == code))


def list_classes(user):
    query = db.select(Classroom).where(visible_classes(user))
    return db.session.scalars(query.order_by(Classroom.id)).all()


def get_class(user, class_id):
    return db.session.scalar(
        db.select(Classroom).where(Classroom.id == class_id, visible_classes(user))
    )


def list_students(class_id):
    return db.session.scalars(
        db.select(User).join(Membership).where(Membership.class_id == class_id).order_by(User.id)
    ).all()


def get_submission(user, submission_id):
    query = (
        db.select(Submission)
        .join(Assignment)
        .join(Classroom)
        .where(Submission.id == submission_id, visible_classes(user))
    )
    if user.role == "student":
        query = query.where(Submission.student_id == user.id)
    return db.session.scalar(query)


def list_submissions(assignment_id):
    return db.session.scalars(
        db.select(Submission).where(Submission.assignment_id == assignment_id)
    ).all()


def submission_counts(assignment_ids):
    rows = db.session.execute(
        db.select(Submission.assignment_id, db.func.count())
        .where(Submission.assignment_id.in_(assignment_ids))
        .group_by(Submission.assignment_id)
    )
    return dict(rows.all())


def student_submissions(student_id, assignment_ids):
    rows = db.session.scalars(
        db.select(Submission).where(
            Submission.student_id == student_id, Submission.assignment_id.in_(assignment_ids)
        )
    )
    return {row.assignment_id: row for row in rows}

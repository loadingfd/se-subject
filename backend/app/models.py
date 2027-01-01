from . import db


class User(db.Model):
    __tablename__ = "users"
    __table_args__ = (db.CheckConstraint("role IN ('teacher','student')", name="valid_role"),)
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(40), nullable=False, unique=True)
    name = db.Column(db.String(40), nullable=False)
    password_hash = db.Column(db.Text, nullable=False)
    role = db.Column(db.String(7), nullable=False)


class WebSession(db.Model):
    __tablename__ = "web_sessions"
    digest = db.Column(db.String(64), primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    expires_at = db.Column(db.DateTime(timezone=True), nullable=False)


class Membership(db.Model):
    __tablename__ = "memberships"
    class_id = db.Column(db.Integer, db.ForeignKey("classrooms.id"), primary_key=True)
    student_id = db.Column(db.Integer, db.ForeignKey("users.id"), primary_key=True)


class Classroom(db.Model):
    __tablename__ = "classrooms"
    __table_args__ = (db.UniqueConstraint("teacher_id", "name", name="teacher_class_name"),)
    id = db.Column(db.Integer, primary_key=True)
    teacher_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    name = db.Column(db.String(80), nullable=False)
    color = db.Column(db.String(7), nullable=False, default="#6658D3")
    code = db.Column(db.String(8), unique=True, nullable=False)
    teacher = db.relationship(User, lazy="joined")
    student_count = db.column_property(
        db.select(db.func.count(Membership.student_id))
        .where(Membership.class_id == id)
        .correlate_except(Membership)
        .scalar_subquery()
    )


class Assignment(db.Model):
    __tablename__ = "assignments"
    __table_args__ = (
        db.CheckConstraint("priority IN ('low', 'medium', 'high')", name="valid_priority"),
    )

    id = db.Column(db.Integer, primary_key=True)
    class_id = db.Column(
        db.Integer, db.ForeignKey("classrooms.id", ondelete="RESTRICT"), nullable=False
    )
    classroom = db.relationship(Classroom, lazy="selectin")
    title = db.Column(db.Text, nullable=False)
    description = db.Column(db.Text, default="", nullable=False)
    due_at = db.Column(db.DateTime(timezone=True), nullable=False)
    priority = db.Column(db.String(6), default="medium", nullable=False)


class Submission(db.Model):
    __tablename__ = "submissions"
    __table_args__ = (db.UniqueConstraint("assignment_id", "student_id", name="one_submission"),)
    id = db.Column(db.Integer, primary_key=True)
    assignment_id = db.Column(
        db.Integer, db.ForeignKey("assignments.id", ondelete="RESTRICT"), nullable=False
    )
    student_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    submitted_at = db.Column(db.DateTime(timezone=True), nullable=False)
    filename = db.Column(db.String(255), nullable=False)
    size = db.Column(db.Integer, nullable=False)
    content = db.deferred(db.Column(db.LargeBinary, nullable=False))

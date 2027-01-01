import hashlib
import re
import secrets
from datetime import timedelta

from werkzeug.security import check_password_hash, generate_password_hash

from .. import repositories
from ..models import User
from . import Problem


def serialize(user):
    return {"id": user.id, "name": user.name, "username": user.username, "role": user.role}


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def current_user(token, now):
    return repositories.session_user(digest(token), now) if token else None


def start_session(user, now):
    token = secrets.token_urlsafe(32)
    repositories.start_session(user, digest(token), now + timedelta(days=7), now)
    return serialize(user), token


def credentials(data):
    username = data.get("username")
    password = data.get("password")
    if not isinstance(username, str) or not re.fullmatch(r"[\w.-]{1,40}", username.strip()):
        raise Problem("账号请使用 1 至 40 个文字、数字、点、横线或下划线")
    if not isinstance(password, str) or not password.strip() or not 8 <= len(password) <= 128:
        raise Problem("密码长度须为 8 至 128 位")
    return username.strip().lower(), password


def register(data, now):
    if not isinstance(data, dict) or data.keys() != {"username", "password", "name", "role"}:
        raise Problem("请填写账号、密码、姓名和身份")
    username, password = credentials(data)
    name = data["name"]
    if not isinstance(name, str) or not 1 <= len(name.strip()) <= 40 or "\x00" in name:
        raise Problem("请填写 1 至 40 个字符的姓名")
    if data["role"] not in ("teacher", "student"):
        raise Problem("请选择老师或学生身份")
    user = User(
        username=username,
        name=name.strip(),
        password_hash=generate_password_hash(password),
        role=data["role"],
    )
    return start_session(user, now)


def login(data, now):
    if not isinstance(data, dict) or data.keys() != {"username", "password"}:
        raise Problem("请输入账号和密码")
    username, password = credentials(data)
    user = repositories.user_by_name(username)
    if not user or not check_password_hash(user.password_hash, password):
        raise Problem("账号或密码不正确", 401)
    return start_session(user, now)


def logout(token):
    if token:
        repositories.revoke_session(digest(token))

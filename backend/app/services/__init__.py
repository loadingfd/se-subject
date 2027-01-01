"""Business rules for classroom assignments and submissions."""


class Problem(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def require_role(user, role):
    if user.role != role:
        raise Problem("当前身份无权执行此操作", 403)

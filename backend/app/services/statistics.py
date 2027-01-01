from . import assignments, classrooms


def submission_rate(submitted, total):
    return round(100 * submitted / total, 1) if total else 0


def summary(user, now):
    items = assignments.list_all(user, {}, now)
    by_status = dict.fromkeys(assignments.STATUSES, 0)
    by_priority = dict.fromkeys(assignments.PRIORITIES, 0)
    progress = {
        room["id"]: {**room, "total": 0, "submitted": 0} for room in classrooms.list_all(user)
    }
    for item in items:
        by_status[item["status"]] += 1
        by_priority[item["priority"]] += 1
        room = progress[item["class_id"]]
        room["total"] += 1
        room["submitted"] += int(item["status"] == "submitted")
    for room in progress.values():
        room["submission_rate"] = submission_rate(room["submitted"], room["total"])
    total = len(items)
    submitted = by_status["submitted"]
    return {
        "total": total,
        "pending": total - submitted,
        "submitted": submitted,
        "submission_rate": submission_rate(submitted, total),
        "by_status": by_status,
        "by_priority": by_priority,
        "classes": list(progress.values()),
    }

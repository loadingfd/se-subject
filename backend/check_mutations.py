"""Run PLAN.md's five mutations on disposable copies of the application."""

import os
import shutil
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

CASES = [
    (
        "assignments.py",
        "remaining <= timedelta(hours=24)",
        "remaining < timedelta(hours=24)",
        "test_status_boundaries[exact_24h]",
        "assert 'in_progress' == 'due_soon'",
    ),
    (
        "assignments.py",
        "if submitted:",
        "if False:",
        "test_status_boundaries[submitted_overdue]",
        "assert 'overdue' == 'submitted'",
    ),
    (
        "statistics.py",
        "round(100 * submitted / total, 1) if total else 0",
        "round(100 * submitted / total, 1)",
        "test_empty_rate",
        "ZeroDivisionError: division by zero",
    ),
    (
        "assignments.py",
        'values["title"] = title.strip()',
        'values["title"] = title',
        "test_normalize_assignment",
        "实验一",
    ),
    (
        "classrooms.py",
        "if has_assignments:",
        "if False:",
        "test_prevent_related_class_deletion",
        "DID NOT RAISE",
    ),
]


def run_suite(folder, test=None, reason=None):
    result = subprocess.run(
        [sys.executable, "-B", "-m", "pytest", "-q", "--tb=short"],
        cwd=folder,
        check=False,
        capture_output=True,
        text=True,
    )
    print(result.stdout, flush=True)
    if result.stderr:
        print(result.stderr, file=sys.stderr)
    if test is None:
        result.check_returncode()
    elif (
        result.returncode != 1
        or f"::{test}" not in result.stdout
        or reason not in result.stdout
        or "ERROR " in result.stdout
    ):
        raise SystemExit(f"Expected business failure not confirmed: {test}")


def main():
    if os.environ.get("APP_ENV") != "testing" or not os.environ.get("TEST_DATABASE_URL"):
        raise SystemExit("Set APP_ENV=testing and TEST_DATABASE_URL before running")
    root = Path(__file__).resolve().parent
    with TemporaryDirectory() as tmp:
        folder = Path(tmp)
        for name in ("app", "tests"):
            shutil.copytree(
                root / name, folder / name, ignore=shutil.ignore_patterns("__pycache__")
            )
        shutil.copy(root / "pyproject.toml", folder)
        print("Isolated baseline")
        run_suite(folder)
        for number, (file, before, after, test, reason) in enumerate(CASES, 1):
            path = folder / "app" / "services" / file
            original = path.read_text()
            if original.count(before) != 1:
                raise SystemExit(f"Expected one match in {file}: {before}")
            print(f"M{number} {file}: {before} -> {after}")
            try:
                path.write_text(original.replace(before, after))
                run_suite(folder, test, reason)
            finally:
                path.write_text(original)
            if path.read_bytes() != (root / "app" / "services" / file).read_bytes():
                raise SystemExit(f"Restoration mismatch: {file}")
            print(f"M{number} detected and restored")
        print("Restored full suite")
        run_suite(folder)


if __name__ == "__main__":
    main()

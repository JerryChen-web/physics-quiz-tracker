from __future__ import annotations

import re
import subprocess
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]

PUBLIC_DIRS = {
    ".github",
    "src",
    "public",
    "scripts",
}

PUBLIC_FILES = {
    ".gitignore",
    "index.html",
    "package.json",
    "package-lock.json",
    "README.md",
    "tsconfig.json",
    "tsconfig.node.json",
    "vite.config.ts",
}

SKIP_DIRS = {
    ".git",
    ".agents",
    ".codex",
    ".npm-cache",
    "dist",
    "node_modules",
    "private_source",
    "raw_source",
    "source_zip",
    "results",
    "history",
    "user-data",
}

TEXT_SUFFIXES = {
    ".css",
    ".html",
    ".json",
    ".md",
    ".py",
    ".ts",
    ".tsx",
    ".txt",
    ".yml",
    ".yaml",
}

PATTERNS = {
    "email": re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}"),
    "student_or_school_account": re.compile(
        r"(學號|學生證|student[_ -]?id|school[_ -]?account|校務帳號|帳號).{0,32}[A-Za-z]?\d{6,}",
        re.IGNORECASE,
    ),
    "attempt_or_cmid": re.compile(
        r"(\b(attemptid|cmid|courseid|sesskey)\s*[=:]\s*[\w-]+|\battempt\s+id\s*[=:]\s*[\w-]+)",
        re.IGNORECASE,
    ),
    "moodle_ilearn_url": re.compile(r"https?://[^\s\"')]*(moodle|ilearn|fcu\.edu|course|mod/quiz)[^\s\"')]*", re.IGNORECASE),
    "local_absolute_path": re.compile(r"\b[A-Z]:\\(?:Users|Documents and Settings)\\[^\n\r\"']+", re.IGNORECASE),
    "private_folder_reference": re.compile(
        r"(private_source|raw_source|source_zip|All_Lab_Q&A\.zip|作答回顧 _ iLearn_files|kirchhoff_review_site\.zip|統籌考\.zip|Web_test_myself\.zip)",
        re.IGNORECASE,
    ),
}

ALLOW_PRIVATE_REFERENCE_FILES = {
    ".gitignore",
    "README.md",
    "public/questions.json",
    "scripts/privacy_scan.py",
}


def is_public_candidate(path: Path) -> bool:
    rel = path.relative_to(ROOT)
    if rel.parts[0] in SKIP_DIRS:
        return False
    if rel.parts[0] in PUBLIC_DIRS:
        return True
    return rel.as_posix() in PUBLIC_FILES


def should_scan(path: Path) -> bool:
    return path.is_file() and is_public_candidate(path) and path.suffix.lower() in TEXT_SUFFIXES


def collect_public_artifact_findings() -> list[str]:
    findings: list[str] = []
    private_markers = {"private_source", "raw_source", "source_zip", "作答回顧 _ iLearn_files"}

    for path in ROOT.rglob("*"):
        rel = path.relative_to(ROOT)
        if not rel.parts or rel.parts[0] in SKIP_DIRS:
            continue
        if not is_public_candidate(path):
            continue

        rel_posix = rel.as_posix()
        if path.is_file() and path.suffix.lower() == ".zip":
            findings.append(f"{rel_posix}: public_zip_artifact")
        if any(part in private_markers for part in rel.parts):
            findings.append(f"{rel_posix}: raw_or_private_source_in_public_area")

    return findings


def collect_tracked_artifact_findings() -> tuple[list[str], str]:
    command = ["git", "-C", str(ROOT), "ls-files", "-z"]
    completed = subprocess.run(command, capture_output=True, check=False)
    if completed.returncode != 0:
        message = completed.stderr.decode("utf-8", errors="ignore").strip()
        return [], message or "git ls-files is unavailable"

    tracked = completed.stdout.decode("utf-8", errors="ignore").split("\0")
    blocked_parts = {"private_source", "raw_source", "source_zip", "dist", "node_modules"}
    blocked_names = {
        "All_Lab_Q&A.zip",
        "作答回顧 _ iLearn_files.zip",
        "kirchhoff_review_site.zip",
        "統籌考.zip",
    }
    findings: list[str] = []
    for item in tracked:
        if not item:
            continue
        path = Path(item)
        if path.suffix.lower() == ".zip" or path.name in blocked_names or any(part in blocked_parts for part in path.parts):
            findings.append(f"{item}: tracked_private_or_generated_artifact")
    return findings, ""


def main() -> int:
    findings: list[str] = []

    findings.extend(collect_public_artifact_findings())

    for path in ROOT.rglob("*"):
        if not should_scan(path):
            continue

        text = path.read_text(encoding="utf-8", errors="ignore")
        rel = path.relative_to(ROOT).as_posix()
        for label, pattern in PATTERNS.items():
            if label == "private_folder_reference" and (rel in ALLOW_PRIVATE_REFERENCE_FILES or rel.startswith("scripts/")):
                continue

            for match in pattern.finditer(text):
                line_no = text.count("\n", 0, match.start()) + 1
                excerpt = match.group(0).replace("\n", " ")[:160]
                findings.append(f"{rel}:{line_no}: {label}: {excerpt}")

    tracked_findings, git_warning = collect_tracked_artifact_findings()
    findings.extend(tracked_findings)

    if findings:
        print("Potential privacy findings:")
        for finding in findings:
            print(finding)
        return 1

    if git_warning:
        print(f"Git tracked-file check skipped: {git_warning}")
    print("Privacy scan passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

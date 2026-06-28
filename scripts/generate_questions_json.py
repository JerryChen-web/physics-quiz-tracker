from __future__ import annotations

import json
import shutil
from collections import Counter
from pathlib import Path

from build_question_assets import build_assets


ROOT = Path(__file__).resolve().parents[1]
QUESTIONS_JSON = ROOT / "public" / "questions.json"
QUESTIONS_BACKUP_JSON = ROOT / "public" / "questions.backup.json"
REPORT_JSON = ROOT / "scripts" / "report.json"


def main() -> int:
    if QUESTIONS_JSON.exists():
        shutil.copy2(QUESTIONS_JSON, QUESTIONS_BACKUP_JSON)
        print(f"Backed up {QUESTIONS_JSON} to {QUESTIONS_BACKUP_JSON}")

    questions = build_assets()
    QUESTIONS_JSON.write_text(json.dumps(questions, ensure_ascii=False, indent=2), encoding="utf-8")

    counts = Counter(question["chapterId"] for question in questions)
    auto_gradable = sum(1 for question in questions if question.get("isAutoGradable") is True)
    self_check = sum(
        1
        for question in questions
        if question.get("isAutoGradable") is False
        and str(question.get("officialAnswerText") or "").strip()
        and question.get("needsAnswerReview") is not True
    )
    pending_answers = sum(
        1
        for question in questions
        if question.get("needsAnswerReview") is True or not str(question.get("officialAnswerText") or "").strip()
    )
    image_reviews = sum(1 for question in questions if question["needsImageReview"])

    print(f"Wrote {QUESTIONS_JSON}")
    print(f"Report: {REPORT_JSON}")
    print(f"Total questions: {len(questions)}")
    print(f"Auto-gradable questions: {auto_gradable}")
    print(f"Official-answer self-check questions: {self_check}")
    print(f"Questions truly needing official answers: {pending_answers}")
    print(f"Questions needing image review: {image_reviews}")
    for chapter_id, count in sorted(counts.items()):
        print(f"{chapter_id}: {count}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

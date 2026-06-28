from __future__ import annotations

import json
from collections import Counter
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
QUESTIONS_JSON = ROOT / "public" / "questions.json"
REPORT_JSON = ROOT / "scripts" / "report.json"


REQUIRED_FIELDS = {
    "id",
    "chapterId",
    "chapterTitle",
    "type",
    "questionText",
    "questionImage",
    "choices",
    "answer",
    "isAutoGradable",
    "officialAnswerType",
    "officialAnswerText",
    "officialAnswerSource",
    "difficulty",
    "tags",
    "needsAnswerReview",
    "needsTypeReview",
    "needsImageReview",
}

QUESTION_TYPES = {"single", "multiple", "self_check"}
OFFICIAL_ANSWER_TYPES = {
    "choice",
    "text",
    "numeric",
    "calculation",
    "matching",
    "drag_drop",
    "ordering",
    "image_label",
    "self_check",
    "unknown",
}


def has_official_answer_text(question: dict) -> bool:
    return bool(str(question.get("officialAnswerText") or "").strip())


def is_pending_answer(question: dict) -> bool:
    return question.get("needsAnswerReview") is True or not has_official_answer_text(question)


def is_self_check(question: dict) -> bool:
    return (
        question.get("isAutoGradable") is False
        and has_official_answer_text(question)
        and question.get("needsAnswerReview") is not True
    )


def load_json(path: Path) -> object:
    with path.open("r", encoding="utf-8") as handle:
        return json.load(handle)


def main() -> int:
    questions = load_json(QUESTIONS_JSON)
    if not isinstance(questions, list):
        raise RuntimeError("public/questions.json must contain an array.")

    ids: set[str] = set()
    errors: list[str] = []
    chapter_counts: Counter[str] = Counter()

    for index, question in enumerate(questions, start=1):
        if not isinstance(question, dict):
            errors.append(f"Question #{index} is not an object.")
            continue

        missing = REQUIRED_FIELDS - set(question)
        if missing:
            errors.append(f"{question.get('id', index)} missing fields: {', '.join(sorted(missing))}")

        question_id = str(question.get("id", ""))
        if not question_id:
            errors.append(f"Question #{index} has empty id.")
        elif question_id in ids:
            errors.append(f"Duplicate question id: {question_id}")
        ids.add(question_id)

        if question.get("type") not in QUESTION_TYPES:
            errors.append(f"{question_id} has invalid type: {question.get('type')}")

        if not isinstance(question.get("isAutoGradable"), bool):
            errors.append(f"{question_id} isAutoGradable must be a boolean.")

        if question.get("officialAnswerType") not in OFFICIAL_ANSWER_TYPES:
            errors.append(f"{question_id} has invalid officialAnswerType: {question.get('officialAnswerType')}")

        if not isinstance(question.get("officialAnswerText"), str):
            errors.append(f"{question_id} officialAnswerText must be a string.")

        if not isinstance(question.get("officialAnswerSource"), str):
            errors.append(f"{question_id} officialAnswerSource must be a string.")

        choices = question.get("choices")
        answer = question.get("answer")
        if not isinstance(choices, list) or not all(isinstance(choice, str) for choice in choices):
            errors.append(f"{question_id} choices must be a string array.")
            choices = []
        if not isinstance(answer, list) or not all(isinstance(choice, str) for choice in answer):
            errors.append(f"{question_id} answer must be a string array.")
            answer = []

        unknown_answers = sorted(set(answer) - set(choices))
        if unknown_answers:
            errors.append(f"{question_id} answer has choices not present in choices: {unknown_answers}")

        is_auto_gradable = question.get("isAutoGradable") is True
        if is_auto_gradable:
            if question.get("type") not in {"single", "multiple"}:
                errors.append(f"{question_id} is auto-gradable but type is not single/multiple.")
            if not answer:
                errors.append(f"{question_id} is auto-gradable but answer is empty.")
            if question.get("officialAnswerType") != "choice":
                errors.append(f"{question_id} is auto-gradable but officialAnswerType is not choice.")
            if not has_official_answer_text(question):
                errors.append(f"{question_id} is auto-gradable but officialAnswerText is empty.")
            if question.get("needsAnswerReview") is True:
                errors.append(f"{question_id} is auto-gradable but still needsAnswerReview.")
        else:
            if question.get("type") != "self_check":
                errors.append(f"{question_id} is not auto-gradable but type is not self_check.")
            if answer:
                errors.append(f"{question_id} is self-check/pending but answer is not empty.")

        if "reviewNote" in question and not isinstance(question.get("reviewNote"), str):
            errors.append(f"{question_id} reviewNote must be a string when present.")

        image = str(question.get("questionImage") or "").lstrip("/")
        if image and not (ROOT / "public" / image).exists():
            errors.append(f"{question_id} image missing: {image}")

        chapter_counts[str(question.get("chapterId", ""))] += 1

    if REPORT_JSON.exists():
        report = load_json(REPORT_JSON)
        if isinstance(report, dict):
            report_total = report.get("includedQuestions")
            if report_total != len(questions):
                errors.append(f"report includedQuestions={report_total}, questions={len(questions)}")
        else:
            errors.append("scripts/report.json must contain an object.")

    auto_gradable = sum(1 for question in questions if isinstance(question, dict) and question.get("isAutoGradable") is True)
    self_check = sum(1 for question in questions if isinstance(question, dict) and is_self_check(question))
    pending = sum(1 for question in questions if isinstance(question, dict) and is_pending_answer(question))
    if auto_gradable + self_check + pending != len(questions):
        errors.append(
            "Question classification mismatch: "
            f"autoGradable={auto_gradable}, selfCheck={self_check}, pending={pending}, total={len(questions)}"
        )

    if errors:
        print("Public data validation failed:")
        for error in errors:
            print(f"- {error}")
        return 1

    print("Public data validation passed.")
    print(f"Questions: {len(questions)}")
    print(f"Auto-gradable: {auto_gradable}")
    print(f"Official-answer self-check: {self_check}")
    print(f"Pending official answers: {pending}")
    print(f"needsAnswerReview: {sum(1 for question in questions if question.get('needsAnswerReview') is True)}")
    print(f"Chapters: {len(chapter_counts)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

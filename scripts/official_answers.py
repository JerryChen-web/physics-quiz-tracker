from __future__ import annotations

import re
import zipfile
from dataclasses import dataclass, field
from difflib import SequenceMatcher
from io import BytesIO
from pathlib import Path, PurePosixPath
from xml.etree import ElementTree


WORD_NS = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
REL_NS = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"

LETTERS = list("ABCDEFGHIJKLMNOPQRSTUVWXYZ")

LAB_TO_CHAPTER = {
    15: "lab15_16_resistor_capacitor",
    16: "lab15_16_resistor_capacitor",
    17: "lab17_kirchhoff",
    18: "lab18_oscilloscope",
    19: "lab19_ac_circuit",
    20: "lab20_rlc_resonance",
    21: "lab21_magnetic_field",
    22: "lab22_pasco_induction",
    23: "lab23_malus_law",
    24: "lab24_brewster_angle",
    25: "lab25_slm_grating",
    26: "lab26_light_intensity_slm",
    27: "lab27_slit_diffraction_interference",
}

MANUAL_REVIEW_NOTE = "此題可能為填空 / 配對 / 拖放 / 排序題，需要人工轉換。"
OFFICIAL_ANSWER_SOURCE = "All_Lab_Q&A.zip"


@dataclass(frozen=True)
class OfficialAnswerRecord:
    source_docx: str
    chapter_id: str
    question_number: int
    question_text: str
    raw_answer: str
    answer_parts: list[str]
    non_choice_reason: str
    media_count: int

    @property
    def is_non_choice(self) -> bool:
        return bool(self.non_choice_reason)


@dataclass(frozen=True)
class OfficialDocxSummary:
    source_docx: str
    chapter_id: str
    extracted_questions: int
    media_count: int


@dataclass
class OfficialAnswerCatalog:
    source_zip: str
    read_success: bool
    docx_files: list[str] = field(default_factory=list)
    docx_summaries: list[OfficialDocxSummary] = field(default_factory=list)
    records: list[OfficialAnswerRecord] = field(default_factory=list)
    error: str = ""

    def by_chapter(self) -> dict[str, list[OfficialAnswerRecord]]:
        grouped: dict[str, list[OfficialAnswerRecord]] = {}
        for record in self.records:
            grouped.setdefault(record.chapter_id, []).append(record)
        return grouped


@dataclass(frozen=True)
class OfficialMatch:
    record: OfficialAnswerRecord
    score: float
    text_score: float
    option_score: float
    order_score: float
    ambiguous: bool = False


@dataclass(frozen=True)
class AnswerMapping:
    answer: list[str]
    question_type: str
    note: str


def official_answer_type_for(moodle_type: str, question_text: str, raw_answer: str) -> str:
    combined = clean_text(f"{question_text} {raw_answer}")
    moodle_type = moodle_type.lower()

    if moodle_type == "match" or "→" in combined or "配對" in combined or "對應" in combined:
        return "matching"
    if moodle_type in {"ddmarker", "ddimageortext"}:
        return "image_label"
    if moodle_type in {"ddwtos", "gapselect"}:
        return "text"
    if "排序" in combined or "順序" in combined:
        return "ordering"
    if "拖放" in combined or "拖曳" in combined or "放置" in combined:
        return "drag_drop"
    if "計算" in combined or "公式" in combined:
        return "calculation"

    answer = clean_text(raw_answer)
    numeric_tokens = re.findall(r"[-+]?\d+(?:\.\d+)?", answer)
    if answer and numeric_tokens and len("".join(numeric_tokens)) >= max(1, len(re.sub(r"[^A-Za-z0-9]", "", answer)) // 2):
        return "numeric"
    if answer:
        return "text"
    return "unknown"


def review_note_for_answer_type(answer_type: str, has_answer: bool, reason: str = "") -> str:
    if not has_answer:
        if reason == "official-answer-empty":
            return "此題在官方來源中未抽出 ANS 文字，暫列為真正待補答案。"
        return "此題尚未建立可核對的官方答案文字，暫列為真正待補答案。"

    notes = {
        "numeric": "此題為數值題，有官方標準答案，但目前不納入自動評分。",
        "calculation": "此題為計算題，有官方標準答案，但目前不納入自動評分。",
        "matching": "此題為配對題，有官方標準答案，但目前不納入自動評分。",
        "drag_drop": "此題為拖放題，有官方標準答案，但目前不納入自動評分。",
        "ordering": "此題為排序題，有官方標準答案，但目前不納入自動評分。",
        "image_label": "此題為圖片標示題，有官方標準答案，但目前不納入自動評分。",
        "text": "此題有官方標準答案，但不屬於可自動評分選擇題，請自行核對。",
        "self_check": "此題有官方標準答案，但目前不納入自動評分，請自行核對。",
        "unknown": "此題有官方標準答案，但答案型態仍需人工確認，請自行核對。",
    }
    return notes.get(answer_type, notes["self_check"])


def clean_text(value: str) -> str:
    text = value.replace("\u00a0", " ").replace("\u200b", "")
    text = re.sub(r"\s+", " ", text).strip()
    return text


def normalize_for_match(value: str) -> str:
    text = clean_text(value).lower()
    text = re.sub(r"blank\s+\d+\s*試題\d+", "填空", text, flags=re.IGNORECASE)
    text = re.sub(r"答案\s*\d+\s*試題\d+\s*選擇\.\.\.", "答案", text)
    return re.sub(r"[\s,，。:：;；、()（）\[\]{}<>《》\"'`~！!?.？％%_/\\-]+", "", text)


def _paragraph_text(paragraph: ElementTree.Element) -> str:
    parts: list[str] = []
    for node in paragraph.iter():
        if node.tag == WORD_NS + "t":
            parts.append(node.text or "")
        elif node.tag == WORD_NS + "tab":
            parts.append("\t")
        elif node.tag == WORD_NS + "br":
            parts.append("\n")
    return clean_text("".join(parts))


def _paragraph_has_media(paragraph: ElementTree.Element) -> bool:
    for node in paragraph.iter():
        if node.tag.endswith("}drawing") or node.tag.endswith("}pict") or node.get(REL_NS + "embed"):
            return True
    return False


def _chapter_from_docx_name(name: str) -> str:
    match = re.search(r"Lab\s*(\d+)", name, re.IGNORECASE)
    if not match:
        return ""
    return LAB_TO_CHAPTER.get(int(match.group(1)), "")


def _answer_parts(raw_answer: str) -> list[str]:
    answer = clean_text(raw_answer)
    if not answer:
        return []

    bracketed = [clean_text(part) for part in re.findall(r"\[([^\]]+)\]", answer)]
    if bracketed:
        return [part for part in bracketed if part]

    lines = [clean_text(line) for line in raw_answer.splitlines()]
    lines = [line for line in lines if line and not re.fullmatch(r"ANS\s*:?", line, flags=re.IGNORECASE)]
    if len(lines) > 1:
        return lines

    split = [clean_text(part) for part in re.split(r"[,，、；;]\s*", answer) if clean_text(part)]
    return split if len(split) > 1 else [answer]


def _manual_reason(question_text: str, raw_answer: str, answer_parts: list[str]) -> str:
    combined = f"{question_text}\n{raw_answer}"
    if not clean_text(raw_answer):
        return "official-answer-empty"

    markers = [
        "填空",
        "_____",
        "________",
        "拖放",
        "拖曳",
        "放置",
        "標示",
        "對應",
        "配對",
        "排序",
        "空格",
        "橘色區塊",
        "虛線",
        "底下的名稱",
        "請將",
    ]
    if any(marker in combined for marker in markers):
        return "non-choice-interaction"

    if len(answer_parts) > 1 and any("=" in part for part in answer_parts):
        return "structured-fill-in"

    return ""


def _split_records(source_docx: str, chapter_id: str, paragraphs: list[tuple[str, bool]]) -> list[OfficialAnswerRecord]:
    starts: list[tuple[int, int]] = []
    for index, (text, _) in enumerate(paragraphs):
        match = re.match(r"^試題\s*(\d+).*配分", text)
        if match:
            starts.append((index, int(match.group(1))))

    records: list[OfficialAnswerRecord] = []
    for start_index, question_number in starts:
        next_start = next((item[0] for item in starts if item[0] > start_index), len(paragraphs))
        segment = paragraphs[start_index:next_start]
        texts = [text for text, _ in segment if text]
        answer_index = next(
            (index for index, text in enumerate(texts) if re.match(r"^ANS\s*:?", text, flags=re.IGNORECASE)),
            -1,
        )
        if answer_index < 0:
            question_lines = texts[1:]
            answer_lines: list[str] = []
        else:
            question_lines = texts[1:answer_index]
            answer_head = re.sub(r"^ANS\s*:?\s*", "", texts[answer_index], flags=re.IGNORECASE).strip()
            answer_lines = ([answer_head] if answer_head else []) + texts[answer_index + 1 :]

        question_text = clean_text("\n".join(question_lines))
        raw_answer = "\n".join(answer_lines).strip()
        parts = _answer_parts(raw_answer)
        records.append(
            OfficialAnswerRecord(
                source_docx=source_docx,
                chapter_id=chapter_id,
                question_number=question_number,
                question_text=question_text,
                raw_answer=raw_answer,
                answer_parts=parts,
                non_choice_reason=_manual_reason(question_text, raw_answer, parts),
                media_count=sum(1 for _, has_media in segment if has_media),
            )
        )
    return records


def load_official_answer_catalog(zip_path: Path) -> OfficialAnswerCatalog:
    catalog = OfficialAnswerCatalog(source_zip=zip_path.name, read_success=False)
    if not zip_path.exists():
        catalog.error = f"Missing official answer zip: {zip_path.name}"
        return catalog

    try:
        with zipfile.ZipFile(zip_path) as archive:
            docx_files = sorted(
                name
                for name in archive.namelist()
                if name.lower().endswith(".docx")
                and not name.startswith("__MACOSX/")
                and not PurePosixPath(name).name.startswith("._")
            )
            catalog.docx_files = docx_files
            for docx_name in docx_files:
                chapter_id = _chapter_from_docx_name(docx_name)
                if not chapter_id:
                    continue
                with zipfile.ZipFile(BytesIO(archive.read(docx_name))) as docx:
                    document = ElementTree.fromstring(docx.read("word/document.xml"))
                    media_count = len([name for name in docx.namelist() if name.startswith("word/media/")])

                paragraphs = [
                    (_paragraph_text(paragraph), _paragraph_has_media(paragraph))
                    for paragraph in document.iter(WORD_NS + "p")
                ]
                paragraphs = [(text, has_media) for text, has_media in paragraphs if text or has_media]
                records = _split_records(PurePosixPath(docx_name).name, chapter_id, paragraphs)
                catalog.records.extend(records)
                catalog.docx_summaries.append(
                    OfficialDocxSummary(
                        source_docx=PurePosixPath(docx_name).name,
                        chapter_id=chapter_id,
                        extracted_questions=len(records),
                        media_count=media_count,
                    )
                )
        catalog.read_success = True
        return catalog
    except Exception as exc:
        catalog.error = str(exc)
        return catalog


def _text_similarity(left: str, right: str) -> float:
    left_norm = normalize_for_match(left)[:1200]
    right_norm = normalize_for_match(right)[:1200]
    if not left_norm or not right_norm:
        return 0.0
    if left_norm in right_norm or right_norm in left_norm:
        shorter = min(len(left_norm), len(right_norm))
        longer = max(len(left_norm), len(right_norm))
        return max(0.72, shorter / longer)
    return SequenceMatcher(None, left_norm, right_norm).ratio()


def _option_overlap(option_texts: list[str], official_text: str) -> float:
    option_norms = [normalize_for_match(option) for option in option_texts if normalize_for_match(option)]
    if not option_norms:
        return 0.0
    official_norm = normalize_for_match(official_text)
    hits = sum(1 for option in option_norms if option and (option in official_norm or official_norm in option))
    return hits / len(option_norms)


def find_official_match(
    question_text: str,
    option_texts: list[str],
    question_index: int,
    candidates: list[OfficialAnswerRecord],
) -> OfficialMatch | None:
    scored: list[OfficialMatch] = []
    for record in candidates:
        official_text = f"{record.question_text}\n{record.raw_answer}"
        text_score = _text_similarity(question_text, record.question_text)
        option_score = _option_overlap(option_texts, official_text)
        order_score = max(0.0, 1.0 - abs(question_index - record.question_number) / 5)
        score = (text_score * 0.62) + (option_score * 0.2) + (order_score * 0.18)
        scored.append(OfficialMatch(record, score, text_score, option_score, order_score))

    if not scored:
        return None

    scored.sort(key=lambda item: item.score, reverse=True)
    best = scored[0]
    second_score = scored[1].score if len(scored) > 1 else 0.0
    ambiguous = best.score - second_score < 0.045 and second_score >= 0.55

    if best.score >= 0.76 or (best.score >= 0.58 and not ambiguous):
        return OfficialMatch(
            best.record,
            best.score,
            best.text_score,
            best.option_score,
            best.order_score,
            ambiguous=ambiguous,
        )
    return None


def _match_answer_part_to_option(part: str, option_texts: list[str]) -> str | None:
    part_norm = normalize_for_match(part)
    if not part_norm:
        return None

    letter_match = re.fullmatch(r"[A-Za-z]", part.strip())
    if letter_match:
        letter = part.strip().upper()
        return letter if LETTERS.index(letter) < len(option_texts) else None

    matches: list[tuple[int, float]] = []
    for index, option in enumerate(option_texts):
        option_norm = normalize_for_match(option)
        if not option_norm:
            continue
        score = 0.0
        if part_norm == option_norm:
            score = 1.0
        elif part_norm in option_norm or option_norm in part_norm:
            score = min(len(part_norm), len(option_norm)) / max(len(part_norm), len(option_norm))
        else:
            score = SequenceMatcher(None, part_norm, option_norm).ratio()
        if score >= 0.82:
            matches.append((index, score))

    matches.sort(key=lambda item: item[1], reverse=True)
    if not matches:
        return None
    if len(matches) > 1 and matches[0][1] - matches[1][1] < 0.08:
        return None
    return LETTERS[matches[0][0]]


def map_official_answer(record: OfficialAnswerRecord, option_texts: list[str]) -> AnswerMapping:
    if record.is_non_choice:
        return AnswerMapping([], "single", MANUAL_REVIEW_NOTE)
    if not option_texts:
        return AnswerMapping([], "single", MANUAL_REVIEW_NOTE)
    if not record.answer_parts:
        return AnswerMapping([], "single", MANUAL_REVIEW_NOTE)

    mapped: list[str] = []
    for part in record.answer_parts:
        letter = _match_answer_part_to_option(part, option_texts)
        if letter is None:
            return AnswerMapping([], "single", "官方答案文字無法可靠對應到 A/B/C/D/E，需人工確認。")
        mapped.append(letter)

    answer = sorted(set(mapped), key=LETTERS.index)
    return AnswerMapping(answer, "multiple" if len(answer) > 1 else "single", "")


def catalog_to_report(catalog: OfficialAnswerCatalog) -> dict:
    return {
        "sourceZip": catalog.source_zip,
        "readSuccess": catalog.read_success,
        "error": catalog.error,
        "docxFiles": catalog.docx_files,
        "docxSummaries": [
            {
                "sourceDocx": summary.source_docx,
                "chapterId": summary.chapter_id,
                "extractedQuestions": summary.extracted_questions,
                "mediaCount": summary.media_count,
            }
            for summary in catalog.docx_summaries
        ],
        "extractedQuestionCount": len(catalog.records),
    }

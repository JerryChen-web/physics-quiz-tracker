from __future__ import annotations

import base64
import hashlib
import json
import re
import shutil
from collections import Counter
from dataclasses import dataclass
from html import unescape
from pathlib import Path
from typing import Iterable

from lxml import html
from PIL import Image, ImageDraw, ImageFont, ImageOps

from official_answers import (
    OFFICIAL_ANSWER_SOURCE,
    catalog_to_report,
    find_official_match,
    load_official_answer_catalog,
    map_official_answer,
    official_answer_type_for,
    review_note_for_answer_type,
)


ROOT = Path(__file__).resolve().parents[1]
SOURCE_PARENT = ROOT / "private_source"
PUBLIC_QUESTIONS = ROOT / "public" / "questions"
ASSET_MANIFEST = ROOT / "scripts" / ".question_assets.json"
REPORT_PATH = ROOT / "scripts" / "report.json"
REFERENCE_ZIP = ROOT / "kirchhoff_review_site.zip"
ILEARN_REVIEW_ZIP = ROOT / "作答回顧 _ iLearn_files.zip"
OFFICIAL_ANSWER_ZIP = ROOT / "All_Lab_Q&A.zip"

LETTERS = list("ABCDEFGHIJKLMNOPQRSTUVWXYZ")
TEXT_IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp"}


@dataclass(frozen=True)
class ChapterInfo:
    html_prefix: str
    slug: str
    title: str
    tags: list[str]


CHAPTERS: list[ChapterInfo] = [
    ChapterInfo("html_15", "lab15_16_resistor_capacitor", "Lab15&16 電阻電容", ["resistor", "capacitor"]),
    ChapterInfo("html_17", "lab17_kirchhoff", "Lab17 克希荷夫定律", ["kirchhoff"]),
    ChapterInfo("html_18", "lab18_oscilloscope", "Lab18 示波器", ["oscilloscope"]),
    ChapterInfo("html_19", "lab19_ac_circuit", "Lab19 基本交流電路", ["ac-circuit"]),
    ChapterInfo("html_20", "lab20_rlc_resonance", "Lab20 RLC串聯共振", ["rlc", "resonance"]),
    ChapterInfo("html_21", "lab21_magnetic_field", "Lab21 量測磁場", ["magnetic-field"]),
    ChapterInfo("html_22", "lab22_pasco_induction", "Lab22 Pasco電磁感應", ["induction"]),
    ChapterInfo("html_23", "lab23_malus_law", "Lab23 馬呂士定律", ["malus-law"]),
    ChapterInfo("html_24", "lab24_brewster_angle", "Lab24 布魯斯特角", ["brewster-angle"]),
    ChapterInfo("html_25", "lab25_slm_grating", "Lab25 SLM儀器介紹及光柵繞射", ["slm", "grating"]),
    ChapterInfo("html_26", "lab26_light_intensity_slm", "Lab26 光強度量測-SLM", ["light-intensity", "slm"]),
    ChapterInfo("html_27", "lab27_slit_diffraction_interference", "Lab27 狹縫繞射與干涉-SLM", ["diffraction", "interference", "slm"]),
    ChapterInfo("html_小考", "quiz0623_mixed", "小考", ["mixed"]),
]


def _class_xpath(class_name: str) -> str:
    return f'contains(concat(" ", normalize-space(@class), " "), " {class_name} ")'


def _node_text(node: html.HtmlElement | None) -> str:
    if node is None:
        return ""
    return clean_text(node.text_content())


def clean_text(value: str) -> str:
    text = unescape(value or "")
    text = text.replace("\u00a0", " ")
    text = text.replace("\u200b", "")
    text = re.sub(r"\s+", " ", text).strip()
    text = re.sub(r"Blank\s+\d+\s+試題\d+", "[填空]", text)
    text = re.sub(r"答案\s*\d+\s*試題\d+\s*選擇\.\.\.", "答案：", text)
    text = re.sub(r"請選擇一個答案：", "", text)
    return text.strip()


def slug_for_folder(folder_name: str) -> ChapterInfo:
    for chapter in CHAPTERS:
        if folder_name.startswith(chapter.html_prefix):
            return chapter
    safe = re.sub(r"[^A-Za-z0-9]+", "_", folder_name).strip("_").lower()
    return ChapterInfo(folder_name, safe or "chapter", re.sub(r"^html_", "", folder_name), ["physics"])


def source_root() -> Path:
    candidates = [path for path in SOURCE_PARENT.iterdir() if path.is_dir() and "iLearn_files" in path.name]
    if not candidates:
        raise RuntimeError("Run npm.cmd run ingest before generating questions.")
    return sorted(candidates, key=lambda path: path.name)[0]


def quiz_type_from_classes(class_value: str) -> str:
    ignored = {
        "que",
        "deferredfeedback",
        "correct",
        "incorrect",
        "partiallycorrect",
        "notanswered",
        "answersaved",
        "complete",
        "incomplete",
    }
    for name in class_value.split():
        if name in ignored or name.endswith("-readonly") or name.startswith("qtype_"):
            continue
        return name
    return "unknown"


def option_nodes(question_node: html.HtmlElement) -> list[html.HtmlElement]:
    return question_node.xpath(
        f'.//*[{_class_xpath("answer")}]'
        f'//*[self::div][{_class_xpath("r0")} or {_class_xpath("r1")}]'
    )


def strip_option_prefix(text: str) -> str:
    text = clean_text(text)
    text = re.sub(r"^[a-zA-Z]\s*[\.\)、)]\s*", "", text)
    return text.strip()


def normalize_for_match(text: str) -> str:
    text = strip_option_prefix(text).lower()
    text = re.sub(r"^正確答案(是)?[:：]\s*", "", text)
    text = re.sub(r"[\s,，。:：;；、()（）\\[\\]{}<>《》\"'`~！!?.？％%]+", "", text)
    return text


def right_answer_text(question_node: html.HtmlElement) -> str:
    nodes = question_node.xpath(f'.//*[{_class_xpath("rightanswer")}]')
    if not nodes:
        return ""
    return re.sub(r"^正確答案(是)?[:：]\s*", "", _node_text(nodes[0])).strip()


def parse_multichoice(question_node: html.HtmlElement) -> tuple[str, list[str], list[str], bool]:
    options = [strip_option_prefix(_node_text(node)) or "圖片選項" for node in option_nodes(question_node)]
    choices = LETTERS[: len(options)]

    correct_indexes = [
        index
        for index, node in enumerate(option_nodes(question_node))
        if " correct " in f" {node.get('class') or ''} "
    ]

    if not correct_indexes:
        right = right_answer_text(question_node)
        right_parts = [normalize_for_match(part) for part in re.split(r"[,，]", right) if part.strip()]
        right_norm = normalize_for_match(right)
        for index, option in enumerate(options):
            option_norm = normalize_for_match(option)
            if not option_norm:
                continue
            if option_norm in right_parts or option_norm == right_norm or option_norm in right_norm:
                correct_indexes.append(index)

    inputs = question_node.xpath(
        f'.//*[{_class_xpath("answer")}]//input[@type="checkbox" or @type="radio"]'
    )
    is_multiple = bool(inputs and inputs[0].get("type") == "checkbox") or len(correct_indexes) > 1
    answer = [LETTERS[index] for index in correct_indexes if index < len(LETTERS)]
    return ("multiple" if is_multiple else "single"), choices, answer, bool(answer)


def referenced_content_images(question_node: html.HtmlElement, html_file: Path) -> list[Image.Image]:
    images: list[Image.Image] = []
    seen_hashes: set[str] = set()
    for image_node in question_node.xpath(".//img"):
        src = image_node.get("src") or ""
        src_lower = src.lower()
        if any(token in src_lower for token in ["crosshairs", "brokenfile", "favicon", "spacer", "icon"]):
            continue
        loaded = load_referenced_image(src, html_file)
        if loaded is None:
            continue
        width, height = loaded.size
        if width < 36 or height < 36:
            continue
        digest = hashlib.sha1(loaded.tobytes()).hexdigest()
        if digest in seen_hashes:
            continue
        seen_hashes.add(digest)
        images.append(loaded)
    return images[:6]


def option_image_lists(question_node: html.HtmlElement, html_file: Path) -> list[list[Image.Image]]:
    return [referenced_content_images(node, html_file)[:2] for node in option_nodes(question_node)]


def load_referenced_image(src: str, html_file: Path) -> Image.Image | None:
    try:
        if src.startswith("data:image/"):
            _, payload = src.split(",", 1)
            from io import BytesIO

            return Image.open(BytesIO(base64.b64decode(payload))).convert("RGB")

        rel = src.split("#", 1)[0].split("?", 1)[0]
        if not rel:
            return None
        path = (html_file.parent / rel.replace("./", "", 1)).resolve()
        if path.suffix.lower() not in TEXT_IMAGE_EXTENSIONS or not path.exists():
            return None
        return Image.open(path).convert("RGB")
    except Exception:
        return None


def font_path(candidates: Iterable[str]) -> str | None:
    for candidate in candidates:
        path = Path(candidate)
        if path.exists():
            return str(path)
    return None


def load_font(size: int, bold: bool = False) -> ImageFont.ImageFont:
    if bold:
        candidate = font_path(
            [
                "C:/Windows/Fonts/msjhbd.ttc",
                "C:/Windows/Fonts/NotoSansCJK-Bold.ttc",
                "C:/Windows/Fonts/mingliub.ttc",
            ]
        )
    else:
        candidate = font_path(
            [
                "C:/Windows/Fonts/msjh.ttc",
                "C:/Windows/Fonts/NotoSansCJK-Regular.ttc",
                "C:/Windows/Fonts/mingliu.ttc",
            ]
        )
    if candidate:
        return ImageFont.truetype(candidate, size=size)
    return ImageFont.load_default()


def wrap_text(draw: ImageDraw.ImageDraw, text: str, font: ImageFont.ImageFont, max_width: int) -> list[str]:
    lines: list[str] = []
    for paragraph in re.split(r"(?<=。)|(?<=？)|(?<=！)|\n", text):
        paragraph = paragraph.strip()
        if not paragraph:
            continue
        line = ""
        for char in paragraph:
            candidate = f"{line}{char}"
            if line and draw.textlength(candidate, font=font) > max_width:
                lines.append(line)
                line = char
            else:
                line = candidate
        if line:
            lines.append(line)
    return lines or [""]


def draw_wrapped(
    draw: ImageDraw.ImageDraw,
    xy: tuple[int, int],
    text: str,
    font: ImageFont.ImageFont,
    fill: str,
    max_width: int,
    line_gap: int = 8,
) -> int:
    x, y = xy
    for line in wrap_text(draw, text, font, max_width):
        draw.text((x, y), line, font=font, fill=fill)
        bbox = draw.textbbox((x, y), line or " ", font=font)
        y += bbox[3] - bbox[1] + line_gap
    return y


def paste_content_images(canvas: Image.Image, y: int, source_images: list[Image.Image]) -> int:
    if not source_images:
        return y
    draw = ImageDraw.Draw(canvas)
    font = load_font(21, bold=True)
    draw.text((54, y), "題目附圖", font=font, fill="#6e4b29")
    y += 38
    x_positions = [54, 562]
    row_height = 0
    for index, image in enumerate(source_images):
        column = index % 2
        if column == 0 and index > 0:
            y += row_height + 18
            row_height = 0
        thumbnail = ImageOps.contain(image, (460, 280), method=Image.Resampling.LANCZOS)
        x = x_positions[column]
        canvas.paste(thumbnail, (x, y))
        draw.rounded_rectangle(
            (x - 1, y - 1, x + thumbnail.width + 1, y + thumbnail.height + 1),
            radius=8,
            outline="#d7cdbd",
            width=2,
        )
        row_height = max(row_height, thumbnail.height)
    return y + row_height + 34


def create_question_card(
    target: Path,
    chapter_title: str,
    question_number: int,
    moodle_type: str,
    question_text: str,
    option_texts: list[str],
    option_images: list[list[Image.Image]],
    source_images: list[Image.Image],
    answer_is_mapped: bool,
    has_official_answer_text: bool,
) -> None:
    width = 1120
    height = 5200
    canvas = Image.new("RGB", (width, height), "#fffdf8")
    draw = ImageDraw.Draw(canvas)
    title_font = load_font(34, bold=True)
    meta_font = load_font(22, bold=True)
    body_font = load_font(28)
    small_font = load_font(22)
    option_font = load_font(26)

    draw.rectangle((0, 0, width, height), fill="#fffdf8")
    draw.rectangle((0, 0, width, 118), fill="#ecf1ea")
    draw.rounded_rectangle((36, 28, 86, 78), radius=10, fill="#275143")
    draw.text((53, 37), "P", font=load_font(28, bold=True), fill="#fffdf8")
    draw.text((106, 29), "Physics Quiz Tracker", font=meta_font, fill="#275143")
    draw.text((106, 61), f"{chapter_title}  第 {question_number} 題", font=small_font, fill="#6b756f")
    draw.rounded_rectangle((860, 35, 1065, 78), radius=8, outline="#d6cbb9", fill="#fff8ea")
    draw.text((881, 43), moodle_type, font=small_font, fill="#9a5e2d")

    y = 150
    draw.text((54, y), "題目", font=title_font, fill="#1f403d")
    y += 54
    y = draw_wrapped(draw, (54, y), question_text, body_font, "#24211c", 1010, line_gap=10)
    y += 20
    y = paste_content_images(canvas, y, source_images)

    if option_texts:
        draw.text((54, y), "作答選項", font=title_font, fill="#1f403d")
        y += 52
        for index, option in enumerate(option_texts):
            letter = LETTERS[index]
            row_top = y
            draw.rounded_rectangle((54, row_top, 105, row_top + 43), radius=8, fill="#e8f0eb", outline="#cbd9d1")
            draw.text((70, row_top + 7), letter, font=meta_font, fill="#275143")
            text_bottom = draw_wrapped(draw, (124, row_top + 4), option, option_font, "#24211c", 930, line_gap=8)
            image_y = text_bottom + 8
            for image in option_images[index] if index < len(option_images) else []:
                thumbnail = ImageOps.contain(image, (300, 190), method=Image.Resampling.LANCZOS)
                canvas.paste(thumbnail, (124, image_y))
                draw.rounded_rectangle(
                    (123, image_y - 1, 125 + thumbnail.width, image_y + thumbnail.height + 1),
                    radius=8,
                    outline="#d7cdbd",
                    width=2,
                )
                image_y += thumbnail.height + 10
            y = max(row_top + 54, image_y + 8)
    else:
        draw.rounded_rectangle((54, y, 1066, y + 78), radius=8, fill="#fff7e8", outline="#ebd4a9")
        draw.text((76, y + 18), "此題型需人工校正答案 key，暫不納入計分。", font=small_font, fill="#805017")
        y += 104

    if answer_is_mapped:
        footer = "答案已穩定對應至選項，可納入自動評分。"
    elif has_official_answer_text:
        footer = "官方答案已保留；交卷後請自行核對。"
    else:
        footer = "官方 ANS 尚未抽出；請於 Answer Key Review 補齊。"
    draw.rounded_rectangle((54, y + 4, 1066, y + 62), radius=8, fill="#f5f1e8", outline="#ded8cb")
    draw.text((76, y + 20), footer, font=small_font, fill="#6b756f")
    y += 92

    target.parent.mkdir(parents=True, exist_ok=True)
    cropped = canvas.crop((0, 0, width, min(height, y + 20)))
    cropped.save(target, format="PNG", optimize=True)


def build_assets() -> list[dict]:
    source = source_root()
    html_files = sorted(source.glob("html_*/*.html"))
    if not html_files:
        raise RuntimeError(f"No iLearn HTML review files found in {source}")

    official_catalog = load_official_answer_catalog(OFFICIAL_ANSWER_ZIP)
    official_by_chapter = official_catalog.by_chapter()
    official_by_number = {
        (record.chapter_id, record.question_number): record
        for record in official_catalog.records
    }

    if PUBLIC_QUESTIONS.exists():
        shutil.rmtree(PUBLIC_QUESTIONS)
    PUBLIC_QUESTIONS.mkdir(parents=True, exist_ok=True)

    questions: list[dict] = []
    report_questions: list[dict] = []
    chapter_counts: dict[str, int] = {}
    moodle_type_counts: dict[str, int] = {}
    auto_gradable_count = 0
    self_check_count = 0
    pending_answers = 0
    generated_images = 0
    image_review_count = 0
    official_matched_by_docx: Counter[str] = Counter()
    official_applied_by_docx: Counter[str] = Counter()
    official_self_check_by_docx: Counter[str] = Counter()
    official_pending_by_docx: Counter[str] = Counter()
    official_image_review_by_docx: Counter[str] = Counter()
    official_conflicts: list[dict] = []
    official_manual_reviews: list[dict] = []
    official_unmatched_questions: list[dict] = []

    for html_file in html_files:
        chapter = slug_for_folder(html_file.parent.name)
        target_dir = PUBLIC_QUESTIONS / chapter.slug
        document = html.fromstring(html_file.read_text(encoding="utf-8", errors="ignore"))
        question_nodes = document.xpath(f'//div[{_class_xpath("que")}]')

        for index, question_node in enumerate(question_nodes, start=1):
            class_value = question_node.get("class") or ""
            moodle_type = quiz_type_from_classes(class_value)
            moodle_type_counts[moodle_type] = moodle_type_counts.get(moodle_type, 0) + 1

            qtext_node = (question_node.xpath(f'.//*[{_class_xpath("qtext")}]') or [None])[0]
            question_text = _node_text(qtext_node) or f"{chapter.title} 第 {index} 題"
            state = _node_text((question_node.xpath(f'.//*[{_class_xpath("state")}]') or [None])[0])
            grade = _node_text((question_node.xpath(f'.//*[{_class_xpath("grade")}]') or [None])[0])

            option_texts: list[str] = []
            mapped = False
            if moodle_type == "multichoice":
                question_type, choices, answer, mapped = parse_multichoice(question_node)
                option_texts = [strip_option_prefix(_node_text(node)) or "圖片選項" for node in option_nodes(question_node)]
                option_images = option_image_lists(question_node, html_file)
            else:
                question_type = "single"
                choices = LETTERS[:5]
                answer = []
                option_images = []

            source_node = qtext_node if qtext_node is not None else question_node
            source_images = referenced_content_images(source_node, html_file)
            review_note = ""
            official_record = None
            official_match_method = ""
            official_mapping = None
            official_match_report: dict | None = None
            official_match = find_official_match(
                question_text,
                option_texts,
                index,
                official_by_chapter.get(chapter.slug, []),
            )
            if official_match is not None:
                record = official_match.record
                official_record = record
                official_match_method = "text-match"
                official_matched_by_docx[record.source_docx] += 1
                official_mapping = map_official_answer(record, option_texts)
                official_match_report = {
                    "matchMethod": official_match_method,
                    "sourceDocx": record.source_docx,
                    "officialQuestionNumber": record.question_number,
                    "score": round(official_match.score, 4),
                    "textScore": round(official_match.text_score, 4),
                    "optionScore": round(official_match.option_score, 4),
                    "orderScore": round(official_match.order_score, 4),
                    "officialAnswerParts": record.answer_parts,
                    "officialAnswerText": clean_text(record.raw_answer),
                    "mappedAnswer": official_mapping.answer,
                    "note": official_mapping.note,
                }
                if official_mapping.answer:
                    if answer and sorted(answer) != official_mapping.answer:
                        official_conflicts.append(
                            {
                                "id": f"{chapter.slug}_q{index:03d}",
                                "sourceDocx": record.source_docx,
                                "officialQuestionNumber": record.question_number,
                                "iLearnAnswer": answer,
                                "officialAnswer": official_mapping.answer,
                            }
                        )
                    answer = official_mapping.answer
                    question_type = official_mapping.question_type
                    mapped = True
                    official_applied_by_docx[record.source_docx] += 1
            elif chapter.slug in official_by_chapter:
                fallback_record = official_by_number.get((chapter.slug, index))
                if fallback_record is not None:
                    official_record = fallback_record
                    official_match_method = "chapter-question-number"
                    official_matched_by_docx[fallback_record.source_docx] += 1
                    official_match_report = {
                        "matchMethod": official_match_method,
                        "sourceDocx": fallback_record.source_docx,
                        "officialQuestionNumber": fallback_record.question_number,
                        "score": None,
                        "textScore": None,
                        "optionScore": None,
                        "orderScore": 1.0,
                        "officialAnswerParts": fallback_record.answer_parts,
                        "officialAnswerText": clean_text(fallback_record.raw_answer),
                        "mappedAnswer": [],
                        "note": "同章同題號保守補配。",
                    }
                else:
                    official_unmatched_questions.append(
                        {
                            "id": f"{chapter.slug}_q{index:03d}",
                            "chapterId": chapter.slug,
                            "questionText": question_text[:160],
                        }
                    )

            official_answer_text = ""
            official_answer_source = ""
            official_answer_type = "choice" if answer else "unknown"
            is_auto_gradable = bool(answer)

            if is_auto_gradable:
                official_answer_text = ", ".join(answer)
                official_answer_source = (
                    OFFICIAL_ANSWER_SOURCE
                    if official_record is not None and official_mapping is not None and official_mapping.answer
                    else "iLearn review"
                )
                official_answer_type = "choice"
                needs_answer_review = False
                needs_type_review = False
            elif official_record is not None:
                official_answer_text = clean_text(official_record.raw_answer)
                official_answer_source = OFFICIAL_ANSWER_SOURCE
                official_answer_type = official_answer_type_for(
                    moodle_type,
                    official_record.question_text or question_text,
                    official_record.raw_answer,
                )
                question_type = "self_check"
                choices = []
                needs_type_review = False
                needs_answer_review = not bool(official_answer_text)
                review_note = review_note_for_answer_type(
                    official_answer_type,
                    bool(official_answer_text),
                    official_record.non_choice_reason,
                )
                if official_answer_text:
                    official_self_check_by_docx[official_record.source_docx] += 1
                else:
                    official_pending_by_docx[official_record.source_docx] += 1
                official_manual_reviews.append(
                    {
                        "id": f"{chapter.slug}_q{index:03d}",
                        "sourceDocx": official_record.source_docx,
                        "officialQuestionNumber": official_record.question_number,
                        "reason": official_record.non_choice_reason or "answer-not-mapped",
                        "officialAnswerType": official_answer_type,
                        "officialAnswerText": official_answer_text,
                        "matchMethod": official_match_method,
                        "reviewNote": review_note,
                    }
                )
            else:
                question_type = "self_check"
                choices = []
                official_answer_type = "unknown"
                needs_answer_review = True
                needs_type_review = False
                review_note = review_note_for_answer_type("unknown", False, "official-match-not-found")
                official_manual_reviews.append(
                    {
                        "id": f"{chapter.slug}_q{index:03d}",
                        "sourceDocx": "",
                        "officialQuestionNumber": None,
                        "reason": "official-match-not-found",
                        "officialAnswerType": official_answer_type,
                        "officialAnswerText": "",
                        "matchMethod": "",
                        "reviewNote": review_note,
                    }
                )

            needs_image_review = any(
                option_text == "圖片選項" and not images
                for option_text, images in zip(option_texts, option_images)
            )
            if needs_image_review and official_record is not None:
                official_image_review_by_docx[official_record.source_docx] += 1

            question_id = f"{chapter.slug}_q{index:03d}"
            output_name = f"{question_id}.png"
            output_path = target_dir / output_name
            create_question_card(
                output_path,
                chapter.title,
                index,
                moodle_type,
                question_text,
                option_texts,
                option_images,
                source_images,
                mapped,
                bool(official_answer_text),
            )
            generated_images += 1
            if needs_image_review:
                image_review_count += 1
            if is_auto_gradable:
                auto_gradable_count += 1
            elif official_answer_text and not needs_answer_review:
                self_check_count += 1
            if needs_answer_review or not official_answer_text:
                pending_answers += 1

            question_payload = {
                "id": question_id,
                "chapterId": chapter.slug,
                "chapterTitle": chapter.title,
                "type": question_type,
                "questionText": question_text,
                "questionImage": f"/questions/{chapter.slug}/{output_name}",
                "choices": choices,
                "answer": answer,
                "isAutoGradable": is_auto_gradable,
                "officialAnswerType": official_answer_type,
                "officialAnswerText": official_answer_text,
                "officialAnswerSource": official_answer_source,
                "difficulty": "medium",
                "tags": chapter.tags,
                "needsAnswerReview": needs_answer_review,
                "needsTypeReview": needs_type_review,
                "needsImageReview": needs_image_review,
            }
            if review_note:
                question_payload["reviewNote"] = review_note
            questions.append(question_payload)
            report_questions.append(
                {
                    "id": question_id,
                    "moodleType": moodle_type,
                    "sourceHtml": str(html_file.relative_to(source)).replace("\\", "/"),
                    "state": state,
                    "grade": grade,
                    "choiceCount": len(choices),
                    "answer": answer,
                    "isAutoGradable": is_auto_gradable,
                    "officialAnswerType": official_answer_type,
                    "officialAnswerText": official_answer_text,
                    "officialAnswerSource": official_answer_source,
                    "mappedAnswer": mapped,
                    "contentImageCount": len(source_images),
                    "needsAnswerReview": needs_answer_review,
                    "needsTypeReview": needs_type_review,
                    "needsImageReview": needs_image_review,
                    "reviewNote": review_note,
                    "officialMatch": official_match_report,
                }
            )

            chapter_counts[chapter.slug] = chapter_counts.get(chapter.slug, 0) + 1

    ASSET_MANIFEST.write_text(json.dumps(questions, ensure_ascii=False, indent=2), encoding="utf-8")
    official_report = catalog_to_report(official_catalog)
    official_report.update(
        {
            "matchedByDocx": dict(sorted(official_matched_by_docx.items())),
            "appliedByDocx": dict(sorted(official_applied_by_docx.items())),
            "selfCheckByDocx": dict(sorted(official_self_check_by_docx.items())),
            "pendingByDocx": dict(sorted(official_pending_by_docx.items())),
            "imageReviewByDocx": dict(sorted(official_image_review_by_docx.items())),
            "matchedQuestionCount": sum(official_matched_by_docx.values()),
            "appliedQuestionCount": sum(official_applied_by_docx.values()),
            "selfCheckQuestionCount": sum(official_self_check_by_docx.values()),
            "pendingQuestionCount": sum(official_pending_by_docx.values()),
            "conflicts": official_conflicts,
            "manualReviewQuestions": official_manual_reviews,
            "unmatchedQuestions": official_unmatched_questions,
        }
    )
    docx_rollups = []
    for summary in official_catalog.docx_summaries:
        conflicts = sum(1 for item in official_conflicts if item.get("sourceDocx") == summary.source_docx)
        docx_rollups.append(
            {
                "sourceDocx": summary.source_docx,
                "chapterId": summary.chapter_id,
                "extractedQuestions": summary.extracted_questions,
                "matchedQuestions": official_matched_by_docx[summary.source_docx],
                "autoGradableQuestions": official_applied_by_docx[summary.source_docx],
                "selfCheckQuestions": official_self_check_by_docx[summary.source_docx],
                "pendingAnswerQuestions": official_pending_by_docx[summary.source_docx],
                "conflictQuestions": conflicts,
                "imageReviewQuestions": official_image_review_by_docx[summary.source_docx],
            }
        )
    report = {
        "iLearnReviewZip": ILEARN_REVIEW_ZIP.name,
        "officialAnswerZip": OFFICIAL_ANSWER_ZIP.name,
        "uiReferenceZip": REFERENCE_ZIP.name,
        "uiReferenceZipFound": REFERENCE_ZIP.exists(),
        "legacyScreenshotZipIgnored": "統籌考.zip",
        "sourceHtmlCount": len(html_files),
        "includedQuestions": len(questions),
        "generatedQuestionCards": generated_images,
        "autoGradableQuestionCount": auto_gradable_count,
        "selfCheckQuestionCount": self_check_count,
        "needsAnswerReviewCount": pending_answers,
        "needsTypeReviewCount": sum(1 for question in questions if question["needsTypeReview"]),
        "needsImageReviewCount": image_review_count,
        "docxRollups": docx_rollups,
        "chapterCounts": chapter_counts,
        "moodleTypeCounts": moodle_type_counts,
        "officialAnswers": official_report,
        "questions": report_questions,
    }
    REPORT_PATH.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    return questions


def main() -> int:
    questions = build_assets()
    print(f"Built {len(questions)} public question assets from iLearn HTML.")
    print(f"Manifest: {ASSET_MANIFEST}")
    print(f"Report: {REPORT_PATH}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

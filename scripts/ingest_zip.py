from __future__ import annotations

import shutil
import sys
import zipfile
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
ZIP_PATH = ROOT / "作答回顧 _ iLearn_files.zip"
DEST_PARENT = ROOT / "private_source"
DEST_DIR = DEST_PARENT / "作答回顧 _ iLearn_files"


def _is_safe_member(target_root: Path, member_name: str) -> bool:
    target = (target_root / member_name).resolve()
    root = target_root.resolve()
    return target == root or root in target.parents


def _clean_member_name(name: str) -> bool:
    path_name = Path(name).name
    return not name.startswith("__MACOSX/") and not path_name.startswith("._")


def main() -> int:
    if not ZIP_PATH.exists():
        print(f"Missing source zip: {ZIP_PATH.name}", file=sys.stderr)
        return 1

    DEST_PARENT.mkdir(parents=True, exist_ok=True)
    if DEST_DIR.exists():
        shutil.rmtree(DEST_DIR)

    with zipfile.ZipFile(ZIP_PATH) as archive:
        members = [item for item in archive.infolist() if _clean_member_name(item.filename)]
        for item in members:
            if not _is_safe_member(DEST_PARENT, item.filename):
                raise RuntimeError(f"Unsafe zip path blocked: {item.filename}")
        archive.extractall(DEST_PARENT, members)

    if not DEST_DIR.exists():
        candidates = [path for path in DEST_PARENT.iterdir() if path.is_dir() and "iLearn_files" in path.name]
        if len(candidates) == 1:
            candidates[0].rename(DEST_DIR)

    if not DEST_DIR.exists():
        raise RuntimeError("Zip extracted, but private_source/作答回顧 _ iLearn_files was not found.")

    html_files = list(DEST_DIR.glob("html_*/*.html"))
    pdf_files = list(DEST_DIR.glob("html_*/*_files/*.pdf"))
    total_files = sum(1 for path in DEST_DIR.rglob("*") if path.is_file())
    print(f"Extracted {total_files} files to {DEST_DIR}")
    print(f"HTML review files: {len(html_files)}")
    print(f"PDF review files kept private: {len(pdf_files)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

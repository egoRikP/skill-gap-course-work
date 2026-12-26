"""Shared paths and the project's own selection rules, imported read-only from scripts/."""

from __future__ import annotations

import gzip
import json
from pathlib import Path
import sys

sys.dont_write_bytecode = True
REPOSITORY = Path(__file__).resolve().parents[3]
RESEARCH = REPOSITORY / "research" / "vacancies-2025-2026"
sys.path.insert(0, str(REPOSITORY / "scripts"))

import prepare_stapply as rules  # noqa: E402

FIRST_DATE, LAST_DATE = "2025-01-01", "2026-12-31"


def write_extract(path: Path, rows: list[dict]) -> None:
    lines = [json.dumps(row, ensure_ascii=False) for row in sorted(rows, key=lambda row: row["id"])]
    path.write_bytes(gzip.compress(("\n".join(lines) + "\n").encode("utf-8"), mtime=0))
    print(f"{len(rows)} saved to {path.name}, SHA256 {rules.source_hash(path)}")


def read_extract(path: Path) -> list[dict]:
    with gzip.open(path, "rt", encoding="utf-8") as stream:
        return [json.loads(line) for line in stream]

"""Extract candidate vacancies from the JobTech historical ads archives (CC0 1.0).

Usage: fetch_jobtech.py <directory with 2025.jsonl.zip, 2026-Q*.jsonl.zip> <extract.jsonl.gz>
The extract holds raw descriptions: keep it outside Git. Contact fields are never read.
"""

from __future__ import annotations

from concurrent.futures import ProcessPoolExecutor
import json
from pathlib import Path
import sys
import zipfile

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import FIRST_DATE, LAST_DATE, rules, write_extract  # noqa: E402

PARTS = 4


def scan(task: tuple[str, int]) -> tuple[int, int, list[dict]]:
    path, part = task
    total, dated, found = 0, 0, []
    with zipfile.ZipFile(path) as archive:
        for name in archive.namelist():
            with archive.open(name) as stream:
                for number, line in enumerate(stream):
                    if number % PARTS != part or not line.strip():
                        continue
                    ad = json.loads(line)
                    total += 1
                    title = " ".join((ad.get("headline") or "").split())
                    posted = str(ad.get("publication_date") or "")[:10]
                    if not FIRST_DATE <= posted <= LAST_DATE:
                        continue
                    dated += 1
                    if not rules.is_candidate(title):
                        continue
                    text = (ad.get("description") or {}).get("text") or ""
                    found.append(
                        {
                            "id": str(ad["id"]),
                            "originalId": str(ad.get("original_id") or ""),
                            "title": title,
                            "company": (ad.get("employer") or {}).get("name") or "",
                            "date": posted,
                            "url": ad.get("webpage_url") or "",
                            "ats": "platsbanken",
                            "description": text,
                        }
                    )
    return total, dated, found


def main() -> None:
    archives = sorted(Path(sys.argv[1]).glob("*.jsonl.zip"))
    tasks = [(str(path), part) for path in archives for part in range(PARTS)]
    result = {}
    with ProcessPoolExecutor(8) as pool:
        for (path, _), (total, dated, found) in zip(tasks, pool.map(scan, tasks)):
            print(f"{Path(path).name}: {total} ads, {dated} dated 2025-2026, {len(found)} candidates", flush=True)
            result.update({row["id"]: row for row in found})
    write_extract(Path(sys.argv[2]), list(result.values()))


if __name__ == "__main__":
    main()

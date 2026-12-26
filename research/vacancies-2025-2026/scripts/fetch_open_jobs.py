"""Extract candidate vacancies from the pinned September 2026 Open Jobs snapshot (CC0 1.0).

Skips the embeddings column. The extract holds raw descriptions: keep it outside Git.
"""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import json
from pathlib import Path
import sys
from urllib.request import urlopen

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import FIRST_DATE, LAST_DATE, rules, write_extract  # noqa: E402

import pyarrow.parquet as parquet  # noqa: E402

DATASET = "Yigit-Karaman/open-jobs-daily"
REVISION = "a06388e2aeb5f22eb6724148adc8117bca1d3fa6"


def files() -> list[str]:
    with urlopen(f"https://huggingface.co/api/datasets/{DATASET}/tree/{REVISION}", timeout=60) as response:
        return sorted(item["path"] for item in json.load(response) if item["path"].startswith("part_"))


def day(milliseconds: int | None) -> str:
    if not milliseconds or milliseconds < 0:
        return ""
    return datetime.fromtimestamp(milliseconds / 1000, timezone.utc).date().isoformat()


def scan(path: str) -> list[dict]:
    remote = rules.RemoteFile(f"https://huggingface.co/datasets/{DATASET}/resolve/{REVISION}/{path}")
    rows, found = parquet.ParquetFile(remote, buffer_size=0, pre_buffer=False), []
    for group in range(rows.metadata.num_row_groups):
        columns = ["ats", "slug", "id", "title", "company", "url", "pub_ms"]
        own = []
        for number, row in enumerate(rows.read_row_group(group, columns=columns).to_pylist()):
            title, posted = (row["title"] or "").strip(), day(row["pub_ms"])
            if FIRST_DATE <= posted <= LAST_DATE and rules.is_candidate(title):
                own.append(
                    (
                        number,
                        {
                            "id": f"{row['ats']}:{row['slug']}:{row['id']}",
                            "title": title,
                            "company": row["company"] or row["slug"] or "",
                            "date": posted,
                            "url": row["url"] or "",
                            "ats": row["ats"],
                        },
                    )
                )
        if own:
            texts = rows.read_row_group(group, columns=["jd"]).column(0)
            for number, row in own:
                text = texts[number].as_py() or ""
                needed = rules.level_of(row["title"]) and rules.profession_of(row["title"])
                if text and (needed or rules.MENTIONS_NODE.search(text)):
                    found.append({**row, "description": text})
    print(f"{path}: {len(found)} candidates", flush=True)
    return found


if __name__ == "__main__":
    with ThreadPoolExecutor(3) as pool:
        result = {row["id"]: row for part in pool.map(scan, files()) for row in part}
    write_extract(Path(sys.argv[1]), list(result.values()))

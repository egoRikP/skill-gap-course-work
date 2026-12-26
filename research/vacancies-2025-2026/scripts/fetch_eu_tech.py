"""Extract candidate vacancies from pinned EU Tech Jobs snapshots (CC BY 4.0).

The extract holds raw descriptions: keep it outside Git.
"""

from __future__ import annotations

from collections import Counter
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import re
import sys
from urllib.request import urlopen

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import FIRST_DATE, LAST_DATE, rules, write_extract  # noqa: E402

import pyarrow as arrow  # noqa: E402
import pyarrow.parquet as parquet  # noqa: E402

DATASET = "Aramente/eu-tech-jobs"
REVISION = "1238fe4c0cb0831027b71d76c7f737b8f8d3289a"
STEP = 14


def snapshots() -> list[str]:
    url, days = f"https://huggingface.co/api/datasets/{DATASET}/tree/{REVISION}?recursive=true&limit=1000", set()
    while url:
        with urlopen(url, timeout=60) as response:
            days |= set(re.findall(r"snapshots/([\d-]+)/jobs\.parquet", response.read().decode()))
            following = re.search(r'<([^>]+)>; rel="next"', response.headers.get("Link") or "")
        url = following and following[1]
    ordered = sorted(days)
    return sorted({*ordered[::STEP], ordered[-1]})


def scan(day: str) -> tuple[str, int, list[dict]]:
    remote = rules.RemoteFile(
        f"https://huggingface.co/datasets/{DATASET}/resolve/{REVISION}/snapshots/{day}/jobs.parquet"
    )
    columns = ["id", "company_slug", "title", "url", "posted_at", "source", "description_md"]
    table = parquet.ParquetFile(remote, buffer_size=0, pre_buffer=False).read(columns=columns)
    # Dates are UTC; without the zone label they can be read without a time zone database.
    dates = table["posted_at"].cast(arrow.timestamp("us"))
    rows = table.set_column(table.schema.get_field_index("posted_at"), "posted_at", dates).to_pylist()
    found = []
    for row in rows:
        title, posted = (row["title"] or "").strip(), str(row["posted_at"] or "")[:10]
        if FIRST_DATE <= posted <= LAST_DATE and row["description_md"] and rules.is_candidate(title):
            found.append(
                {
                    "id": row["id"],
                    "title": title,
                    "company": row["company_slug"] or "",
                    "date": posted,
                    "url": row["url"] or "",
                    "ats": row["source"] or "",
                    "snapshot": day,
                    "description": row["description_md"],
                }
            )
    return day, len(rows), found


if __name__ == "__main__":
    result = {}
    with ThreadPoolExecutor(5) as pool:
        for day, total, found in pool.map(scan, snapshots()):
            print(f"{day}: {total} rows, {len(found)} candidates", flush=True)
            for row in found:
                result.setdefault(row["id"], row)
    print(dict(Counter(row["ats"] for row in result.values())))
    write_extract(Path(sys.argv[1]), list(result.values()))

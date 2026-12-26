"""Extract candidate vacancies from the pinned Job Market Intelligence Corpus (CC BY 4.0).

Only postings dated by the publisher itself are used. The extract holds raw descriptions: keep it outside Git.
"""

from __future__ import annotations

from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import FIRST_DATE, LAST_DATE, rules, write_extract  # noqa: E402

import pyarrow.parquet as parquet  # noqa: E402

DATASET = "Shifat2110724169/job-market-intel-corpus"
REVISION = "07abf91cea37ad60d2a0ccac600ef53f792ff70e"
COLUMNS = [
    "source_job_id", "source_name", "company_name", "posting_date", "posting_date_source", "title_original",
    "job_url", "application_url", "description_clean",
]  # fmt: skip


def scan(index: int) -> tuple[int, Counter, list[dict]]:
    path = f"data/train-{index:05d}-of-00005.parquet"
    remote = rules.RemoteFile(f"https://huggingface.co/datasets/{DATASET}/resolve/{REVISION}/{path}")
    rows, found, sources = parquet.ParquetFile(remote, buffer_size=0, pre_buffer=False), [], Counter()
    for row in rows.read(columns=COLUMNS).to_pylist():
        title, posted = (row["title_original"] or "").strip(), str(row["posting_date"] or "")[:10]
        if row["posting_date_source"] != "source" or not FIRST_DATE <= posted <= LAST_DATE:
            continue
        if not row["description_clean"] or not rules.is_candidate(title):
            continue
        sources[row["source_name"]] += 1
        found.append(
            {
                "id": f"{row['source_name']}:{row['source_job_id']}",
                "title": title,
                "company": row["company_name"] or "",
                "date": posted,
                "url": row["job_url"] or row["application_url"] or "",
                "ats": row["source_name"] or "",
                "description": row["description_clean"],
            }
        )
    return rows.metadata.num_rows, sources, found


if __name__ == "__main__":
    result, sources = {}, Counter()
    with ThreadPoolExecutor(3) as pool:
        for total, own, found in pool.map(scan, range(5)):
            print(f"{total} rows, {len(found)} candidates", flush=True)
            sources += own
            result.update({row["id"]: row for row in found})
    print(sources.most_common(40))
    write_extract(Path(sys.argv[1]), list(result.values()))

"""Look up the native posting IDs of the already imported Stapply vacancies.

The samples in data/ keep only the Stapply UUID; the native ID ("greenhouse:company:123") is what
the same posting has in other datasets, so it is needed for exact duplicate matching.
"""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import REPOSITORY, rules  # noqa: E402

import pyarrow.compute as compute  # noqa: E402
import pyarrow as arrow  # noqa: E402


def existing_ids() -> list[str]:
    ids = []
    for _, _, path in rules.SAMPLES.values():
        ids += [v["externalId"] for v in json.loads((REPOSITORY / path).read_text(encoding="utf-8"))["vacancies"]]
    return ids


def lookup(index: int) -> list[dict]:
    rows, wanted, found = rules.open_remote(index), arrow.array(existing_ids(), arrow.large_string()), []
    for group in range(rows.metadata.num_row_groups):
        table = rows.read_row_group(group, columns=["uuid", "global_id", "url", "company", "title"])
        found += table.filter(compute.is_in(table["uuid"], value_set=wanted)).to_pylist()
    return found


if __name__ == "__main__":
    with ThreadPoolExecutor(5) as pool:
        result = [row for part in pool.map(lookup, range(rules.FILES)) for row in part]
    Path(sys.argv[1]).write_text(json.dumps(result, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{len(result)} of {len(set(existing_ids()))} existing vacancies found")

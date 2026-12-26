"""Print a reproducible, stratified review sample from the pinned Djinni parquet."""

from __future__ import annotations

import argparse
from collections import defaultdict
import hashlib
import json
from pathlib import Path

import pyarrow.parquet as parquet


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("--vacancies", type=Path, default=Path("data/vacancies.2020-2023.json"))
    parser.add_argument("--per-group", type=int, default=10)
    args = parser.parse_args()

    vacancies = json.loads(args.vacancies.read_text(encoding="utf-8"))["vacancies"]
    groups = defaultdict(list)
    for vacancy in vacancies:
        groups[(vacancy["level"], vacancy["levelSource"])].append(vacancy)

    selected = []
    for group in sorted(groups):
        sample = sorted(
            groups[group],
            key=lambda vacancy: hashlib.sha256(vacancy["externalId"].encode()).hexdigest(),
        )[: args.per_group]
        selected.extend(sample)

    by_id = {vacancy["externalId"]: vacancy for vacancy in selected}
    for batch in parquet.ParquetFile(args.source).iter_batches(
        batch_size=2048,
        columns=["id", "Exp Years", "Primary Keyword", "Long Description"],
    ):
        for row in batch.to_pylist():
            vacancy = by_id.get(row["id"])
            if vacancy is None:
                continue
            excerpt = " ".join((row["Long Description"] or "").split())[:450]
            print(
                json.dumps(
                    {
                        "id": row["id"],
                        "title": vacancy["title"],
                        "level": vacancy["level"],
                        "levelSource": vacancy["levelSource"],
                        "experience": row["Exp Years"],
                        "primaryKeyword": row["Primary Keyword"],
                        "skills": vacancy["skills"],
                        "descriptionExcerpt": excerpt,
                    },
                    ensure_ascii=True,
                )
            )


if __name__ == "__main__":
    main()

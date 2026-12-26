"""Turn the local extracts into import files with the project's own rules.

Usage: build.py <directory with extracts> [--write]

Selection, level, experience, language, stack and skill rules come unchanged from
scripts/prepare_stapply.py. This script only adds duplicate matching between sources and against
the main samples in data/. With --write only data/vacancies*.additional.json are replaced.
"""

from __future__ import annotations

from collections import Counter, defaultdict
import json
import os
from pathlib import Path
import re
import sys
from datetime import date
from urllib.parse import urlsplit
from zlib import crc32

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import REPOSITORY, RESEARCH, read_extract, rules  # noqa: E402

# The first source that has a posting keeps it: the most reliable dates and original texts go first.
SOURCES = {
    "open-jobs-daily": "open-jobs-extract.jsonl.gz",
    "jobtech-historical-ads": "jobtech-extract.jsonl.gz",
    "eu-tech-jobs": "eu-tech-extract.jsonl.gz",
    "job-market-intel-corpus": "market-corpus-extract.jsonl.gz",
}
# The corpus also mixes in job boards whose own terms restrict reuse; its CC BY label cannot lift them.
# Only employers' own boards and the public Arbeitnow API are used.
ALLOWED_BOARDS = re.compile(r"greenhouse|ashby|lever|_careers$|^arbeitnow$", re.IGNORECASE)
# Pages without a known hiring system: many are aggregators, so neither the origin nor the date is certain.
UNVERIFIED_SYSTEMS = {"dark"}
STAGING = re.compile(r"[-.](?:stg|staging|test|uat|sandbox)\.", re.IGNORECASE)
LAST_DAY = "2026-12-26"
SIMILAR = 0.85
UUID = re.compile(r"[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}")
TRACKING = re.compile(r"(?:utm_\w+|lang|locale|gh_src|src|source|ref)=")
GREENHOUSE = re.compile(r"greenhouse\.io/.*?/jobs/(\d+)|[?&]gh_jid=(\d+)")


def posting_keys(identifier: str, url: str) -> set[str]:
    """Identifiers of one posting that do not depend on the dataset it was found in."""
    identifier, url = identifier.casefold(), url.casefold()
    parts = urlsplit(url)
    path = re.sub(r"/(?:apply|application|login)/?$", "", parts.path.rstrip("/"))
    last = path.rsplit("/", 1)[-1]
    keys = {f"id:{identifier}"}
    if match := GREENHOUSE.search(url):
        keys.add(f"greenhouse:{match[1] or match[2]}")
    if match := re.match(r"greenhouse:.*:(\d+)$", identifier):
        keys.add(f"greenhouse:{match[1]}")
    # Only the last part names a posting: Paylocity, for example, has a UUID of the company before it.
    keys |= {f"uuid:{value}" for value in UUID.findall(f"{identifier.rsplit(':', 1)[-1]} {last}")}
    if re.search(r"\d", last + parts.query):
        query = "&".join(sorted(p for p in parts.query.split("&") if p and not TRACKING.match(p)))
        keys.add(f"url:{parts.netloc.removeprefix('www.')}{path}?{query}")
    return keys


def company_title(company: str, title: str) -> tuple[str, str] | None:
    company = re.sub(r"\W|_", "", company.casefold())
    return (company, " ".join(re.findall(r"\w+", title.casefold()))) if company else None


def words(text: str) -> list[str]:
    return rules.WORD.findall(rules.plain_text(text).casefold())


def shingles(text_words: list[str]) -> set[int]:
    return {crc32(" ".join(text_words[i : i + 5]).encode()) for i in range(max(1, len(text_words) - 4))}


class Seen:
    """Everything that is already accepted, searchable by each duplicate rule."""

    def __init__(self) -> None:
        self.keys: dict[str, dict] = {}
        self.titles: dict[tuple[str, str], dict] = {}
        self.texts: dict[str, dict] = {}
        self.index: dict[int, list[int]] = defaultdict(list)
        self.items: list[tuple[dict, set[int]]] = []

    def find(self, item: dict) -> tuple[str, dict] | None:
        for key in item["keys"]:
            if key in self.keys:
                return "same_posting_id", self.keys[key]
        if item["companyTitle"] in self.titles:
            return "same_company_and_title", self.titles[item["companyTitle"]]
        if item["text"] and item["text"] in self.texts:
            return "same_text", self.texts[item["text"]]
        own, shared = item["shingles"], Counter()
        for value in own:
            shared.update(self.index.get(value, ()))
        for number, common in shared.most_common(3):
            other, theirs = self.items[number]
            same_role = other["profession"] == item["profession"]
            if same_role and common / (len(own) + len(theirs) - common) >= SIMILAR:
                return "similar_text", other
        return None

    def add(self, item: dict) -> None:
        for key in item["keys"]:
            self.keys.setdefault(key, item)
        if item["companyTitle"]:
            self.titles.setdefault(item["companyTitle"], item)
        if item["text"]:
            self.texts.setdefault(item["text"], item)
        for value in item["shingles"]:
            self.index[value].append(len(self.items))
        self.items.append((item, item["shingles"]))


def describe(row: dict, profession: str, vacancy: dict) -> dict:
    text_words = words(row["description"])
    return {
        "vacancy": vacancy,
        "row": row,
        "profession": profession,
        "keys": posting_keys(row["id"], row.get("url", "")),
        "companyTitle": company_title(row["company"], row["title"]),
        "text": " ".join(text_words),
        "shingles": shingles(text_words) if len(text_words) >= 40 else set(),
    }


def load_existing(extracts: Path) -> list[dict]:
    """Vacancies from data/ joined with their raw texts and native posting IDs from Stapply."""
    texts = {row["id"]: row for row in read_extract(extracts / "stapply/extract.jsonl.gz")}
    native = {row["uuid"]: row for row in json.loads((extracts / "stapply-ids.json").read_text(encoding="utf-8"))}
    items = []
    for profession, (_, _, path) in rules.SAMPLES.items():
        for vacancy in json.loads((REPOSITORY / path).read_text(encoding="utf-8"))["vacancies"]:
            known, origin = texts[vacancy["externalId"]], native.get(vacancy["externalId"], {})
            row = {
                "id": origin.get("global_id") or vacancy["externalId"],
                "url": origin.get("url") or "",
                "company": known["company"],
                "title": known["title"],
                "description": known["description"],
                "date": known["date"],
            }
            items.append(describe(row, profession, vacancy))
    return items


def select(rows: list[dict], profession: str) -> tuple[list[tuple[dict, dict]], dict]:
    alias_paths, skills, _ = rules.SAMPLES[profession]
    package, summary = rules.build(rows, profession, alias_paths, skills)
    by_id = {row["id"]: row for row in rows}
    return [(by_id[vacancy["externalId"]], vacancy) for vacancy in package["vacancies"]], summary["counts"]


def main() -> None:
    extracts, write = Path(sys.argv[1]).resolve(), "--write" in sys.argv
    os.chdir(REPOSITORY)  # The project's rules read their dictionaries by relative paths.
    exclusions_file = RESEARCH / "exclusions.json"
    exclusions = json.loads(exclusions_file.read_text(encoding="utf-8")) if exclusions_file.exists() else {}

    seen, existing = Seen(), load_existing(extracts)
    for item in existing:
        seen.add(item)

    accepted, report = defaultdict(list), {}
    dates = defaultdict(Counter)
    for source, file in SOURCES.items():
        # Date order: among equal texts the rules keep the first one, so it is the earliest publication.
        rows = sorted(read_extract(extracts / file), key=lambda row: (row["date"], row["id"]))
        rows = [row for row in rows if row["date"] <= LAST_DAY]
        if source == "job-market-intel-corpus":
            rows = [row for row in rows if ALLOWED_BOARDS.search(row["ats"])]
        rows = [r for r in rows if r["ats"] not in UNVERIFIED_SYSTEMS and not STAGING.search(urlsplit(r["url"]).netloc)]
        report[source] = {"candidates": len(rows), "selection": {}, "duplicates": Counter(), "accepted": Counter()}
        for profession in rules.SAMPLES:
            chosen, counts = select(rows, profession)
            report[source]["selection"][profession] = counts
            # The earliest publication of a repeated opening is kept.
            for row, vacancy in sorted(chosen, key=lambda pair: (pair[0]["date"], pair[0]["id"])):
                identifier = f"{source}:{row['id']}"
                if identifier in exclusions:
                    report[source]["duplicates"]["excluded_by_review"] += 1
                    continue
                item = describe(row, profession, {**vacancy, "source": source})
                match = seen.find(item)
                if match:
                    reason, other = match
                    origin = "existing" if other["vacancy"]["source"] == rules.SOURCE else "new"
                    report[source]["duplicates"][f"{reason}_{origin}"] += 1
                    if reason == "same_posting_id":
                        days = abs((date.fromisoformat(row["date"]) - date.fromisoformat(other["row"]["date"])).days)
                        band = "same or next day" if days <= 1 else "within 31 days" if days <= 31 else "more"
                        dates[f"{source} vs {other['vacancy']['source']}"][band] += 1
                    continue
                seen.add(item)
                accepted[profession].append(item)
                report[source]["accepted"][f"{profession}/{vacancy['level']}/{row['date'][:4]}"] += 1

    table = {}
    for profession in rules.SAMPLES:
        for level in ("TRAINEE", "JUNIOR"):
            for label, items in (("existing", existing), ("new", accepted[profession])):
                own = [i["vacancy"] for i in items if i["profession"] == profession and i["vacancy"]["level"] == level]
                years = Counter(v["publishedAt"][:4] for v in own)
                table.setdefault(f"{profession}/{level}", {})[label] = {
                    "2025": years["2025"],
                    "2026": years["2026"],
                    "total": len(own),
                }
    summary = {
        "sources": report,
        "dateAgreement": dates,
        "table": table,
    }
    print(json.dumps(summary if "--full" in sys.argv else {"dates": dates, "table": table}, ensure_ascii=False, indent=1))
    review = [
        {
            **{k: i["vacancy"][k] for k in ("source", "externalId", "title", "profession", "level", "levelSource")},
            **{k: i["vacancy"][k] for k in ("publishedAt", "skills")},
            "company": i["row"]["company"],
            "url": i["row"].get("url", ""),
            "text": rules.plain_text(i["row"]["description"]),
        }
        for profession in accepted
        for i in accepted[profession]
    ]
    (extracts / "review.json").write_text(json.dumps(review, ensure_ascii=False), encoding="utf-8")
    if write:
        for profession, items in accepted.items():
            vacancies = sorted((i["vacancy"] for i in items), key=lambda v: (v["source"], v["externalId"]))
            suffix = "" if profession == "frontend" else f".{profession}"
            target = REPOSITORY / "data" / f"vacancies{suffix}.additional.json"
            body = json.dumps({"vacancies": vacancies}, ensure_ascii=False, indent=2) + "\n"
            target.write_bytes(body.encode("utf-8"))
        (RESEARCH / "summary.json").write_bytes(
            (json.dumps(summary, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
        )


if __name__ == "__main__":
    main()

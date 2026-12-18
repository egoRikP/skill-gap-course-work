"""Build the historical Djinni Frontend sample outside the application runtime."""

from __future__ import annotations

import argparse
from collections import Counter
from datetime import datetime
import hashlib
import json
from pathlib import Path
import re

import pyarrow.parquet as parquet


SOURCE = "djinni-recruitment-english"
SOURCE_SHA256 = "71dddaf0d9660f34ddf946953b67f54f1e7d60e22dcf9a4b8139b6378b18aab9"
FRONTEND = re.compile(r"front[\s-]?end", re.IGNORECASE)
FRAMEWORK_ROLE = re.compile(r"\b(?:react(?:\.?js)?|vue(?:\.?js)?|angular)\b", re.IGNORECASE)
DEVELOPER = re.compile(r"\b(?:developer|engineer)\b", re.IGNORECASE)
NON_FRONTEND = re.compile(
    r"\b(?:full[\s-]?stack|back[\s-]?end|node\.?js|python|django|php|laravel|ruby|rails|java|react[\s-]?native|android|ios|mobile|growth|consultant|support|webflow|no[\s-]?code|qa)\b|\.net\b",
    re.IGNORECASE,
)
DESIGN_ROLE = re.compile(r"\b(?:design|designer|ux)\b", re.IGNORECASE)
TRAINEE = re.compile(r"\b(?:trainee|intern(?:ship)?)\b", re.IGNORECASE)
JUNIOR = re.compile(r"\b(?:junior|jr\.?)\b", re.IGNORECASE)
SENIOR = re.compile(
    r"\b(?:middle|mid(?:[\s-]?level)?|intermediate|senior|sr\.?|lead|principal|staff)\b",
    re.IGNORECASE,
)
# The lower bound of "1.5+ years", "0,5 year" or "1-3 years"; two-digit values are company ages.
YEARS = re.compile(
    r"(?<![\d.,])(\d(?:[.,]\d+)?)[^\S\r\n]*\+?\s*"
    r"(?:(?<![\r\n])(?:[-–—]|to)[^\S\r\n]*\d+(?:[.,]\d+)?\s*\+?\s*)?(?:years?|yrs?)\b",
    re.IGNORECASE,
)
# Durations that describe the company, product or benefits rather than required experience.
NOT_EXPERIENCE_BEFORE = re.compile(
    r"\b(?:every|(?:past|last|next)|students? of|market for(?: (?:more than|over|about|almost))?)\s*$",
    re.IGNORECASE,
)
NOT_EXPERIENCE_AFTER = re.compile(
    r"^\s*(?:ago\b|old\b|(?:\w+\s+){0,2}(?:on|in) (?:the|this) (?:\w+ )?market\b)",
    re.IGNORECASE,
)
SENIOR_ROLE_IN_DESCRIPTION = re.compile(
    r"\b(?:senior|principal|lead|staff|middle)\s+"
    r"(?:front[\s-]?end|react|angular|vue|software)\s+"
    r"(?:developer|engineer)\b",
    re.IGNORECASE,
)
MOJIBAKE = re.compile(r"(?:Ð.|Ñ.){2,}")
COLUMNS = [
    "Position",
    "Long Description",
    "Company Name",
    "Exp Years",
    "Primary Keyword",
    "Published",
    "id",
]


def is_frontend(title: str) -> bool:
    if NON_FRONTEND.search(title) or MOJIBAKE.search(title):
        return False
    if DESIGN_ROLE.search(title) and not DEVELOPER.search(title):
        return False
    return bool(FRONTEND.search(title) or (FRAMEWORK_ROLE.search(title) and DEVELOPER.search(title)))


def classify_level(title: str, experience: str) -> tuple[str | None, str]:
    trainee = bool(TRAINEE.search(title))
    junior = bool(JUNIOR.search(title))
    senior = bool(SENIOR.search(title))
    if senior or (trainee and junior):
        return None, "UNKNOWN"
    if trainee:
        return "TRAINEE", "EXPLICIT"
    if junior:
        return "JUNIOR", "EXPLICIT"
    if experience == "no_exp":
        return "TRAINEE", "INFERRED"
    if experience == "1y":
        return "JUNIOR", "INFERRED"
    return None, "UNKNOWN"


def conflicts_with_description(level: str, level_source: str, description: str) -> bool:
    years = [
        float(match.group(1).replace(",", "."))
        for match in YEARS.finditer(description)
        if not NOT_EXPERIENCE_BEFORE.search(description[: match.start()][-60:])
        and not NOT_EXPERIENCE_AFTER.search(description[match.end() :][:60])
    ]
    if not years:
        return False
    # Explicit titles have priority, but clearly senior requirements contradict entry-level roles.
    limit = 2 if level == "TRAINEE" else 3
    if level_source == "INFERRED":
        limit = 1 if level == "TRAINEE" else 2
    return any(years_required >= limit for years_required in years)


def load_aliases(path: Path) -> dict[str, list[re.Pattern[str]]]:
    dictionary = json.loads(path.read_text(encoding="utf-8"))
    return {
        skill: [re.compile(pattern, re.IGNORECASE) for pattern in patterns]
        for skill, patterns in dictionary.items()
    }


def detect_skills(text: str, aliases: dict[str, list[re.Pattern[str]]]) -> list[str]:
    return sorted(skill for skill, patterns in aliases.items() if any(p.search(text) for p in patterns))


def normalize(value: str) -> str:
    return " ".join(value.casefold().split())


def source_hash(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def prepare(source: Path, aliases_path: Path) -> tuple[dict, dict]:
    actual_hash = source_hash(source)
    if actual_hash != SOURCE_SHA256:
        raise ValueError(f"Unexpected Djinni parquet SHA256: {actual_hash}")

    aliases = load_aliases(aliases_path)
    rows = parquet.ParquetFile(source)
    result = []
    counts = Counter(
        {
            "duplicate_ids": 0,
            "duplicate_content": 0,
            "invalid_published_date": 0,
            "invalid_core_fields": 0,
            "excluded_conflicting_experience": 0,
            "excluded_senior_role_in_description": 0,
        }
    )
    seen_ids = set()
    seen_content = set()
    dates = []

    for batch in rows.iter_batches(batch_size=2048, columns=COLUMNS):
        for row in batch.to_pylist():
            counts["source_rows"] += 1
            title = (row["Position"] or "").strip()
            description = (row["Long Description"] or "").strip()
            identifier = (row["id"] or "").strip()
            if not title or not description or not identifier:
                counts["invalid_core_fields"] += 1
                continue
            if not is_frontend(title):
                continue
            counts["frontend_title_candidates"] += 1

            level, level_source = classify_level(title, row["Exp Years"] or "")
            if level is None:
                counts["excluded_unknown_level"] += 1
                continue
            if conflicts_with_description(level, level_source, description):
                counts["excluded_conflicting_experience"] += 1
                continue
            if SENIOR_ROLE_IN_DESCRIPTION.search(description):
                counts["excluded_senior_role_in_description"] += 1
                continue
            counts[f"candidates_{level.lower()}_{level_source.lower()}"] += 1

            published = row["Published"]
            try:
                date = datetime.fromisoformat(published).date().isoformat() if published else None
            except ValueError:
                date = None
                counts["invalid_published_date"] += 1
            if date:
                dates.append(date)

            if identifier in seen_ids:
                counts["duplicate_ids"] += 1
                continue
            seen_ids.add(identifier)
            fingerprint = (
                normalize(title),
                normalize(row["Company Name"] or ""),
                normalize(description),
                date,
            )
            if fingerprint in seen_content:
                counts["duplicate_content"] += 1
                continue
            seen_content.add(fingerprint)

            skills = detect_skills(f"{title}\n{description}", aliases)
            result.append(
                {
                    "source": SOURCE,
                    "externalId": identifier,
                    "title": title,
                    "profession": "frontend",
                    "level": level,
                    "levelSource": level_source,
                    "publishedAt": date,
                    "skills": skills,
                    "skillsProcessed": True,
                }
            )

    result.sort(key=lambda vacancy: vacancy["externalId"])
    counts["retained_trainee"] = sum(v["level"] == "TRAINEE" for v in result)
    counts["retained_junior"] = sum(v["level"] == "JUNIOR" for v in result)
    counts["retained_total"] = len(result)
    counts["retained_without_matched_skill"] = sum(not v["skills"] for v in result)
    summary = {
        "source": SOURCE,
        "sourceSha256": actual_hash,
        "earliestMonth": min(dates) if dates else None,
        "latestMonth": max(dates) if dates else None,
        "counts": dict(sorted(counts.items())),
        "skillCounts": dict(sorted(Counter(skill for v in result for skill in v["skills"]).items())),
    }
    return {"vacancies": result}, summary


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="Pinned Djinni parquet file")
    parser.add_argument("--aliases", type=Path, default=Path("data/skill-aliases.json"))
    parser.add_argument("--output", type=Path, default=Path("data/vacancies.json"))
    args = parser.parse_args()
    vacancies, summary = prepare(args.source, args.aliases)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_bytes((json.dumps(vacancies, ensure_ascii=False, indent=2) + "\n").encode("utf-8"))
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()

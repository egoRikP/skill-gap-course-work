"""Build the historical Djinni samples (Frontend, Backend Node.js) outside the application runtime."""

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
BACKEND = re.compile(r"\bback[\s-]?end\b", re.IGNORECASE)
NODE_ROLE = re.compile(r"\bnode(?:[\s.]?js)?\b", re.IGNORECASE)
NODE_KEYWORDS = {"Node.js", "JavaScript"}
NON_BACKEND_NODE = re.compile(
    r"\b(?:full[\s-]?stack|front[\s-]?end|react(?:\.?js)?|angular(?:\.?js)?|vue(?:\.?js)?|python|django|php|laravel|"
    r"ruby|rails|java|kotlin|scala|golang|go|rust|erlang|flutter|android|ios|mobile|blockchain|solidity|"
    r"devops|linux|analyst|consultant|support|qa|node[\s-]?red|node cluster)\b|\.net\b|c#|c\+\+",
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
SENIOR_ROLE_IN_DESCRIPTION = {
    profession: re.compile(
        rf"\b(?:senior|principal|lead|staff|middle)\s+(?:{roles}|software)\s+(?:developer|engineer)\b",
        re.IGNORECASE,
    )
    for profession, roles in {
        "frontend": r"front[\s-]?end|react|angular|vue",
        "backend-nodejs": r"back[\s-]?end|node(?:[\s.]?js)?",
    }.items()
}
MOJIBAKE = re.compile(r"(?:Ð.|Ñ.){2,}")
# Alias dictionaries and output of each sample. Backend adds its own skills, so Frontend stays reproducible.
SAMPLES = {
    "frontend": ([Path("data/skill-aliases.json")], Path("data/vacancies.2020-2023.json")),
    "backend-nodejs": (
        [Path("data/skill-aliases.json"), Path("data/skill-aliases.backend-nodejs.json")],
        Path("data/vacancies.backend-nodejs.2020-2023.json"),
    ),
}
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


def is_backend_nodejs(title: str, description: str, keyword: str, node: list[re.Pattern[str]]) -> bool:
    """Node.js in the title, or a Backend title whose category and description both point to Node.js."""
    if NON_BACKEND_NODE.search(title) or MOJIBAKE.search(title):
        return False
    if NODE_ROLE.search(title):
        return True
    return bool(
        BACKEND.search(title)
        and keyword in NODE_KEYWORDS
        and any(pattern.search(description) for pattern in node)
    )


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


def required_years(description: str) -> list[float]:
    """Lower bounds of the experience the description asks for."""
    return [
        float(match.group(1).replace(",", "."))
        for match in YEARS.finditer(description)
        if not NOT_EXPERIENCE_BEFORE.search(description[: match.start()][-60:])
        and not NOT_EXPERIENCE_AFTER.search(description[match.end() :][:60])
    ]


def conflicts_with_description(level: str, level_source: str, description: str) -> bool:
    years = required_years(description)
    if not years:
        return False
    # Explicit titles have priority, but clearly senior requirements contradict entry-level roles.
    limit = 2 if level == "TRAINEE" else 3
    if level_source == "INFERRED":
        limit = 1 if level == "TRAINEE" else 2
    return any(years_required >= limit for years_required in years)


def load_aliases(*paths: Path) -> dict[str, list[re.Pattern[str]]]:
    dictionary = {}
    for path in paths:
        dictionary.update(json.loads(path.read_text(encoding="utf-8")))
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


def prepare(source: Path, alias_paths: list[Path], profession: str = "frontend") -> tuple[dict, dict]:
    actual_hash = source_hash(source)
    if actual_hash != SOURCE_SHA256:
        raise ValueError(f"Unexpected Djinni parquet SHA256: {actual_hash}")

    aliases = load_aliases(*alias_paths)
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
            if profession == "frontend":
                matches = is_frontend(title)
            else:
                matches = is_backend_nodejs(
                    title, description, row["Primary Keyword"] or "", aliases["nodejs"]
                )
            if not matches:
                continue
            counts["title_candidates"] += 1

            level, level_source = classify_level(title, row["Exp Years"] or "")
            if level is None:
                counts["excluded_unknown_level"] += 1
                continue
            if conflicts_with_description(level, level_source, description):
                counts["excluded_conflicting_experience"] += 1
                continue
            if SENIOR_ROLE_IN_DESCRIPTION[profession].search(description):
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
                    "profession": profession,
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
    parser.add_argument("--profession", choices=sorted(SAMPLES), default="frontend")
    args = parser.parse_args()
    alias_paths, output = SAMPLES[args.profession]
    vacancies, summary = prepare(args.source, alias_paths, args.profession)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_bytes((json.dumps(vacancies, ensure_ascii=False, indent=2) + "\n").encode("utf-8"))
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()

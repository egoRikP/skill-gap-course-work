"""Build the 2025-2026 vacancy samples from the pinned Stapply dataset outside the application runtime.

`fetch` reads only the needed columns and row groups over HTTP and stores a local extract with raw
descriptions (never commit it); `build` turns the extract into data/vacancies*.json; `audit` prints
a reproducible review sample.
"""

from __future__ import annotations

import argparse
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
import gzip
import hashlib
import html
from http.client import HTTPException, HTTPSConnection
import io
import json
from pathlib import Path
import re
import time
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

import pyarrow.parquet as parquet

from prepare_vacancies import (
    FRAMEWORK_ROLE,
    MOJIBAKE,
    NODE_ROLE,
    NON_BACKEND_NODE,
    NON_FRONTEND,
    conflicts_with_description,
    detect_skills,
    load_aliases,
    normalize,
    required_years,
    source_hash,
)


SOURCE = "stapply-job-postings"
REVISION = "1c8e44644134d3817b6403343e30667c01323a3a"
FILES = 15
URL = (
    f"https://huggingface.co/datasets/stapply/job-postings/resolve/{REVISION}"
    "/data/jobs/jobs-{:05d}-of-00015.parquet"
)
FIRST_DATE, LAST_DATE = "2025-01-01", "2026-12-31"
TITLE_COLUMNS = ["uuid", "title", "company", "posted_at"]

FRONTEND = re.compile(r"\bfront[\s-]?end\b", re.IGNORECASE)
BACKEND = re.compile(r"\bback[\s-]?end\b", re.IGNORECASE)
FULL_STACK = re.compile(r"\bfull[\s-]?stack\b|\bmern\b", re.IGNORECASE)
SOFTWARE_ROLE = re.compile(
    r"\b(?:developer|engineer|engineering|programmer|development|software|web)\b", re.IGNORECASE
)
# "Front end" and "back end" are also stages of chip design and areas of a shop.
NOT_SOFTWARE = re.compile(
    r"\b(?:hardware|asic|rtl|soc|silicon|semiconductor|chip|vlsi|analog|compiler|llvm|gpu|labell?ing|"
    r"node development|technician|materials|manufacturing|process|synthesis|cad|test|checkout|store|cashier|"
    r"marketing|customer success|instructor|teacher|tutor)\b",
    re.IGNORECASE,
)
OTHER_STACK = re.compile(
    r"\b(?:java|python|django|php|laravel|ruby|rails|golang|go|rust|kotlin|scala|salesforce|sap|wordpress|"
    r"drupal|shopify|android|ios|mobile|flutter|react[\s-]?native|qa|sdet|devops|power platform)\b|\.net\b|c#|c\+\+",
    re.IGNORECASE,
)
DATA_ANALYST = re.compile(
    r"\b(?:data|bi|business intelligence|power bi|reporting|analytics)\s+(?:(?:and|&)\s+)?(?:\w+\s+)?analyst\b|"
    r"\banalyst\b[\s,\-–(/]*(?:data|bi|business intelligence|power bi|data analytics)\b|"
    r"\bpower bi (?:developer|analyst)\b",
    re.IGNORECASE,
)
NOT_DATA_ANALYST = re.compile(
    r"\b(?:data (?:entry|center|centre|governance|protection|privacy|security|management|migration)|"
    r"clinical data|master data|engineer|scientist|annotat\w+|instructor|sap)\b",
    re.IGNORECASE,
)
AI_FIELD = (
    r"(?:machine learning|ml|ai|ai/ml|ml/ai|artificial intelligence|llm|nlp|deep learning|"
    r"computer vision|gen(?:erative)?\s?ai)"
)
AI_ENGINEER = re.compile(
    rf"\b{AI_FIELD}\b[\w\s/&,()-]{{0,25}}\b(?:engineer|engineering|developer)\b|"
    rf"\b(?:engineer|developer)\b[\s,\-–(/]+(?:\w+\s+)?{AI_FIELD}\b|"
    # "AI Intern" alone also names marketing and office roles, "Machine Learning Intern" does not.
    r"\b(?:machine learning|ml|ai/ml)\s+(?:intern|internship|trainee)\b|"
    r"\bintern(?:ship)?\b[\s,\-–(]+(?:machine learning|ml|ai/ml)\b",
    re.IGNORECASE,
)
NOT_AI_ENGINEER = re.compile(
    r"\b(?:research\w*|scientist|annotat\w+|trainer|tutor|teacher|instructor|sales|marketing|product|prompt|"
    r"compiler|kernel|hardware|asic|rtl|silicon|gpu|firmware|embedded|test|qa|sdet|security|legal|policy|"
    r"content|design|designer|recruit\w*|hr|solutions?|support|consultant|robotics|network\w*|"
    r"infrastructure|infra|hpc|performance|data cent(?:er|re)|power|electrical|mechanical|wafer|automotive|"
    r"gtm|operations|enablement|business|accounting|value|thesis|sap)\b",
    re.IGNORECASE,
)
SENIOR = re.compile(
    r"\b(?:senior|sr|lead|principal|staff|manager|director|head|mid|middle|mid[\s-]?level|intermediate|"
    r"architect|expert|vp|vice president|avp|professor|phd|postdoc\w*|ii+|iv|[2-9])\b",
    re.IGNORECASE,
)
TRAINEE = re.compile(
    r"\b(?:intern|interns|internship|trainee|apprentice\w*|working student|co[\s-]?op|placement|student)\b",
    re.IGNORECASE,
)
JUNIOR = re.compile(
    r"\b(?:junior|jr|entry[\s-]?level|graduate|new grad\w*|grad|associate|fresher\w*|early career)\b|"
    r"\b(?:engineer|developer|analyst)\s+(?:i|1)\b",
    re.IGNORECASE,
)
# A neutral title with an explicit level; only the description can tell that it is a Node.js backend role.
GENERIC_SOFTWARE = re.compile(
    r"\b(?:software|web|application|api)\b.*\b(?:engineer|developer|engineering|development|programmer|intern)\b|"
    r"\b(?:javascript|typescript)\b.*\b(?:engineer|developer)\b",
    re.IGNORECASE,
)
NO_EXPERIENCE = re.compile(
    r"\bno (?:prior |previous |professional |work )*experience (?:is )?(?:required|needed|necessary)\b", re.IGNORECASE
)
ENGLISH = re.compile(r"\b(?:the|and|of|to|with|you|for|our|will|are|is)\b", re.IGNORECASE)
MENTIONS_NODE = re.compile(r"\bnode\b|\bnode\.?js\b", re.IGNORECASE)
WORD = re.compile(r"[^\W\d_]+")
TAG = re.compile(r"<[^>]+>")

# The first two dictionaries also build the Djinni samples, so new technologies go to the third one.
ALIASES = [
    Path("data/skill-aliases.json"),
    Path("data/skill-aliases.backend-nodejs.json"),
    Path("data/skill-aliases.stapply.json"),
]
# Found by hand: backend and Node are mentioned in passing, the work itself is C++, GPU or network research.
NOT_BACKEND = {
    "019fae48-55e0-7ddc-b3ed-cc16a7f3597f",
    "01a1c5dd-b6d4-7ca2-aff1-a07a76d75e50",
    "01a1ea0f-9c07-783a-9533-3578cd74fa68",
    "01a1feba-93d3-7d8d-b292-2f4e71f5623a",
}
# Extra dictionary, skills shown for the profession and output of each sample.
SAMPLES = {
    "frontend": (
        [],
        (
            "html css javascript react git typescript angular vue nextjs redux rxjs sass bootstrap jquery rest-api "
            "graphql nodejs webpack jest figma tailwind"
        ).split(),
        Path("data/vacancies.json"),
    ),
    "backend-nodejs": (
        [],
        (
            "nodejs javascript typescript sql git rest-api express docker jest react nextjs angular vue graphql "
            "mongodb nestjs redis aws kubernetes"
        ).split(),
        Path("data/vacancies.backend-nodejs.json"),
    ),
    "data-analyst": (
        [Path("data/skill-aliases.data-analyst.json")],
        "sql excel statistics data-visualization python powerbi data-quality tableau looker r etl git".split(),
        Path("data/vacancies.data-analyst.json"),
    ),
    "full-stack": (
        [],
        (
            "html css javascript react git typescript angular vue nextjs redux rest-api graphql nodejs jest "
            "express sql docker mongodb tailwind"
        ).split(),
        Path("data/vacancies.full-stack.json"),
    ),
    "ai-ml-engineer": (
        [Path("data/skill-aliases.data-analyst.json"), Path("data/skill-aliases.ai-ml-engineer.json")],
        (
            "python machine-learning statistics scikit-learn pytorch llm rag sql git ai-agents tensorflow "
            "computer-vision docker kubernetes aws azure r"
        ).split(),
        Path("data/vacancies.ai-ml-engineer.json"),
    ),
}


def profession_of(title: str) -> str | None:
    """The only profession a title belongs to, so samples never share a vacancy."""
    if MOJIBAKE.search(title):
        return None
    if FULL_STACK.search(title):
        return None if OTHER_STACK.search(title) or NOT_SOFTWARE.search(title) else "full-stack"
    if DATA_ANALYST.search(title):
        return None if NOT_DATA_ANALYST.search(title) else "data-analyst"
    front = bool(FRONTEND.search(title) or FRAMEWORK_ROLE.search(title))
    back = bool(BACKEND.search(title) or NODE_ROLE.search(title))
    if front or back:
        if front and back or NOT_SOFTWARE.search(title) or not SOFTWARE_ROLE.search(title) and not back:
            return None
        if front:
            return None if NON_FRONTEND.search(title) or OTHER_STACK.search(title) else "frontend"
        return None if NON_BACKEND_NODE.search(title) else "backend-nodejs"
    if AI_ENGINEER.search(title) and not NOT_AI_ENGINEER.search(title):
        return "ai-ml-engineer"
    return None


def level_of(title: str) -> str | None:
    trainee, junior = bool(TRAINEE.search(title)), bool(JUNIOR.search(title))
    if SENIOR.search(title) or trainee == junior:
        return None
    return "TRAINEE" if trainee else "JUNIOR"


def is_generic_software(title: str) -> bool:
    return bool(GENERIC_SOFTWARE.search(title)) and not any(
        pattern.search(title) for pattern in (NON_BACKEND_NODE, OTHER_STACK, NOT_SOFTWARE, AI_ENGINEER, MOJIBAKE)
    )


def is_candidate(title: str) -> bool:
    """Titles worth reading the description of; everything else is decided in `build`."""
    profession, level = profession_of(title), level_of(title)
    if level:
        return profession is not None or is_generic_software(title)
    unknown = not (SENIOR.search(title) or TRAINEE.search(title) or JUNIOR.search(title))
    return profession == "backend-nodejs" and unknown


def inferred_level(text: str) -> str | None:
    """Same meaning as `no_exp` and `1y` in the Djinni sample, but read from the description."""
    if re.search(r"\b\d{2}\s*\+?\s*(?:years?|yrs?)\b.{0,40}\bexperience\b", text, re.IGNORECASE):
        return None
    years = required_years(text)
    if years and max(years) < 2:
        return "JUNIOR" if max(years) >= 1 else "TRAINEE"
    return "TRAINEE" if not years and NO_EXPERIENCE.search(text) else None


def plain_text(description: str) -> str:
    return " ".join(TAG.sub(" ", html.unescape(html.unescape(description))).split())


def is_english(text: str) -> bool:
    words = len(WORD.findall(text))
    return words >= 40 and len(ENGLISH.findall(text)) / words >= 0.12


def matches_stack(profession: str, skills: set[str]) -> bool:
    """Backend and Full Stack titles rarely name the stack, so the description has to point to Node.js or JS."""
    if profession == "backend-nodejs":
        return "nodejs" in skills
    if profession == "full-stack":
        return "nodejs" in skills or bool({"javascript", "typescript"} & skills and {"react", "vue", "angular"} & skills)
    return True


class RemoteFile(io.RawIOBase):
    """Seekable read-only view of a remote file, so parquet columns are read without a full download."""

    def __init__(self, url: str) -> None:
        self.url, self.position = url, 0
        self.connection: HTTPSConnection | None = None
        self.size = int(self._get("bytes=0-0")[1].rsplit("/", 1)[1])

    def _connect(self) -> None:
        # The dataset address redirects to a signed one; one kept connection makes small reads fast.
        with urlopen(Request(self.url, headers={"Range": "bytes=0-0"}), timeout=60) as response:
            address = urlsplit(response.geturl())
        self.connection = HTTPSConnection(address.netloc, timeout=60)
        self.path = f"{address.path}?{address.query}"

    def _get(self, byte_range: str) -> tuple[bytes, str]:
        for attempt in range(8):
            try:
                if self.connection is None:
                    self._connect()
                self.connection.request("GET", self.path, headers={"Range": byte_range})
                response = self.connection.getresponse()
                body = response.read()
                if response.status == 206:
                    return body, response.headers["Content-Range"]
            except (OSError, HTTPException):
                pass
            # A new connection also renews an expired signed address.
            self.connection = None
            time.sleep(2 * (attempt + 1))
        raise OSError(f"Cannot read {self.url}")

    def readable(self) -> bool:
        return True

    def seekable(self) -> bool:
        return True

    def tell(self) -> int:
        return self.position

    def seek(self, offset: int, whence: int = 0) -> int:
        self.position = (0, self.position, self.size)[whence] + offset
        return self.position

    def readinto(self, buffer) -> int:
        size = min(len(buffer), self.size - self.position)
        if size <= 0:
            return 0
        data = self._get(f"bytes={self.position}-{self.position + size - 1}")[0]
        buffer[: len(data)] = data
        self.position += len(data)
        return len(data)


def open_remote(index: int) -> parquet.ParquetFile:
    return parquet.ParquetFile(RemoteFile(URL.format(index)), buffer_size=0, pre_buffer=False)


def scan_titles(index: int) -> list[dict]:
    rows, found = open_remote(index), []
    for group in range(rows.metadata.num_row_groups):
        for number, row in enumerate(rows.read_row_group(group, columns=TITLE_COLUMNS).to_pylist()):
            title, date = (row["title"] or "").strip(), str(row["posted_at"] or "")[:10]
            if FIRST_DATE <= date <= LAST_DATE and is_candidate(title):
                found.append(
                    {
                        "id": str(row["uuid"]),
                        "title": title,
                        "company": row["company"] or "",
                        "date": date,
                        "place": (index, group, number),
                    }
                )
    print(f"file {index}: {len(found)} candidates", flush=True)
    return found


def read_descriptions(task: tuple[int, list[dict]]) -> None:
    index, candidates = task
    rows, groups = open_remote(index), defaultdict(list)
    for candidate in candidates:
        groups[candidate["place"][1]].append(candidate)
    for group, members in sorted(groups.items()):
        column = rows.read_row_group(group, columns=["description"]).column(0)
        for candidate in members:
            text = column[candidate["place"][2]].as_py() or ""
            # Neutral and level-less titles only matter for the Node.js backend sample.
            needed = level_of(candidate["title"]) and profession_of(candidate["title"])
            candidate["description"] = text if needed or MENTIONS_NODE.search(text) else None
    print(f"file {index}: descriptions ready", flush=True)


def fetch(output: Path) -> None:
    with ThreadPoolExecutor(5) as pool:
        found = [candidate for part in pool.map(scan_titles, range(FILES)) for candidate in part]
        unique = {}
        for candidate in sorted(found, key=lambda item: item["id"]):
            # The same opening is often posted once per city; an unknown company is not a duplicate.
            key = (normalize(candidate["title"]), normalize(candidate["company"]) or candidate["id"])
            unique.setdefault(key, candidate)
        by_file = defaultdict(list)
        for candidate in unique.values():
            by_file[candidate["place"][0]].append(candidate)
        list(pool.map(read_descriptions, sorted(by_file.items())))
    lines = [
        json.dumps({key: item[key] for key in ("id", "title", "company", "date", "description")}, ensure_ascii=False)
        for item in sorted(unique.values(), key=lambda item: item["id"])
        if item["description"] is not None
    ]
    output.write_bytes(gzip.compress(("\n".join(lines) + "\n").encode("utf-8"), mtime=0))
    print(f"{len(found)} candidates, {len(unique)} unique, {len(lines)} saved, SHA256 {source_hash(output)}")


def read_extract(path: Path) -> list[dict]:
    with gzip.open(path, "rt", encoding="utf-8") as stream:
        return [json.loads(line) for line in stream]


def vacancy_level(title: str, text: str, profession: str) -> tuple[str | None, str]:
    level = level_of(title)
    if level or profession != "backend-nodejs":
        return level, "EXPLICIT"
    return inferred_level(text), "INFERRED"


def belongs_to(profession: str, title: str, text: str) -> bool:
    if profession_of(title) == profession:
        return True
    return (
        profession == "backend-nodejs"
        and profession_of(title) is None
        and is_generic_software(title)
        and bool(BACKEND.search(text))
        and not FULL_STACK.search(text)
    )


def build(rows: list[dict], profession: str, alias_paths: list[Path], skills: list[str]) -> tuple[dict, dict]:
    aliases = load_aliases(*ALIASES, *alias_paths)
    counts, seen, result = Counter(), set(), []
    for row in rows:
        text = plain_text(row["description"])
        if row["id"] in NOT_BACKEND or not belongs_to(profession, row["title"], text):
            continue
        counts["candidates"] += 1
        if not is_english(text):
            counts["excluded_not_english_or_empty"] += 1
            continue
        level, level_source = vacancy_level(row["title"], text, profession)
        if level is None:
            counts["excluded_unknown_level"] += 1
            continue
        if conflicts_with_description(level, level_source, text):
            counts["excluded_conflicting_experience"] += 1
            continue
        found = detect_skills(f"{row['title']}\n{text}", aliases)
        if not matches_stack(profession, set(found)):
            counts["excluded_other_stack"] += 1
            continue
        # Words only: the same text is often posted once with markup and once without it.
        fingerprint = (level, " ".join(WORD.findall(text.casefold())))
        if fingerprint in seen:
            counts["duplicate_content"] += 1
            continue
        seen.add(fingerprint)
        result.append(
            {
                "source": SOURCE,
                "externalId": row["id"],
                "title": row["title"],
                "profession": profession,
                "level": level,
                "levelSource": level_source,
                "publishedAt": row["date"],
                "skills": [skill for skill in found if skill in skills],
                "skillsProcessed": True,
            }
        )
    result.sort(key=lambda vacancy: vacancy["externalId"])
    dates = sorted(vacancy["publishedAt"] for vacancy in result)
    summary = {
        "counts": dict(sorted(counts.items())),
        "levels": {
            level: {
                "N": sum(v["level"] == level for v in result),
                "explicit": sum(v["level"] == level and v["levelSource"] == "EXPLICIT" for v in result),
                "skills": dict(Counter(s for v in result if v["level"] == level for s in v["skills"]).most_common()),
            }
            for level in ("TRAINEE", "JUNIOR")
        },
        "years": dict(sorted(Counter(date[:4] for date in dates).items())),
        "dates": [dates[0], dates[-1]] if dates else [],
        "withoutSkills": sum(not v["skills"] for v in result),
    }
    return {"vacancies": result}, summary


def audit(rows: list[dict], vacancies: Path, per_level: int) -> None:
    descriptions = {row["id"]: plain_text(row["description"]) for row in rows}
    groups = defaultdict(list)
    for vacancy in json.loads(vacancies.read_text(encoding="utf-8"))["vacancies"]:
        groups[vacancy["level"]].append(vacancy)
    for level in sorted(groups):
        ordered = sorted(groups[level], key=lambda v: hashlib.sha256(v["externalId"].encode()).hexdigest())
        for vacancy in ordered[:per_level]:
            record = {key: vacancy[key] for key in ("externalId", "title", "level", "publishedAt", "skills")}
            record["descriptionExcerpt"] = descriptions[vacancy["externalId"]][:450]
            print(json.dumps(record, ensure_ascii=True))


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    for name in ("fetch", "build", "audit"):
        command = commands.add_parser(name)
        command.add_argument("extract", type=Path, help="Local extract with raw descriptions (.jsonl.gz)")
        if name != "fetch":
            command.add_argument("--profession", choices=sorted(SAMPLES), required=True)
        if name == "audit":
            command.add_argument("--per-level", type=int, default=20)
    args = parser.parse_args()
    if args.command == "fetch":
        fetch(args.extract)
        return
    alias_paths, skills, output = SAMPLES[args.profession]
    rows = read_extract(args.extract)
    if args.command == "audit":
        audit(rows, output, args.per_level)
        return
    vacancies, summary = build(rows, args.profession, alias_paths, skills)
    output.write_bytes((json.dumps(vacancies, ensure_ascii=False, indent=2) + "\n").encode("utf-8"))
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()

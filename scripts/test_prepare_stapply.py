"""Focused checks for the Stapply sampling rules."""

import unittest

from prepare_stapply import (
    ALIASES,
    SAMPLES,
    SOURCE,
    belongs_to,
    build,
    inferred_level,
    is_candidate,
    is_english,
    level_of,
    matches_stack,
    plain_text,
    profession_of,
)
from prepare_vacancies import detect_skills, load_aliases

ENGLISH_TEXT = "You will work with the team and learn to build reports for our clients. " * 5


def row(identifier: str, title: str, description: str = ENGLISH_TEXT) -> dict:
    return {"id": identifier, "title": title, "company": "", "date": "2026-05-01", "description": description}


class TitleRulesTest(unittest.TestCase):
    def test_each_title_belongs_to_one_profession(self) -> None:
        for title, profession in {
            "Junior Front-End Developer": "frontend",
            "React Developer Intern": "frontend",
            "Backend Engineer Intern": "backend-nodejs",
            "Junior Node.js Developer": "backend-nodejs",
            "Full Stack Developer (React + Node.js)": "full-stack",
            "Associate Data Analyst": "data-analyst",
            "Business Intelligence Analyst I": "data-analyst",
            "Junior AI Engineer": "ai-ml-engineer",
            "Machine Learning Intern": "ai-ml-engineer",
        }.items():
            with self.subTest(title=title):
                self.assertEqual(profession_of(title), profession)

    def test_nearby_roles_are_excluded(self) -> None:
        for title in [
            "Front End Entry Level",
            "Front End Checkout Team Associate",
            "Front-End Implementation Engineer (Synthesis)",
            "Junior Backend Engineer (Java)",
            "Backend Compiler Engineer - New College Grad",
            "Junior Full Stack Java Developer",
            "Junior Data Entry Analyst",
            "Clinical Data Analyst I",
            "AI Research Engineer Intern",
            "AI Intern",
            "AI Product Intern",
        ]:
            with self.subTest(title=title):
                self.assertIsNone(profession_of(title))

    def test_level_needs_one_explicit_marker(self) -> None:
        self.assertEqual(level_of("Data Analyst Intern"), "TRAINEE")
        self.assertEqual(level_of("Data Analyst I"), "JUNIOR")
        self.assertEqual(level_of("New Grad Software Engineer"), "JUNIOR")
        for title in ["Data Analyst", "Data Analyst II", "Senior Associate Data Analyst", "Junior Data Analyst Intern"]:
            with self.subTest(title=title):
                self.assertIsNone(level_of(title))

    def test_only_backend_reads_titles_without_level_or_stack(self) -> None:
        self.assertTrue(is_candidate("Backend Engineer"))
        self.assertTrue(is_candidate("Software Engineer Intern"))
        for title in ["Data Analyst", "Software Engineer", "Senior Backend Engineer", "Java Software Engineer Intern"]:
            with self.subTest(title=title):
                self.assertFalse(is_candidate(title))


class DescriptionRulesTest(unittest.TestCase):
    def test_neutral_title_is_backend_only_by_description(self) -> None:
        self.assertTrue(belongs_to("backend-nodejs", "Software Engineer Intern", "You will build back-end services"))
        for text in ["You will build web pages", "a full-stack team, backend tasks"]:
            with self.subTest(text=text):
                self.assertFalse(belongs_to("backend-nodejs", "Software Engineer Intern", text))
        self.assertFalse(belongs_to("frontend", "Software Engineer Intern", "You will build back-end services"))

    def test_inferred_level_uses_required_experience(self) -> None:
        self.assertEqual(inferred_level("1+ years of experience with Node.js"), "JUNIOR")
        self.assertEqual(inferred_level("No prior experience required"), "TRAINEE")
        for text in ["2+ years of experience", "1 year of SQL, 3 years of experience", "10+ years of experience", "a team"]:
            with self.subTest(text=text):
                self.assertIsNone(inferred_level(text))

    def test_stack_has_to_be_javascript(self) -> None:
        self.assertTrue(matches_stack("full-stack", {"react", "typescript"}))
        self.assertTrue(matches_stack("backend-nodejs", {"nodejs"}))
        self.assertFalse(matches_stack("full-stack", {"react", "sql"}))
        self.assertFalse(matches_stack("backend-nodejs", {"javascript", "sql"}))

    def test_text_is_cleaned_and_only_english_is_kept(self) -> None:
        self.assertEqual(plain_text("&lt;p&gt;SQL &amp;amp; Excel&lt;/p&gt;<br>daily"), "SQL & Excel daily")
        self.assertTrue(is_english(ENGLISH_TEXT))
        self.assertFalse(is_english("Vous travaillez avec les données pour nos clients et votre équipe. " * 8))
        self.assertFalse(is_english("Data Analyst"))


class SampleTest(unittest.TestCase):
    def test_build_keeps_only_normalized_unique_vacancies(self) -> None:
        aliases, skills, _ = SAMPLES["data-analyst"]
        rows = [
            row("b", "Junior Data Analyst", f"<p>{ENGLISH_TEXT} SQL, HTML and Excel</p>"),
            row("a", "Junior Data Analyst", f"{ENGLISH_TEXT} SQL, HTML and Excel"),
            row("c", "Data Analyst Intern", f"{ENGLISH_TEXT} 5+ years of experience"),
            row("d", "Data Analyst"),
        ]
        vacancies = build(rows, "data-analyst", aliases, skills)[0]["vacancies"]
        self.assertEqual(
            vacancies,
            [
                {
                    "source": SOURCE,
                    "externalId": "b",
                    "title": "Junior Data Analyst",
                    "profession": "data-analyst",
                    "level": "JUNIOR",
                    "levelSource": "EXPLICIT",
                    "publishedAt": "2026-05-01",
                    "skills": ["excel", "sql"],
                    "skillsProcessed": True,
                }
            ],
        )

    def test_analyst_aliases(self) -> None:
        aliases = load_aliases(*ALIASES, *SAMPLES["data-analyst"][0])
        for text, skill in {
            "advanced Excel": "excel",
            "Google Sheets": "excel",
            "PowerBI dashboards": "powerbi",
            "Python, R, SQL": "r",
            "proficiency in R or Python": "r",
            "cleaning and validating data": "data-quality",
            "statistical analysis": "statistics",
            "data warehouse": "etl",
        }.items():
            with self.subTest(text=text):
                self.assertIn(skill, detect_skills(text, aliases))
        for text, skill in {
            "excel in a fast-paced team": "excel",
            "Excel at communication": "excel",
            "our R&D department": "r",
            "R & D": "r",
        }.items():
            with self.subTest(text=text):
                self.assertNotIn(skill, detect_skills(text, aliases))


class DictionaryTest(unittest.TestCase):
    def test_every_skill_has_an_alias(self) -> None:
        for profession, (aliases, skills, _) in SAMPLES.items():
            with self.subTest(profession=profession):
                self.assertLessEqual(set(skills), set(load_aliases(*ALIASES, *aliases)))


if __name__ == "__main__":
    unittest.main()

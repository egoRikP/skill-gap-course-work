"""Focused checks for the offline vacancy normalization rules."""

from pathlib import Path
import unittest

from prepare_vacancies import (
    classify_level,
    conflicts_with_description,
    detect_skills,
    is_frontend,
    load_aliases,
)


class VacancyRulesTest(unittest.TestCase):
    def test_frontend_titles_exclude_nearby_roles(self) -> None:
        self.assertTrue(is_frontend("Junior Front-End Developer"))
        self.assertTrue(is_frontend("Trainee React Engineer"))
        for title in [
            "Full Stack Developer (React + Node.js)",
            "React Native Developer",
            "Python/Django + React Developer",
            "Growth Engineer (React.js)",
            "Front-end Consultant",
            "Webflow Front End Developer",
        ]:
            with self.subTest(title=title):
                self.assertFalse(is_frontend(title))

    def test_level_source_and_conflicting_experience(self) -> None:
        self.assertEqual(classify_level("Frontend Intern", "1y"), ("TRAINEE", "EXPLICIT"))
        self.assertEqual(classify_level("Junior React Developer", "no_exp"), ("JUNIOR", "EXPLICIT"))
        self.assertEqual(classify_level("Frontend Developer", "no_exp"), ("TRAINEE", "INFERRED"))
        self.assertEqual(classify_level("Frontend Developer", "1y"), ("JUNIOR", "INFERRED"))
        self.assertEqual(classify_level("Senior Frontend Developer", "1y"), (None, "UNKNOWN"))
        self.assertTrue(conflicts_with_description("TRAINEE", "INFERRED", "2+ years of React"))
        self.assertTrue(conflicts_with_description("JUNIOR", "INFERRED", "3 years experience"))
        self.assertFalse(conflicts_with_description("JUNIOR", "EXPLICIT", "2 years experience"))

    def test_aliases_match_technical_terms_without_substrings(self) -> None:
        aliases = load_aliases(Path("data/skill-aliases.json"))
        self.assertEqual(
            set(aliases), {"html", "css", "javascript", "react", "git", "typescript"}
        )
        self.assertEqual(
            detect_skills("HTML5, SCSS, JS, React.js, GitLab, TypeScript", aliases),
            ["css", "git", "html", "javascript", "react", "typescript"],
        )
        self.assertEqual(detect_skills("Node.js, GitHub, React Native", aliases), [])
        self.assertEqual(detect_skills("We react quickly to change", aliases), [])
        self.assertEqual(detect_skills("react.js", aliases), ["react"])
        self.assertEqual(detect_skills("HTML and HTML5", aliases), ["html"])


if __name__ == "__main__":
    unittest.main()

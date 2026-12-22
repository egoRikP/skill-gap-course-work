"""Focused checks for the offline vacancy normalization rules."""

from pathlib import Path
import unittest

from prepare_vacancies import (
    SAMPLES,
    classify_level,
    conflicts_with_description,
    detect_skills,
    is_backend_nodejs,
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
            "Jr QA, Frontend or Data Entry associate",
        ]:
            with self.subTest(title=title):
                self.assertFalse(is_frontend(title))

    def test_level_source_and_conflicting_experience(self) -> None:
        self.assertEqual(classify_level("Frontend Intern", "1y"), ("TRAINEE", "EXPLICIT"))
        self.assertEqual(classify_level("Junior React Developer", "no_exp"), ("JUNIOR", "EXPLICIT"))
        self.assertEqual(classify_level("Frontend Developer", "no_exp"), ("TRAINEE", "INFERRED"))
        self.assertEqual(classify_level("Frontend Developer", "1y"), ("JUNIOR", "INFERRED"))
        self.assertEqual(classify_level("Senior Frontend Developer", "1y"), (None, "UNKNOWN"))
        self.assertEqual(classify_level("Mid React.js engineer", "1y"), (None, "UNKNOWN"))
        self.assertTrue(conflicts_with_description("TRAINEE", "INFERRED", "2+ years of React"))
        self.assertTrue(conflicts_with_description("JUNIOR", "INFERRED", "3 years experience"))
        self.assertFalse(conflicts_with_description("JUNIOR", "EXPLICIT", "2 years experience"))

    def test_fractional_and_range_experience_uses_lower_bound(self) -> None:
        for text in ["0.5+ years of experience", "1,5 + years with Angular", "1-3 years", "Angular 2+\r\n-1+ years"]:
            with self.subTest(text=text):
                self.assertFalse(conflicts_with_description("JUNIOR", "INFERRED", text))
        self.assertTrue(conflicts_with_description("JUNIOR", "INFERRED", "2-3 years of React"))
        self.assertTrue(conflicts_with_description("JUNIOR", "INFERRED", "JavaScript (2+ year)"))
        self.assertTrue(conflicts_with_description("JUNIOR", "EXPLICIT", "-5 years of experience"))
        self.assertFalse(conflicts_with_description("TRAINEE", "INFERRED", "0,5+ year(s)"))

    def test_company_age_is_not_required_experience(self) -> None:
        for text in [
            "Our company has 8 years on the market",
            "We have been on the worldwide market for more than 8 years.",
            "founded 5 years ago",
            "a 3 years old startup",
            "home office upgrade every 3 years",
            "developed for the past 6 years",
        ]:
            with self.subTest(text=text):
                self.assertFalse(conflicts_with_description("JUNIOR", "INFERRED", text))
        self.assertTrue(
            conflicts_with_description(
                "JUNIOR", "INFERRED", "8 years on the market. Requirements: 3+ years of React"
            )
        )

    def test_backend_titles_require_nodejs_and_exclude_nearby_roles(self) -> None:
        node = load_aliases(Path("data/skill-aliases.json"))["nodejs"]
        for title in ("Junior Node.js Developer", "Trainee NodeJS Developer", "Backend Developer (Node JS)", "Node Developer"):
            self.assertTrue(is_backend_nodejs(title, "", "", node), title)
        for title in (
            "Full Stack Developer (React+Node)",
            "ReactJS/NodeJS developer",
            "Junior Node.js/VueJs Developer",
            "Junior Backend Developer (Go)",
            "Business Analyst(Node-Red)",
            "Linux, Erlang, Node.js engineer",
            "QA engineer (Node.js)",
            "Java Backend Developer",
        ):
            self.assertFalse(is_backend_nodejs(title, "Node.js", "Node.js", node), title)
        self.assertTrue(is_backend_nodejs("Back-end Developer", "We use Node.js", "Node.js", node))
        self.assertFalse(is_backend_nodejs("Back-end Developer", "We use Node.js", "PHP", node))
        self.assertFalse(is_backend_nodejs("Back-end Developer", "REST services", "JavaScript", node))

    def test_backend_aliases(self) -> None:
        aliases = load_aliases(*SAMPLES["backend-nodejs"][0])
        cases = {
            "Express.js, MySQL": {"express", "sql"},
            "a framework (for example, express) and PostgreSQL": {"express", "sql"},
            "express/hapi, dockerized services": {"express", "docker"},
            "NoSQL, no-SQL, express your ideas": set(),
            "American Express": set(),
        }
        for text, expected in cases.items():
            found = set(detect_skills(text, aliases)) & {"express", "sql", "docker"}
            self.assertEqual(found, expected, text)

    def test_aliases_match_technical_terms_without_substrings(self) -> None:
        aliases = load_aliases(Path("data/skill-aliases.json"))
        self.assertLessEqual(
            {"html", "css", "javascript", "react", "git", "typescript"}, set(aliases)
        )
        self.assertEqual(
            detect_skills("HTML5, CSS3, JS, React.js, Git, TypeScript", aliases),
            ["css", "git", "html", "javascript", "react", "typescript"],
        )
        self.assertEqual(detect_skills("GitHub, GitLab CI, React Native, react native", aliases), [])
        self.assertEqual(detect_skills("We react quickly to change", aliases), [])
        for text in ["react.js", "REACT", "flux, react", "experience with react", "ember - react"]:
            with self.subTest(text=text):
                self.assertEqual(detect_skills(text, aliases), ["react"])
        self.assertEqual(detect_skills("JS/TS", aliases), ["javascript", "typescript"])
        self.assertEqual(detect_skills("requirements and tests, index.ts", aliases), [])
        self.assertEqual(detect_skills("HTML and HTML5", aliases), ["html"])

    def test_analytics_only_technologies(self) -> None:
        aliases = load_aliases(Path("data/skill-aliases.json"))
        for text, expected in [
            ("AngularJS", ["angular"]),
            ("Angular 2+", ["angular"]),
            ("SCSS", ["css", "sass"]),
            ("Vue.js 3, VueJS", ["vue"]),
            ("Next.js / NextJS", ["nextjs"]),
            ("what comes next", []),
            ("Node.js and NodeJS", ["nodejs"]),
            ("a node in the graph, node_modules", []),
            ("RESTful services, REST", ["rest-api"]),
            ("the rest of the team", []),
            ("Redux Toolkit, RxJS, GraphQL", ["graphql", "redux", "rxjs"]),
            ("jQuery, Bootstrap 4, Webpack 5", ["bootstrap", "jquery", "webpack"]),
            ("a bootstrapped startup", []),
            ("Jest, Figma", ["figma", "jest"]),
        ]:
            with self.subTest(text=text):
                self.assertEqual(detect_skills(text, aliases), expected)


if __name__ == "__main__":
    unittest.main()

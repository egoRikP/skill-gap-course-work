# Походження каталогу KAN-13

Каталог `content.json` є експертною навчальною моделлю, а не результатом підрахунку вакансій. Десять тем для обох Frontend-профілів погоджено власником проєкту 18.12.2026. Ринкові частоти та комбіновані ваги визначаються окремо після перевірки даних вакансій.

| Ключ теми | Джерело для визначення змісту |
| --- | --- |
| `html-basics` | [MDN: Structuring content with HTML](https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Structuring_content) |
| `css-basics` | [MDN: CSS styling basics](https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Styling_basics) |
| `js-basics` | [MDN: Dynamic scripting with JavaScript](https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Scripting) |
| `js-dom` | [MDN: DOM scripting introduction](https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Scripting/DOM_scripting) |
| `react-basics` | [React: Describing the UI](https://react.dev/learn/describing-the-ui) |
| `git-basics` | [Pro Git: Git Basics](https://git-scm.com/book/en/v2/Git-Basics-Getting-a-Git-Repository) |
| `css-layout` | [MDN: CSS layout](https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/CSS_layout) |
| `js-async` | [MDN: Introducing asynchronous JavaScript](https://developer.mozilla.org/en-US/docs/Learn_web_development/Extensions/Async_JS/Introducing) |
| `typescript-basics` | [TypeScript for JavaScript Programmers](https://www.typescriptlang.org/docs/handbook/typescript-in-5-minutes.html) |
| `react-state` | [React: Managing State](https://react.dev/learn/managing-state) |

П'ять професій, рівні Trainee/Junior, стани профілів і правила імпорту взято з [меж MVP](https://skillgap.atlassian.net/wiki/spaces/KAN/pages/425985/01.+MVP), [технічних рішень](https://skillgap.atlassian.net/wiki/spaces/KAN/pages/458753/02.) і [KAN-13](https://skillgap.atlassian.net/browse/KAN-13). Діапазони `E` і `R`, не більше чотирьох базових тем та обчислення ваг — з [ALG-01–04](https://skillgap.atlassian.net/wiki/spaces/KAN/pages/491521/03.+ALG-01+04) і контракту імпортера.

`expertWeight` — судження про відносну важливість навички для профілю, а не статистика. JavaScript має 1,0 в обох профілях як основа браузерної поведінки, React і TypeScript. HTML і CSS мають 0,9 як основа структури та стилів. React (0,6/0,9), TypeScript (0,5/0,8) і Git (0,6/0,7) розрізняють очікування Trainee та Junior. `requiredLevel` задає мінімальну експертну вимогу до кожної теми в діапазоні 1–5; для Junior він не нижчий за Trainee.

## Backend (Node.js), KAN-45

Структуру й експертні ваги профілів у `content.backend-nodejs.json` погоджено власником проєкту 22.12.2026. Навички `nodejs`, `rest-api` і `jest` уже були в каталозі, нові — `express`, `sql` і `docker`.

| Ключ теми | Навичка | Джерело для визначення змісту |
| --- | --- | --- |
| `node-basics` | `nodejs` | [Node.js: Introduction](https://nodejs.org/learn/getting-started/introduction-to-nodejs) |
| `http-rest` | `rest-api` | [MDN: Overview of HTTP](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Overview), [RFC 9110](https://www.rfc-editor.org/rfc/rfc9110.html) |
| `sql-basics` | `sql` | [PostgreSQL: The SQL Language](https://www.postgresql.org/docs/current/tutorial-sql.html) |
| `express-basics` | `express` | [Express: Routing](https://expressjs.com/en/guide/routing/) |
| `node-runtime` | `nodejs` | [Node.js: The Event Loop](https://nodejs.org/learn/asynchronous-work/event-loop-timers-and-nexttick) |
| `sql-design` | `sql` | [PostgreSQL: Constraints](https://www.postgresql.org/docs/current/ddl-constraints.html) |
| `api-security` | `rest-api` | [OWASP: REST Security](https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html) |
| `api-testing` | `jest` | [Jest: Getting Started](https://jestjs.io/docs/getting-started) |
| `docker-basics` | `docker` | [Docker: What is a container?](https://docs.docker.com/learn/content/what-is-a-container/) |

Ринкові частоти рахуються за [вибіркою Backend](vacancies-provenance.md#вибірка-backend-nodejs-kan-45). Для навички `jest` у профілі Junior задано експертну вагу 0,6.

## Data Analyst

Структуру та ваги `content.data-analyst.json` підготовлено за допомогою AI на основі [вибірки 2025–2026](vacancies-provenance.md#data-analyst). Власник перевіряє їх перед публікацією: після неї змінити їх не можна. Тема й навичка `sql-basics` / `sql` належать пакету Backend.

| Ключ теми | Навичка | Джерело для визначення змісту |
| --- | --- | --- |
| `spreadsheets-basics` | `excel` | [Microsoft: Overview of formulas in Excel](https://support.microsoft.com/en-us/office/overview-of-formulas-in-excel-ecfdc708-9162-49e8-b993-c311f47ca173) |
| `statistics-basics` | `statistics` | [OpenStax: Introductory Statistics 2e](https://openstax.org/books/introductory-statistics-2e/pages/2-introduction) |
| `data-viz-basics` | `data-visualization` | [Wilke: Fundamentals of Data Visualization](https://clauswilke.com/dataviz/) |
| `data-quality` | `data-quality` | [The Government Data Quality Framework](https://www.gov.uk/government/publications/the-government-data-quality-framework/the-government-data-quality-framework) |
| `sql-analytics` | `sql` | [PostgreSQL: Window Functions](https://www.postgresql.org/docs/current/tutorial-window.html) |
| `python-basics` | `python` | [The Python Tutorial](https://docs.python.org/3/tutorial/introduction.html) |
| `bi-modeling` | `powerbi` | [Power BI: star schema](https://learn.microsoft.com/en-us/power-bi/guidance/star-schema) |
| `pandas-basics` | `python` | [10 minutes to pandas](https://pandas.pydata.org/docs/user_guide/10min.html) |
| `metrics-experiments` | `statistics` | [Miller: How Not To Run an A/B Test](https://www.evanmiller.org/how-not-to-run-an-ab-test.html) |

SQL (0,9/1,0) та Excel (0,9/0,9) мають найбільші ваги як щоденні інструменти аналітика. Python (0,5/0,7), Power BI (0,6/0,8) і якість даних (0,5/0,7) розрізняють очікування Trainee та Junior. Tableau, Looker, R і ETL є в каталозі лише для аналітики ринку: окрема тема Tableau повторювала б поняття Power BI.

## Full Stack

`content.full-stack.json` поєднує теми пакетів Frontend і Backend: 12 тем для Trainee і 17 для Junior. Нова тема `fullstack-integration` (навичка `rest-api`) охоплює взаємодію клієнта й сервера; джерело змісту — [MDN: Client-Server Overview](https://developer.mozilla.org/en-US/docs/Learn_web_development/Extensions/Server-side/First_steps/Client-Server_overview).

Структуру та ваги підготовлено за допомогою AI на основі [вибірки 2025–2026](vacancies-provenance.md#full-stack); власник перевіряє їх перед публікацією. JavaScript має вагу 1,0 як спільна мова обох частин, React і Node.js — 0,8/0,9. HTML і CSS (0,7) важать менше, ніж у Frontend. Jest і Docker (0,5) є лише в Junior. MongoDB додано до пакета Backend тільки для аналітики ринку.

## AI/ML Engineer

Структуру та ваги `content.ai-ml-engineer.json` підготовлено за допомогою AI на основі [вибірки 2025–2026](vacancies-provenance.md#aiml-engineer); власник перевіряє їх перед публікацією.

| Ключ теми | Навичка | Джерело для визначення змісту |
| --- | --- | --- |
| `ml-basics` | `machine-learning` | [Google: Machine Learning Crash Course](https://developers.google.com/machine-learning/crash-course) |
| `ml-evaluation` | `machine-learning` | [Google: Classification — Accuracy, recall, precision](https://developers.google.com/machine-learning/crash-course/classification/accuracy-precision-recall) |
| `sklearn-workflow` | `scikit-learn` | [scikit-learn: Common pitfalls and recommended practices](https://scikit-learn.org/stable/common_pitfalls.html) |
| `neural-networks` | `pytorch` | [PyTorch: Optimizing Model Parameters](https://docs.pytorch.org/tutorials/beginner/basics/optimization_tutorial.html) |
| `llm-basics` | `llm` | [Prompt Engineering Guide: Elements of a Prompt](https://www.promptingguide.ai/introduction/elements) |
| `rag-basics` | `rag` | [Hugging Face: Advanced RAG on Hugging Face documentation](https://huggingface.co/learn/cookbook/en/advanced_rag) |

Python (1,0/1,0) і машинне навчання (0,9/1,0) — основа ролі. LLM згадано приблизно в половині вакансій Trainee, тому `llm-basics` є і в цьому профілі, але з рівнем 1 і вагою 0,5. PyTorch, RAG і SQL входять лише до Junior. TensorFlow, комп’ютерний зір, AI-агенти та Azure додано тільки для аналітики ринку.

## Пілотний набір

Пілотна пара: `html-basics` → `css-basics`. Вона замкнена за передумовами. Двотемний Draft-профіль у `content.pilot.json` призначений тільки для ізольованої dev-БД. Він має окрему професію `frontend-pilot`, тому навіть помилковий імпорт поверх основного каталогу не змінить профіль Frontend Trainee. Банк питань і матеріали описано в [question-bank.md](question-bank.md).

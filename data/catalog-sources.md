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

Пілотна пара: `html-basics` → `css-basics`. Вона замкнена за передумовами. Двотемний Draft-профіль у `content.pilot.json` призначений тільки для ізольованої dev-БД. Він має окрему професію `frontend-pilot`, тому навіть помилковий імпорт поверх основного каталогу не змінить профіль Frontend Trainee. Банк питань і матеріали описано в [question-bank.md](question-bank.md).

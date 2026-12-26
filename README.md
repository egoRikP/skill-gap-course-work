# Skill-Gap

Вебсервіс аналізу вимог вакансій та персонального плану розвитку (курсова робота).

## Структура

- `frontend/` — React, TypeScript, Vite, Tailwind CSS
- `backend/` — Node.js, Express, TypeScript, Prisma
- `data/` — підготовлені JSON-дані
- `scripts/` — допоміжні скрипти
- `Dockerfile`, `compose.yaml` — запуск у Docker
- `docs/design/DESIGN_SYSTEM.md` — правила інтерфейсу

## Системні вимоги

| Що | Мінімум |
| --- | --- |
| ОС | Windows 10/11, macOS або Linux із підтримкою Docker |
| Процесор і пам'ять | 2 ядра, 4 ГБ RAM; для Docker Desktop — 8 ГБ |
| Диск | 5 ГБ вільного місця (образ застосунку — 1,5 ГБ, PostgreSQL — 0,5 ГБ) |
| Мережа | для встановлення пакетів та образів і для необов'язкового входу через Google; інших зовнішніх сервісів немає |
| Програми | Docker із Docker Compose 2; для запуску без контейнера ще Node.js 22.12 або новіший і npm |
| Браузер | актуальна версія Chrome, Edge, Firefox або Safari |

## Запуск

Команди виконуються з кореня репозиторію. Є два способи, обидва використовують ту саму базу даних.

### Спосіб 1. Node.js і PostgreSQL у Docker

1. Створіть файли змінних середовища:

```powershell
Copy-Item .env.example .env
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
```

2. Встановіть пакети:

```powershell
npm run setup
```

3. Зберіть застосунок:

```powershell
npm run build
```

4. Запустіть PostgreSQL і застосуйте міграції:

```powershell
docker compose up -d --wait
npm run db:deploy --prefix backend
```

5. Завантажте [початкові дані](#початкові-дані).

6. Запустіть сервер:

```powershell
npm start
```

Відкрийте <http://localhost:3000>. Сервер віддає і API, і зібраний frontend.

### Спосіб 2. Усе в Docker Compose

Node.js не потрібен. Порт 3000 має бути вільним; інший задають через `APP_PORT` у `.env`. Міграції застосовуються під час старту контейнера.

```powershell
Copy-Item .env.example .env
docker compose --profile app up -d --build --wait
```

Завантажте дані та створіть облікові записи:

```powershell
docker compose exec app npm run import:content -- ../data/content.json
docker compose exec app npm run import:vacancies -- ../data/vacancies.json
docker compose exec app npm run profile:publish -- frontend TRAINEE
docker compose exec app npm run profile:publish -- frontend JUNIOR
docker compose exec app npm run admin:create -- admin@example.com
docker compose exec app npm run demo:create -- demo@example.com
```

Повідомлення `.env not found` тут очікуване: змінні передає Compose.

Відкрийте <http://localhost:3000>. Зупинити, зберігши дані: `docker compose --profile app down`.

### Початкові дані

Ваги навичок фіксуються під час публікації, тому вакансії імпортують раніше.

```powershell
npm run import:content --prefix backend -- data/content.json
npm run import:vacancies --prefix backend -- data/vacancies.json
npm run profile:publish --prefix backend -- frontend TRAINEE
npm run profile:publish --prefix backend -- frontend JUNIOR
```

Після цього доступні аналітика, вибір цілі, діагностика й навчання. Опублікований профіль змінити не можна, тому спершу перегляньте питання в `data/content.json`.

### Демонстраційні облікові записи

Пароль (від 8 символів) команди запитують під час запуску; готових паролів у репозиторії немає.

```powershell
npm run admin:create --prefix backend -- admin@example.com
npm run demo:create --prefix backend -- demo@example.com
```

`demo:create` створює користувача з ціллю Frontend Junior, який пройшов діагностику трьох тем і має сформовану дорожню карту. Команда лише відповідає на питання: рівні, прогалини та карту обчислюють ті самі алгоритми, що й для звичайного користувача.

Приклад повторної діагностики:

1. Увійдіть як `demo@example.com` і відкрийте «Мій розвиток». «Основи CSS» мають рівень 1 із потрібних 3.
2. Відкрийте цю тему й натисніть «Перевірити знання знову». Правильні відповіді є в `data/content.json` у полі `correct`.
3. Після рівня 3 або вищого тема перейде до завершених, а прогрес оновиться.

### Вхід через Google

Необов'язковий крок. Потрібен OAuth-клієнт у [Google Cloud Console](https://console.cloud.google.com/):

1. Створіть проєкт і заповніть екран згоди (Google Auth Platform): тип аудиторії — External, області доступу — `openid`, `email` та `profile`. Поки застосунок у режимі Testing, додайте потрібні адреси до Test users.
2. Створіть OAuth-клієнт типу Web application. У **Authorized redirect URIs** додайте адреси, з яких відкриваєте застосунок:
   - `http://localhost:3000/api/auth/google/callback` — зібраний застосунок або Docker;
   - `http://localhost:5173/api/auth/google/callback` — розробка через Vite.
3. Запишіть Client ID і Client secret у `GOOGLE_CLIENT_ID` та `GOOGLE_CLIENT_SECRET` (`backend/.env`, для Docker — `.env`) і перезапустіть сервер.

Як це працює:

- «Увійти через Google» без наявного профілю спершу просить підтвердити створення акаунта, а «Зареєструватися через Google» створює його одразу.
- Якщо пошту Google уже використовує інший профіль, профілі не об'єднуються самі: увійдіть до наявного й підключіть Google на сторінці «Профіль».
- Пошта підключеного Google може відрізнятися від основної й не змінює її. Підключення та від'єднання потрібно підтвердити паролем; єдиний спосіб входу від'єднати не можна.
- Ім'я та фото Google показуються в меню акаунта. Ім'я заповнюється, лише якщо воно порожнє; фото оновлюється з кожним входом через Google і зникає після від'єднання. Зберігається лише адреса фото, а не файл.

## Змінні середовища

| Файл | Змінна | Призначення |
| --- | --- | --- |
| `.env` | `APP_PORT` | порт застосунку в Docker, типово `3000` |
| `.env` | `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_PORT` | параметри контейнера PostgreSQL |
| `backend/.env` | `PORT` | порт backend, типово `3000` |
| `backend/.env` | `APP_ORIGIN` | адреса frontend у розробці, типово `http://localhost:5173`; запити, що змінюють стан, приймаються лише з неї та з адреси самого сервера |
| `backend/.env` | `DATABASE_URL` | підключення до БД, обов'язкова |
| `backend/.env` або `.env` для Docker | `JWT_SECRET` | ключ підпису access-токенів, від 32 символів; якщо не задано, сервер створює новий під час запуску, а вхід користувачів зберігається |
| `backend/.env` або `.env` для Docker | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | [вхід через Google](#вхід-через-google); без них кнопки немає, вхід за паролем працює |
| `backend/.env` | `TEST_DATABASE_URL` | окрема БД для `test:db`, назва має закінчуватися на `_test` |
| `frontend/.env` | `BACKEND_URL` | адреса backend для dev-проксі, типово `http://localhost:3000` |

Значення `POSTGRES_*` мають збігатися з `DATABASE_URL` і `TEST_DATABASE_URL`, а `PORT` — з `BACKEND_URL`. Файли `.env` не додаються до Git.

## Запуск для розробки

PostgreSQL має бути запущений (`docker compose up -d --wait`). У двох окремих терміналах:

```powershell
npm run dev --prefix backend
```

```powershell
npm run dev --prefix frontend
```

Відкрийте <http://localhost:5173>: має відкритися головна сторінка, а після реєстрації — «Мій розвиток».
Без [початкових даних](#початкові-дані) аналітика й вибір цілі порожні.
Перевірка API напряму: <http://localhost:3000/api/health>.

## База даних

Схема — `backend/prisma/schema.prisma`, міграції — `backend/prisma/migrations/`.

Після зміни схеми створіть і застосуйте нову міграцію:

```powershell
npm run db:migrate --prefix backend
```

CHECK-обмеження Prisma не підтримує, їх дописують у SQL-файл міграції вручну.

`docker compose down` зупиняє PostgreSQL і зберігає дані; `docker compose down -v` видаляє їх безповоротно.

## Адміністратор

Реєстрація завжди створює звичайного користувача. Адміністратора створює лише команда, яка запитає пароль (від 8 символів):

```powershell
npm run admin:create --prefix backend -- admin@example.com
```

## Імпорт даних

Шлях до файлу — відносно директорії, з якої запущено команду. Спершу імпортують каталог, потім вакансії:

```powershell
npm run import:content --prefix backend -- data/content.json
npm run import:vacancies --prefix backend -- data/vacancies.json
```

Те саме, а також публікацію профілів, адміністратор може зробити на сторінці `/admin` (файли JSON до 10 МБ). Вона використовує ті самі перевірки, що й команди.

Після оновлення словника технологій повторіть обидві команди в тому самому порядку: спершу каталог, потім вакансії. Навички без вимог профілю потрібні лише аналітиці й не змінюють опублікованих профілів.

Приклади форматів — у `backend/test/fixtures/`, повний опис полів — у `backend/src/import/schemas.ts`.

- Файл імпортується однією транзакцією: якщо є хоча б одна помилка, дані не змінюються, а команда виводить усі знайдені помилки.
- Записи каталогу, питання й матеріали зіставляються за `key`, профілі — за професією та рівнем, вакансії — за `source` і `externalId`. Повторний імпорт не створює дублікатів.
- Записи, яких немає у файлі, не видаляються. Якщо запис є у файлі, його вкладені списки (передумови теми, вимоги профілю, навички вакансії) вважаються повними й замінюють попередні.
- Нові профілі мають стан Draft. Пакет, що змінює вимоги, ваги чи залежності профілю в стані Published або Archived, відхиляється.
- Питання не видаляють, а вимикають через `"active": false`. Пакет, після якого тема Published-профілю матиме менше від мінімуму (3 діагностичні питання на кожну складність, 2 практичні, 1 матеріал), відхиляється; заміну додають у той самий файл.

### Оновлення вибірки до 2025–2026

`data/vacancies.json` і `data/vacancies.backend-nodejs.json` містять вакансії 2025–2026 років зі Stapply. Попередні вибірки Djinni збережено у файлах `*.2020-2023.json`; імпортувати їх не потрібно.

У новій БД достатньо звичайного імпорту. Якщо БД уже містить вакансії Djinni, імпорт їх не видалить, і аналітика змішає обидві вибірки. Щоб залишити лише нову, після імпорту обох файлів один раз видаліть старі записи:

```powershell
docker compose exec db psql -U skillgap -d skillgap -c "DELETE FROM vacancies WHERE source = 'djinni-recruitment-english';"
```

Вимоги й ваги вже опублікованих профілів від цього не зміняться: їх зафіксовано під час публікації за попередньою вибіркою.

### Backend (Node.js)

`data/content.backend-nodejs.json` — окремий пакет із профілями Backend Trainee і Junior. Він посилається на спільні теми, тому його імпортують після `data/content.json`:

```powershell
npm run import:content --prefix backend -- data/content.backend-nodejs.json
npm run import:vacancies --prefix backend -- data/vacancies.backend-nodejs.json
```

Після імпорту профілі мають стан Draft. Вакансії імпортують до публікації, бо ваги фіксуються саме тоді й потім не змінюються:

```powershell
npm run profile:publish --prefix backend -- backend-nodejs TRAINEE
npm run profile:publish --prefix backend -- backend-nodejs JUNIOR
```

### Data Analyst

Профілі використовують тему SQL із пакета Backend, тому порядок такий: `content.json`, `content.backend-nodejs.json`, `content.data-analyst.json`. Профілі Backend публікувати для цього не обов'язково.

```powershell
npm run import:content --prefix backend -- data/content.data-analyst.json
npm run import:vacancies --prefix backend -- data/vacancies.data-analyst.json
npm run profile:publish --prefix backend -- data-analyst TRAINEE
npm run profile:publish --prefix backend -- data-analyst JUNIOR
```

### Full Stack

Профілі складено з тем Frontend і Backend, тому пакет імпортують після `content.json` і `content.backend-nodejs.json`. Рівні, підтверджені в цих напрямах, зберігаються.

```powershell
npm run import:content --prefix backend -- data/content.full-stack.json
npm run import:vacancies --prefix backend -- data/vacancies.full-stack.json
npm run profile:publish --prefix backend -- full-stack TRAINEE
npm run profile:publish --prefix backend -- full-stack JUNIOR
```

### AI/ML Engineer

Профілі використовують теми Frontend, Backend і Data Analyst, тому пакет імпортують останнім:

```powershell
npm run import:content --prefix backend -- data/content.ai-ml-engineer.json
npm run import:vacancies --prefix backend -- data/vacancies.ai-ml-engineer.json
npm run profile:publish --prefix backend -- ai-ml-engineer TRAINEE
npm run profile:publish --prefix backend -- ai-ml-engineer JUNIOR
```

### Пілотний набір

`data/content.pilot.json` — дві теми з питаннями й матеріалами для розробки діагностики. Його завантажують лише в окрему БД, а не в робочу:

```powershell
$env:DATABASE_URL = 'postgresql://skillgap:skillgap@localhost:5432/skillgap_pilot'
npm run db:deploy --prefix backend
npm run import:content --prefix backend -- data/content.pilot.json
Remove-Item Env:DATABASE_URL
```

Перша команда діє лише в поточному терміналі, остання повертає робочу БД з `backend/.env`.

## Публікація профілю

```powershell
npm run profile:publish --prefix backend -- frontend TRAINEE
npm run profile:publish --prefix backend -- frontend JUNIOR
```

Команда перевіряє замкненість і ациклічність тем, базові теми та мінімум питань і матеріалів. Якщо чогось бракує, вона виводить усі причини, а профіль лишається Draft. Під час публікації фіксуються ваги D, E, W, кількість вакансій N, джерела й період вибірки: спершу імпортуйте вакансії. Опублікований профіль змінити не можна.

Пілотний профіль публікують так само (`frontend-pilot TRAINEE`), але лише в окремій БД.

## Перевірки

Усі перевірки перед Pull Request (потрібен запущений PostgreSQL):

```powershell
npm run check --prefix backend
npm run check --prefix frontend
```

`check` послідовно виконує `typecheck`, `lint`, тести і `build`; кожну команду можна запустити й окремо.

Ті самі перевірки виконує GitHub Actions (`.github/workflows/ci.yml`) для кожного Pull Request до `main` і кожного push до `main`. Тести з БД у CI працюють із тимчасовим PostgreSQL.

### Тести backend

| Команда | Що запускає |
| --- | --- |
| `npm test --prefix backend` | модульні тести та API без БД (`backend/src/`) |
| `npm run test:watch --prefix backend` | ті самі тести з перезапуском після змін |
| `npm run test:db --prefix backend` | інтеграційні тести з БД (`backend/test/`) |
| `npm run test:all --prefix backend` | усі тести |

Тести з БД потребують запущеного PostgreSQL. Вони працюють лише з окремою БД із `TEST_DATABASE_URL`: команда сама створює її, застосовує міграції та очищує дані. Якщо назва БД не закінчується на `_test`, тести не запустяться.

### Тести frontend

`npm test --prefix frontend` запускає тести інтерфейсу в jsdom; backend для них не потрібен, відповіді API підмінюються.

# Skill-Gap

Курсова робота «Вебсервіс аналізу вимог ІТ-вакансій та побудови персональної дорожньої карти розвитку навичок (Skill-Gap)».

## Структура

- `frontend/` — React, TypeScript, Vite, Tailwind CSS
- `backend/` — Node.js, Express, TypeScript, Prisma
- `data/` — підготовлені JSON-дані, їхнє [походження](data/vacancies-provenance.md) та [джерела каталогу](data/catalog-sources.md)
- `scripts/` — скрипти підготовки вибірок вакансій (Python)
- `Dockerfile`, `compose.yaml` — запуск у Docker; `render.yaml` — [деплой на Render](#деплой-на-render)
- `docs/` — [правила інтерфейсу](docs/design/DESIGN_SYSTEM.md), [результати тестування](docs/testing-results.md), завершені плани й аудити (`archive/`)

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

Завантажте дані всіх п'яти професій і створіть облікові записи (`admin:create` і `demo:create` запитають пароль):

```powershell
docker compose exec app npm run data:load
docker compose exec app npm run admin:create -- admin@example.com
docker compose exec app npm run demo:create -- demo@example.com
```

Повідомлення `.env not found` тут очікуване: змінні передає Compose.

Відкрийте <http://localhost:3000>. Зупинити, зберігши дані: `docker compose --profile app down`.

### Початкові дані

```powershell
npm run data:load --prefix backend
```

Команда імпортує каталог і вакансії Frontend, Backend (Node.js), Data Analyst, Full Stack та AI/ML Engineer, а потім публікує їхні профілі Trainee і Junior. Після цього доступні аналітика, вибір цілі, діагностика й навчання.

Повторний запуск безпечний: дублікатів не створює, а вже опубліковані профілі не змінює. Опублікований профіль змінити не можна, тому питання й вимоги в `data/` переглядають до запуску. Окремі пакети завантажують [командами імпорту](#імпорт-даних).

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
| `.env` | `APP_ORIGIN` | публічна адреса застосунку в Docker, типово `http://localhost:<APP_PORT>`; див. [«Публічне розгортання»](#публічне-розгортання) |
| `.env` | `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_PORT` | параметри контейнера PostgreSQL |
| `backend/.env` | `PORT` | порт backend, типово `3000` |
| `backend/.env` | `APP_ORIGIN` | адреса frontend у розробці, типово `http://localhost:5173`; запити, що змінюють стан, приймаються лише з неї та з адреси самого сервера |
| `backend/.env` або `.env` для Docker | `TRUST_PROXY` | кількість проксі перед сервером, типово `0`; без проксі не змінюйте, інакше обмеження спроб входу можна обійти |
| `backend/.env` | `DATABASE_URL` | підключення до БД, обов'язкова |
| `backend/.env` або `.env` для Docker | `JWT_SECRET` | ключ підпису access-токенів, від 32 символів; якщо не задано, сервер створює новий під час запуску, а вхід користувачів зберігається |
| `backend/.env` або `.env` для Docker | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | [вхід через Google](#вхід-через-google); без них кнопки немає, вхід за паролем працює |
| `backend/.env` | `TEST_DATABASE_URL` | окрема БД для `test:db`, назва має закінчуватися на `_test` |
| `frontend/.env` | `BACKEND_URL` | адреса backend для dev-проксі, типово `http://localhost:3000` |

Значення `POSTGRES_*` мають збігатися з `DATABASE_URL` і `TEST_DATABASE_URL`, а `PORT` — з `BACKEND_URL`. Файли `.env` не додаються до Git.

## Публічне розгортання

Є два варіанти: [Render](#деплой-на-render) або власний сервер, описаний нижче. На власному сервері застосунок працює за зворотним проксі (nginx, Caddy тощо), яке приймає HTTPS і передає запити на `127.0.0.1:<APP_PORT>`. Порти застосунку й PostgreSQL Compose відкриває лише для самого сервера.

1. Перед першим запуском задайте в `.env`:

| Змінна | Значення |
| --- | --- |
| `APP_ORIGIN` | адреса сайту без шляху, наприклад `https://skill-gap.example`; з `https` cookie передаються лише захищеним з'єднанням |
| `TRUST_PROXY` | `1`, якщо проксі одне |
| `JWT_SECRET` | випадковий рядок від 32 символів |
| `POSTGRES_PASSWORD` | власний пароль із літер і цифр: він входить до адреси підключення. Після створення БД зміна в `.env` на неї не діє |

Випадкове значення для ключа чи пароля:

```powershell
docker run --rm node:24-slim node -p "crypto.randomBytes(32).toString('hex')"
```

2. Налаштуйте проксі: сертифікат, перенаправлення HTTP на HTTPS, заголовок `Strict-Transport-Security` і передавання `X-Forwarded-For`. Розмір запиту — від 10 МБ, якщо потрібен імпорт через `/admin`.
3. Запустіть застосунок і завантажте дані, як у [способі 2](#спосіб-2-усе-в-docker-compose). Обліковий запис адміністратора створіть із надійним паролем; `demo:create` на публічному сервері не потрібен.
4. Для входу через Google додайте `https://<домен>/api/auth/google/callback` до Authorized redirect URIs.
5. Перевірте `https://<домен>/api/health` і вхід.

Стан застосунку показує `docker compose --profile app ps`, журнал — `docker compose logs app`. Резервна копія БД:

```powershell
docker compose exec db sh -c 'pg_dump -U $POSTGRES_USER -Fc $POSTGRES_DB > /tmp/skillgap.dump'
docker compose cp db:/tmp/skillgap.dump skillgap.dump
```

Обмеження: спроби входу рахує один процес у пам'яті, тому запускайте один екземпляр застосунку. Частоту реєстрацій застосунок не обмежує, за потреби її обмежують на проксі.

### Деплой на Render

`render.yaml` створює безкоштовні вебсервіс і PostgreSQL 18 у Франкфурті. HTTPS, адресу сайту, `DATABASE_URL` і `JWT_SECRET` Render задає сам, міграції застосовуються під час старту.

1. У [Render Dashboard](https://dashboard.render.com/) виберіть **New → Blueprint**, репозиторій і гілку `main`, перегляньте ресурси й підтвердьте створення.
2. Дочекайтеся стану **Live** і відкрийте `https://<сервіс>.onrender.com/api/health`.
3. Завантажте дані зі свого комп'ютера: консолі на безкоштовному тарифі немає. Потрібні Node.js і `npm run setup`. Скопіюйте **External Database URL** зі сторінки БД і вставте на запит. Він містить пароль і лишиться на екрані, тому потім закрийте термінал:

```powershell
try { $env:DATABASE_URL = (Read-Host 'External Database URL').Trim() + '?sslmode=verify-full'; npm.cmd run data:load --prefix backend } finally { Remove-Item Env:DATABASE_URL }
```

Так само створіть адміністратора:

```powershell
try { $env:DATABASE_URL = (Read-Host 'External Database URL').Trim() + '?sslmode=verify-full'; npm.cmd run admin:create --prefix backend -- (Read-Host 'Email') } finally { Remove-Item Env:DATABASE_URL }
```

4. Обмежте зовнішній доступ до БД: на її сторінці видаліть `0.0.0.0/0` з **Inbound IP rules**. Сервіс використовує внутрішнє з'єднання й працюватиме далі, а дані можна імпортувати через `/admin`. Для команд зі свого комп'ютера додайте лише власну адресу, наприклад `203.0.113.5/32`.
5. Для входу через Google додайте сервісу змінні `GOOGLE_CLIENT_ID` і `GOOGLE_CLIENT_SECRET`, а в Google Cloud Console — адресу `https://<сервіс>.onrender.com/api/auth/google/callback`. Google застосовує її за час від кількох хвилин; доти можлива помилка `redirect_uri_mismatch`.

`TRUST_PROXY=3` підібрано на працюючому сервісі: Render не публікує кількість своїх проксі. Якщо одинадцята неправильна спроба входу з тією самою поштою не дає `429`, значення треба підібрати знову.

Після злиття в `main` нова версія розгортається автоматично, щойно CI успішний. Для власного домену задайте сервісу `APP_ORIGIN`.

Обмеження безкоштовного тарифу:

- після 15 хвилин без запитів сервер засинає, перше відкриття триває близько хвилини; перед демонстрацією відкрийте сайт заздалегідь;
- БД перестає працювати через 30 днів після створення, а ще через 14 днів видаляється, якщо не перейти на платний план; резервних копій Render не робить.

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

Вибірка 2025–2026 років має 1701 вакансію: 1247 зі Stapply (`data/vacancies*.json`) і 454 з [чотирьох інших джерел](research/vacancies-2025-2026/README.md) (`data/vacancies*.additional.json`). Попередні вибірки Djinni збережено у файлах `*.2020-2023.json`; імпортувати їх не потрібно.

У новій БД достатньо `data:load`. Якщо БД уже містить вакансії Djinni, імпорт їх не видалить, і аналітика змішає обидві вибірки. Щоб залишити лише нову, після імпорту один раз видаліть старі записи:

```powershell
docker compose exec db psql -U skillgap -d skillgap -c "DELETE FROM vacancies WHERE source = 'djinni-recruitment-english';"
```

Якщо в БД є лише основна вибірка, повторний `data:load` додасть нові вакансії до аналітики.

Вимоги й ваги вже опублікованих профілів від цього не зміняться: їх зафіксовано під час публікації за попередньою вибіркою.

### Пакети професій

`npm run data:load --prefix backend` завантажує всі пакети в потрібному порядку. Окремо їх імпортують і публікують у тому самому порядку, бо наступні посилаються на теми попередніх:

Для кожної професії спершу імпортують каталог, потім обидва файли вакансій:

| № | Професія | Ключ | Файли в `data/` |
| --- | --- | --- | --- |
| 1 | Frontend | `frontend` | `content.json`, `vacancies.json`, `vacancies.additional.json` |
| 2 | Backend (Node.js) | `backend-nodejs` | `content.backend-nodejs.json`, `vacancies.backend-nodejs.json`, `vacancies.backend-nodejs.additional.json` |
| 3 | Data Analyst | `data-analyst` | `content.data-analyst.json`, `vacancies.data-analyst.json`, `vacancies.data-analyst.additional.json` |
| 4 | Full Stack | `full-stack` | `content.full-stack.json`, `vacancies.full-stack.json`, `vacancies.full-stack.additional.json` |
| 5 | AI/ML Engineer | `ai-ml-engineer` | `content.ai-ml-engineer.json`, `vacancies.ai-ml-engineer.json`, `vacancies.ai-ml-engineer.additional.json` |

Рівні зі спільних тем, підтверджені в одному напрямі, діють і в інших.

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

### Тести скриптів даних

Потрібен Python 3; у CI не входять:

```powershell
python -m unittest discover -s scripts -p "test_*.py"
```

# Skill-Gap

Вебсервіс аналізу вимог вакансій та персональної Roadmap (курсова робота).

## Структура

- `frontend/` — React, TypeScript, Vite, Tailwind CSS
- `backend/` — Node.js, Express, TypeScript
- `data/` — підготовлені JSON-дані
- `scripts/` — допоміжні скрипти

## Вимоги

Node.js 22.12 або новіший та npm.

## Встановлення

Команди виконуються з кореня репозиторію.

```powershell
npm ci --prefix backend
npm ci --prefix frontend
```

Змінні середовища (необов'язково, є типові значення):

```powershell
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
```

| Файл | Змінна | Призначення | Типове значення |
| --- | --- | --- | --- |
| `backend/.env` | `PORT` | порт backend | `3000` |
| `frontend/.env` | `BACKEND_URL` | адреса backend для dev-проксі | `http://localhost:3000` |

Якщо змінюєте `PORT`, змініть і `BACKEND_URL`. Файли `.env` не додаються до Git.

## Запуск для розробки

У двох окремих терміналах:

```powershell
npm run dev --prefix backend
```

```powershell
npm run dev --prefix frontend
```

Відкрийте <http://localhost:5173>: сторінка має показати «Сервер доступний».
Перевірка API напряму: <http://localhost:3000/api/health>.

## Збірка

```powershell
npm run build --prefix backend
npm run build --prefix frontend
```

Зібраний backend запускається командою `npm start --prefix backend`.

## Перевірки

```powershell
npm run typecheck --prefix backend
npm run lint --prefix backend
npm test --prefix backend
npm run typecheck --prefix frontend
npm run lint --prefix frontend
```

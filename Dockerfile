# Один образ для сервера й команд імпорту, публікації та міграцій.
FROM node:24-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app

COPY backend/package*.json backend/prisma.config.ts backend/
COPY backend/prisma backend/prisma
RUN npm ci --prefix backend
COPY frontend/package*.json frontend/
RUN npm ci --prefix frontend

COPY backend backend
COPY frontend frontend
COPY data data
RUN npm run build --prefix backend && npm run build --prefix frontend

USER node
WORKDIR /app/backend
EXPOSE 3000
CMD ["sh", "-c", "npx prisma migrate deploy && exec node dist/server.js"]

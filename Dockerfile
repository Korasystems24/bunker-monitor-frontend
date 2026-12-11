# Стадия 1: сборка production-бандла.
# Исходники и node_modules остаются здесь — в рантайм-образ они не попадают.
FROM node:20-alpine AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .

ARG VITE_API_BASE_URL=/api/v1
ARG VITE_POLL_INTERVAL_MS=1500
ARG VITE_MOCK_MODE=false

RUN npm run build

# Стадия 2: отдача готовой статики через nginx.
# Шаблон конфига nginx читает переменные окружения (API_UPSTREAM) при старте
# контейнера, поэтому адрес backend можно менять без пересборки образа.
FROM nginx:1.29-alpine

COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html

# Хост:порт backend в docker-сети; по умолчанию — сервис api в docker-сети backend.
ENV API_UPSTREAM=api:8000

EXPOSE 80

# API Gateway

Единая точка входа платформы **Daylight**: FastAPI, единственный сервис, который
смотрит наружу (через nginx). Проверяет access-токен и проксирует запросы к
остальным сервисам.

## Назначение

- Проверяет JWT из заголовка `Authorization: Bearer <token>` для всех `/api/*`,
  кроме публичных маршрутов.
- Выставляет `X-User-Id` из `sub` токена и передаёт его сервисам. Клиент этот
  заголовок подделать не может: Gateway сам выкидывает его из входящего запроса.
- Проксирует запросы, сохраняя статус, заголовки и тело ответа (включая 429, 404
  и cookie).
- Не проксирует `/internal/*`: внутренние контракты сервисов доступны только
  внутри сети `daylight`.

## Маршруты

| Префикс | Куда | Сервис |
|---|---|---|
| `/api/auth/*` | `/auth/*` | identity-service |
| `/api/habits/*` | `/habits/*` | calendar-service |
| `/api/calendar/*` | `/*` | calendar-service |
| `/api/news/*` | `/news/*` | news-service |
| `/api/entertainment/*` | `/api/tarot`, `/api/horoscope`, `/api/dice` | entertainment-service |

Публичные маршруты без токена: `/api/auth/register`, `/api/auth/login`,
`/api/auth/refresh`, `/api/auth/logout`, `/api/auth/interests`.

## Middleware авторизации

`app/middleware/authentication.py` декодирует access-токен тем же секретом
`JWT_SECRET_KEY`, что и identity-service, проверяет `exp`, `sub` и `type == "access"`.
При ошибке: `401` с `{"detail": ...}` до того, как запрос уйдёт в сервис.

## Проксирование

`app/services/proxy.py` - общая функция `proxy_request(request, target_url, json_body?)`:

- заголовки пересылаются как есть, кроме `host`, `content-length`, `connection`;
- `X-User-Id` выставляется только Gateway;
- тело: разобранная Pydantic-модель роутера или сырое тело;
- ответ: статус и заголовки upstream, без `content-encoding`/`transfer-encoding`;
- таймаут → `504 Service timeout`, сетевая ошибка → `503 Service unavailable`.

## Конфигурация

```
IDENTITY_SERVICE_URL=http://identity_backend:8000
CALENDAR_SERVICE_URL=http://calendar_backend:8000
NEWS_SERVICE_URL=http://news_backend:8000
ENTERTAINMENT_SERVICE_URL=http://entertainment_backend:8000
JWT_SECRET_KEY=...
JWT_ALGORITHM=HS256
```

## Запуск

Порт наружу: `8000` (в dev). Входит в корневой `docker-compose.yml`.

```bash
docker compose up -d --build api-gateway
```

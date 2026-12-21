# Identity Service

Микросервис аккаунтов платформы **Daylight**: FastAPI + PostgreSQL + SQLAlchemy (async).
Отвечает за регистрацию, вход, JWT-токены, профиль пользователя и интересы для
персонализации новостей.

## Назначение

- Хранит пользователей и выданные refresh-токены.
- Выдаёт access-токен (JWT, короткий) и refresh-токен (случайная строка, долгий,
  хранится в БД только хешем).
- Отдаёт профиль и список допустимых интересов.
- Предоставляет внутренний контракт для news-service: интересы пользователя.

Пользователь определяется по заголовку `X-User-Id`, который выставляет API Gateway
после проверки JWT. Сервис не имеет внешних ключей на таблицы других сервисов.

## Модели

| Таблица | Поля |
|---|---|
| `users` | `id`, `email` (unique), `username`, `password_hash`, `is_active`, `birth_date`, `first_name`, `last_name`, `interests` (Postgres `ARRAY`, в SQLite тестах `JSON`), `created_at`, `updated_at` |
| `refresh_tokens` | `id`, `user_id` (FK, cascade), `token_hash` (unique, SHA-256), `expires_at`, `created_at`, `revoked_at`, `replaced_by_id` |

Пароли хранятся только хешем (`app/core/password.py`).

## Токены и безопасность

- **Access-токен**: JWT с `sub` (id пользователя), `iat`, `exp`, `type: "access"`.
  Живёт `ACCESS_TOKEN_EXPIRE_MINUTES` (по умолчанию 15 минут).
- **Refresh-токен**: 64 байта из `secrets`, в БД только SHA-256 хеш.
  Живёт `REFRESH_TOKEN_EXPIRE_DAYS`.
- **Ротация**: каждый refresh обменивает токен на новую пару и отзывает старый.
- **Защита от кражи**: повторное использование уже отозванного refresh-токена
  отзывает все токены пользователя - нужен новый вход.
- Refresh-токен приходит браузеру в httpOnly cookie `refresh_token`
  (path `/auth`), access-токен хранится в памяти фронтенда.

## API

Публичное (через Gateway, префикс `/api/auth`):

| Метод | Путь | Назначение |
|---|---|---|
| `POST` | `/auth/register` | `{email, username, password}` → созданный пользователь (`201`, `409` при занятом email) |
| `POST` | `/auth/login` | `{email, password}` → `{access_token, expires_in, user}` + cookie с refresh |
| `POST` | `/auth/refresh` | по cookie → новая пара токенов (`401`, если токена нет) |
| `POST` | `/auth/logout` | отзывает refresh и удаляет cookie (`204`) |
| `GET` | `/auth/interests` | допустимые интересы (37 значений) |
| `GET` | `/auth/me` | профиль текущего пользователя |
| `PATCH` | `/auth/me` | частичное обновление: email, username, имя, фамилия, дата рождения, интересы |

Внутреннее:

| Метод | Путь | Назначение |
|---|---|---|
| `GET` | `/internal/users/{user_id}/interests` | интересы пользователя для news-service (заголовок `X-Internal-Token`) |

`PATCH /auth/me` меняет только переданные поля. `interests: null` означает
«не менять», очистка - пустым списком `[]`.

## Интересы

Каталог из 37 значений в `app/core/interests.py` (`Interest` StrEnum). Один и тот же
список используют identity, calendar (категории привычек) и news (ранжирование).
Правила: не больше 15 интересов, только значения из каталога, без дублей.

## Конфигурация

```
DB_URL=postgresql+asyncpg://user:pass@host:5432/identity
DB_USER=...
DB_PASS=...
JWT_SECRET_KEY=...
JWT_ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=15
REFRESH_TOKEN_EXPIRE_DAYS=30
INTERNAL_TOKEN=shared-secret
```

## Запуск

Входит в корневой `docker-compose.yml`:

```bash
docker compose up -d --build identity-service
```

В сети `daylight` доступен по `http://identity_backend:8000`.

## Тесты

```bash
pytest
```

`tests/test_interests.py` проверяет каталог интересов и его валидацию.

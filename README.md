# DayLight

Персональное веб-приложение, объединяющее календарь с привычками, развлекательные
виджеты и новостную ленту, которая адаптируется под интересы, привычки и голоса
пользователя.

## Стек

- **Backend**: Python 3.14, FastAPI, SQLAlchemy 2 (async), PostgreSQL 16, Pydantic v2
- **Auth**: JWT (access) + rotating refresh-токен в httpOnly cookie
- **Frontend**: React 19, TypeScript, Vite, MUI 9, react-router 8
- **Infra**: Docker Compose, nginx, микросервисы в общей сети `daylight`

## Архитектура

```text
                    Browser (React)
                          |
                          v
                    nginx (порт 80)
                         /api
                          |
                          v
                  API Gateway :8000
             (проверка JWT, X-User-Id, прокси)
           /        |         |        \
          v         v         v         v
     identity    calendar   news   entertainment
        :8001      (internal) :8003     :8002
          |            |        |         |
          v            v        v         v
     identity_db  calendar_db news_db entertainment_db
          :5434       :5438    :5437      :5436
```

Один шлюз на все сервисы: браузер знает только `/api/...` на nginx, а Gateway
проверяет access-токен и передаёт сервисам `X-User-Id`. Внутренние порты
сервисов в сеть `daylight` не пробрасываются (кроме identity и news в dev), так
что подделать `X-User-Id` снаружи нельзя.

| Сервис | Что делает | README |
|---|---|---|
| api-gateway | Единая точка входа: JWT, прокси к сервисам | [services/api-gateway/](services/api-gateway/) |
| identity-service | Регистрация, вход, JWT, профиль, интересы | [services/identity-service/docs/README.MD](services/identity-service/docs/README.MD) |
| calendar-service | Привычки и отметки по дням, сигналы для новостей | [services/calendar-service/README.MD](services/calendar-service/README.MD) |
| news-service | Кэш GDELT и персональное ранжирование | [services/news-service/README.MD](services/news-service/README.MD) |
| entertainment-service | Таро, гороскоп, кубик дня | [services/entertainment-service/README.MD](services/entertainment-service/README.MD) |
| frontend | SPA: дашборд, календарь, новости, профиль, персонализация | [frontend/README.md](frontend/README.md) |

## Что умеет приложение

- **Dashboard**: гороскоп по дате рождения, календарь месяца, расклад Таро недели,
  кубик дня и лента новостей.
- **Calendar**: привычки с категориями, отметки по дням, серии, история.
- **News**: лента из GDELT, интересы профиля, голос 👍/👎 по статьям.
- **Personalization**: отдельная вкладка - что влияет на ленту, веса и история
  голосов с их текущим весом.
- **Ask the die**: серверный бросок 1-6 с весами редкости, 20 бросков в сутки,
  счётчики выпавших граней в топбаре.
- **My profile / Settings**: аккаунт, профиль (имя, дата рождения), интересы.

## Как адаптируются новости под пользователя

Кратко; подробнее - в [README news-service](services/news-service/README.MD).

Каждая статья получает очки из пяти источников:

| Источник | Вес | Предел |
|---|---|---|
| Совпадение интересов профиля | +2.0 за интерес | - |
| Совпадение с привычками (по категориям) | +1.5 × относительный вес категории | - |
| Голос по самой статье | 👍 +2.0 / 👎 −5.0 | - |
| Симпатия к источнику | +0.5 на голос | ±2.0 |
| Обратная связь по теме | +0.5 на голос | ±1.5 |

Голоса **затухают по времени**: вес голоса = `0.5 ^ (возраст в днях / 30)`.
Свежий дизлайк давит сильно, старый постепенно отпускает - предпочтения
адаптируются, а не копятся вечно.

## Запуск

Требуется Docker. В каждом сервисе лежит свой `.env` (шаблоны - `.env.example`),
они не коммитятся.

```bash
docker network create daylight   # один раз
docker compose up -d --build
```

Приложение: http://localhost (nginx), API: http://localhost/api.

## Тесты

В каждом backend-сервисе своя папка `tests` и `pytest.ini`:

```bash
cd services/news-service && pytest
cd services/entertainment-service && pytest
cd services/calendar-service && pytest
```

Фронтенд:

```bash
cd frontend && npm run lint && npm run build
```

## Правила работы с репозиторием

### Конфигурация

`.env` с секретами не коммитится: они под `services/.gitignore`. В репозиторий
попадают только `.env.example`.

### Коммиты

- feat (новая функциональность) - feat: add authentication
- fix (исправление ошибки) - fix: resolve login error
- refactor (изменение структуры кода без изменения поведения) - refactor: simplify user service
- docs (документация) - docs: update README
- style (форматирование, пробелы, линтер) - style: format Python files
- test (добавление или изменение тестов) - test: add authentication tests
- chore (обслуживание проекта) - chore: update gitignore
- build (сборка и зависимости) - build: configure Docker
- ci (CI/CD) - ci: add GitHub Actions workflow
- perf (оптимизация производительности) - perf: optimize database queries

Пример: `feat(calendar): add event creation`
